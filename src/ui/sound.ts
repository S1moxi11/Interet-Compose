import { isBankAlarmed } from '../core/engine';
import { GAME_DATA, requireOnlyAsset } from '../core/gameData';
import { getNetWorth, getSaleResult, isMajor, MAJOR_SALE } from '../core/wealth';
import { useSettingsStore } from '../store/settingsStore';
import type { GameState, JournalEntry } from '../types';

/**
 * Deux sons ordinaires, presque effacés : le mois qui passe et une petite bonne nouvelle.
 * Les autres sont réservés aux moments qui comptent, pour ne jamais lasser.
 */
export type SoundName = 'month' | 'coin' | 'gain' | 'level' | 'desk' | 'alert' | 'loss';

// ---------------------------------------------------------------------------
// Quel son pour quel moment ?
// ---------------------------------------------------------------------------

/** Gain ou perte qui marque une partie : la même limite que pour le journal de vie. */
const isBig = (amount: number, before: GameState): boolean =>
  isMajor(amount, before, GAME_DATA, MAJOR_SALE);

const isDisaster = (entry: JournalEntry): boolean =>
  entry.kind === 'group-failed' || (entry.kind === 'hotel-sold' && entry.isForced);

const isMilestone = ({ kind }: JournalEntry): boolean =>
  kind === 'level-up' ||
  kind === 'goal-reached' ||
  kind === 'milestone' ||
  kind === 'tipping-point' ||
  kind === 'retirement';

const isHotelSuccess = (entry: JournalEntry): boolean =>
  entry.kind === 'hotel-opened' ||
  entry.kind === 'hotel-upgraded' ||
  entry.kind === 'group-rank' ||
  (entry.kind === 'laurels' && entry.isGain);

/** La banque hausse le ton : découvert autorisé dépassé, ou dette du groupe trop lourde. */
const isBankWorried = (state: GameState): boolean =>
  state.cash < -requireOnlyAsset(GAME_DATA, 'checking').overdraftLimit || isBankAlarmed(state);

/** Un ou plusieurs mois : un seul son marqué au plus, celui du moment le plus important. */
function getTimeSounds(before: GameState, after: GameState): SoundName[] {
  const news = after.journal.slice(before.journal.length);
  const change = getNetWorth(after) - getNetWorth(before);
  if (
    (after.market.phase === 'crash' && before.market.phase !== 'crash') ||
    after.status === 'bankrupt' ||
    (after.lastReport?.failedBusinesses.length ?? 0) > 0 ||
    news.some(isDisaster) ||
    (change < 0 && isBig(change, before))
  ) {
    return ['month', 'loss'];
  }
  if (isBankWorried(after) && !isBankWorried(before)) return ['month', 'alert'];
  if (news.some(isMilestone)) return ['month', 'level'];
  return news.some(isHotelSuccess) ? ['month', 'desk'] : ['month'];
}

/** Son d'une vente ou de l'issue d'un choix. */
function getResultSounds(gain: number, before: GameState): SoundName[] {
  if (gain > 0) return [isBig(gain, before) ? 'gain' : 'coin'];
  return gain < 0 && isBig(gain, before) ? ['loss'] : [];
}

/** Sons d'une décision pour le groupe hôtelier ; null si aucune n'a eu lieu. */
function getGroupSounds(before: GameState, after: GameState): SoundName[] | null {
  const hotelsBefore = before.hotelGroup?.hotels ?? [];
  const { hotels, listings } = after.hotelGroup ?? { hotels: [], listings: [] };
  if (hotels.length > hotelsBefore.length || (after.hotelGroup && !before.hotelGroup)) {
    return ['desk'];
  }
  const sale = after.journal.slice(before.journal.length).find(({ kind }) => kind === 'hotel-sold');
  if (sale?.kind === 'hotel-sold') {
    return getResultSounds(sale.gain, before);
  }
  const hasDiscount = listings.some(
    ({ id, negotiation }) =>
      negotiation?.isAccepted &&
      before.hotelGroup?.listings.some((old) => old.id === id && !old.negotiation),
  );
  return hasDiscount ? ['coin'] : null;
}

const getAvailableCash = ({ cash, hotelGroup }: GameState): number =>
  cash + (hotelGroup?.cash ?? 0);

/** Sons à jouer quand une même partie passe de `before` à `after`. */
export function getSounds(before: GameState, after: GameState): SoundName[] {
  if (after.month > before.month) {
    return getTimeSounds(before, after);
  }
  if (before.pendingEventId !== null && after.pendingEventId === null) {
    const loss = getNetWorth(after) - getNetWorth(before);
    if (loss < 0 && isBig(loss, before)) return ['loss'];
    const sounds = getResultSounds(getAvailableCash(after) - getAvailableCash(before), before);
    return sounds.filter((name) => name !== 'loss');
  }
  // Une augmentation obtenue.
  if (after.baseSalary > before.baseSalary) {
    return ['coin'];
  }
  return getGroupSounds(before, after) ?? getResultSounds(getSaleResult(before, after)?.gain ?? 0, before);
}

// ---------------------------------------------------------------------------
// Synthèse (Web Audio API, sans fichier audio)
// ---------------------------------------------------------------------------

export interface Note {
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

/** Demi-tons ajoutés au son de chaque mois de l'année : jamais deux fois de suite la même note. */
const MONTH_TONES = [0, 2, 4, 2, 0, 4, 2, 4, 0, 2, 4, 2];

/** Un choc feutré, à peine une note : c'est le son que l'on entend des centaines de fois. */
function getMonthNotes(month: number): Note[] {
  const frequency = 392 * 2 ** (MONTH_TONES[month % 12] / 12);
  return [
    { frequency, endFrequency: frequency * 0.75, type: 'sine', delay: 0, duration: 0.09, volume: 0.1 },
    { frequency: 4 * frequency, type: 'sine', delay: 0, duration: 0.03, volume: 0.015 },
  ];
}

const SOUNDS: Record<Exclude<SoundName, 'month'>, Note[]> = {
  // Une seule cloche, au loin.
  coin: bell(1_318.5, 0, 0.05),
  // Deux cloches montantes.
  gain: [...bell(1_318.5, 0, 0.14), ...bell(1_975.5, 0.09, 0.18)],
  // Trois marches vers le haut.
  level: [...bell(1_046.5, 0.04, 0.1), ...bell(1_318.5, 0.14, 0.12), ...bell(1_568, 0.24, 0.16)],
  // La sonnette d'une réception, deux coups brefs.
  desk: [...bell(2_349, 0.02, 0.1), ...bell(2_349, 0.17, 0.07)],
  // Deux notes graves et égales, comme on frappe à une porte.
  alert: [0.04, 0.24].map((delay) => ({
    frequency: 311,
    endFrequency: 294,
    type: 'triangle',
    delay,
    duration: 0.22,
    volume: 0.2,
  })),
  // Une chute grave, avec une note médiane pour rester audible sur un téléphone.
  loss: [
    { frequency: 130, endFrequency: 50, type: 'sine', delay: 0.04, duration: 0.6, volume: 0.45 },
    { frequency: 220, endFrequency: 98, type: 'triangle', delay: 0.04, duration: 0.4, volume: 0.14 },
  ],
};

/** Notes d'un son. Celui du mois change un peu de hauteur au fil de l'année. */
export const getNotes = (name: SoundName, month: number): Note[] =>
  name === 'month' ? getMonthNotes(month) : SOUNDS[name];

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
export function playSounds(names: SoundName[], month = 0): void {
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
  names.flatMap((name) => getNotes(name, month)).forEach((note) => playNote(audio, note));
}
