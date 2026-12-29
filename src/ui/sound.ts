import { getNetWorth, getSaleResult } from '../core/engine';
import { useSettingsStore } from '../store/settingsStore';
import type { GameState, JournalEntry } from '../types';

export type SoundName = 'month' | 'salary' | 'gain' | 'loss' | 'desk';

// ---------------------------------------------------------------------------
// Quel son pour quel moment ?
// ---------------------------------------------------------------------------

/** Une perte est « grosse » à partir de 10 % du patrimoine, ou de la mise pour une vente. */
const BIG_LOSS_SHARE = 0.1;

const isBigLoss = (change: number, reference: number): boolean =>
  change < 0 && -change >= BIG_LOSS_SHARE * Math.abs(reference);

const isDisaster = (entry: JournalEntry): boolean =>
  entry.kind === 'group-failed' || (entry.kind === 'hotel-sold' && entry.isForced);

const isHotelSuccess = (entry: JournalEntry): boolean =>
  entry.kind === 'hotel-opened' ||
  entry.kind === 'hotel-upgraded' ||
  entry.kind === 'group-rank' ||
  (entry.kind === 'laurels' && entry.isGain);

/** Sons d'une décision pour le groupe hôtelier ; null si aucune n'a eu lieu. */
function getGroupSounds(before: GameState, after: GameState): SoundName[] | null {
  const hotelsBefore = before.hotelGroup?.hotels ?? [];
  const { hotels, listings } = after.hotelGroup ?? { hotels: [], listings: [] };
  if (hotels.length > hotelsBefore.length || (after.hotelGroup && !before.hotelGroup)) {
    return ['desk'];
  }
  const sale = after.journal.slice(before.journal.length).find(({ kind }) => kind === 'hotel-sold');
  if (sale?.kind === 'hotel-sold') {
    const sold = hotelsBefore.find(({ id }) => !hotels.some((hotel) => hotel.id === id));
    if (sale.gain > 0) return ['gain'];
    return isBigLoss(sale.gain, sold?.costBasis ?? 0) ? ['loss'] : [];
  }
  const hasDiscount = listings.some(
    ({ id, negotiation }) =>
      negotiation?.isAccepted &&
      before.hotelGroup?.listings.some((old) => old.id === id && !old.negotiation),
  );
  return hasDiscount ? ['gain'] : null;
}

const getAvailableCash = ({ cash, hotelGroup }: GameState): number =>
  cash + (hotelGroup?.cash ?? 0);

/** Sons à jouer quand la partie passe de `before` à `after`. */
export function getSounds(before: GameState, after: GameState): SoundName[] {
  const worthBefore = getNetWorth(before);
  const hasLostBig = isBigLoss(getNetWorth(after) - worthBefore, worthBefore);

  // Un ou plusieurs mois : une nouvelle partie, elle, repart toujours du mois 0.
  if (after.month > before.month) {
    const news = after.journal.slice(before.journal.length);
    const isCrashStarting = after.market.phase === 'crash' && before.market.phase !== 'crash';
    const hasFailed =
      after.status === 'bankrupt' ||
      (after.lastReport?.failedBusinesses.length ?? 0) > 0 ||
      news.some(isDisaster);
    if (isCrashStarting || hasFailed || hasLostBig) {
      return ['month', 'loss'];
    }
    if (news.some(isHotelSuccess)) {
      return ['month', 'desk'];
    }
    return (after.lastReport?.netCashFlow ?? 0) > 0 ? ['month', 'salary'] : ['month'];
  }

  // Un autre mois ou un autre marché : le joueur a recommencé une partie.
  const isSameGame =
    after.month === before.month && after.randomStates.market === before.randomStates.market;
  if (!isSameGame) {
    return [];
  }

  if (before.pendingEventId !== null && after.pendingEventId === null) {
    if (hasLostBig) return ['loss'];
    return getAvailableCash(after) > getAvailableCash(before) ? ['gain'] : [];
  }

  const groupSounds = getGroupSounds(before, after);
  if (groupSounds) {
    return groupSounds;
  }

  const sale = getSaleResult(before, after);
  if (!sale) {
    return [];
  }
  if (sale.gain > 0) return ['gain'];
  return isBigLoss(sale.gain, sale.cost) ? ['loss'] : [];
}

// ---------------------------------------------------------------------------
// Synthèse (Web Audio API, sans fichier audio)
// ---------------------------------------------------------------------------

interface Note {
  frequency: number;
  /** Fréquence atteinte à la fin de la note ; absente = note tenue. */
  endFrequency?: number;
  type: OscillatorType;
  /** Départ et durée, en secondes. */
  delay: number;
  duration: number;
  /** De 0 à 1. */
  volume: number;
}

/** Une cloche : une note et deux harmoniques décalées, plus faibles et plus courtes. */
const bell = (frequency: number, delay: number, volume: number): Note[] =>
  [1, 2.76, 5.4].map((ratio, index) => ({
    frequency: frequency * ratio,
    type: 'sine',
    delay,
    duration: 0.9 / (index + 1),
    volume: volume / (1 + 2 * index),
  }));

const SOUNDS: Record<SoundName, Note[]> = {
  // Un petit choc feutré.
  month: [
    { frequency: 440, endFrequency: 300, type: 'sine', delay: 0, duration: 0.1, volume: 0.2 },
    { frequency: 1_760, type: 'sine', delay: 0, duration: 0.03, volume: 0.04 },
  ],
  // Une seule cloche, discrète : on l'entend presque chaque mois.
  salary: bell(1_318.5, 0.09, 0.07),
  // Deux cloches montantes.
  gain: [...bell(1_318.5, 0, 0.14), ...bell(1_975.5, 0.09, 0.18)],
  // La sonnette d'une réception, deux coups brefs.
  desk: [...bell(2_349, 0.02, 0.1), ...bell(2_349, 0.17, 0.07)],
  // Une chute grave, avec une note médiane pour rester audible sur un téléphone.
  loss: [
    { frequency: 130, endFrequency: 50, type: 'sine', delay: 0.04, duration: 0.6, volume: 0.45 },
    { frequency: 220, endFrequency: 98, type: 'triangle', delay: 0.04, duration: 0.4, volume: 0.14 },
  ],
};

const ATTACK_SECONDS = 0.004;
/** Une rampe exponentielle ne peut pas atteindre zéro. */
const SILENCE = 0.0001;

let context: AudioContext | null = null;

function playNote(audio: AudioContext, note: Note): void {
  const start = audio.currentTime + note.delay;
  const end = start + note.duration;
  const oscillator = audio.createOscillator();
  const envelope = audio.createGain();

  oscillator.type = note.type;
  oscillator.frequency.setValueAtTime(note.frequency, start);
  if (note.endFrequency) {
    oscillator.frequency.exponentialRampToValueAtTime(note.endFrequency, end);
  }
  envelope.gain.setValueAtTime(SILENCE, start);
  envelope.gain.linearRampToValueAtTime(note.volume, start + ATTACK_SECONDS);
  envelope.gain.exponentialRampToValueAtTime(SILENCE, end);

  oscillator.connect(envelope).connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(end);
}

/** Joue des sons, sauf si le joueur les a coupés ou si l'appareil ne sait pas le faire. */
export function playSounds(names: SoundName[]): void {
  if (names.length === 0 || useSettingsStore.getState().isMuted) {
    return;
  }
  if (typeof AudioContext === 'undefined') {
    return;
  }
  // Créé au premier son, donc après un appui : les navigateurs l'exigent.
  context ??= new AudioContext();
  const audio = context;
  if (audio.state === 'suspended') {
    void audio.resume();
  }
  names.flatMap((name) => SOUNDS[name]).forEach((note) => playNote(audio, note));
}
