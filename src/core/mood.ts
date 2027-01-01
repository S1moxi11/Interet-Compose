import type { EventEffect, EventOutcome, EventTone, GameData, GameState, Mood } from '../types';
import { sum } from './common';
import { isBankAlarmed } from './engine';
import { GAME_DATA } from './gameData';

// Humeur du personnage. Elle se lit sur son visage et n'entre dans aucun calcul.

/** À partir de là, l'épuisement guette le joueur. */
export const LOW_MORALE = 35;
const HIGH_MORALE = 72;

/** Points de moral perdus ou gagnés d'un coup qui se voient sur le visage. */
const BLOW = -8;
const SADNESS = -3;
const JOY = 3;

const EVENT_MOODS: Record<EventTone, Mood> = {
  routine: 'thoughtful',
  opportunity: 'joyful',
  crisis: 'shocked',
};

/** Visage de tous les jours. Le plus grave passe avant le reste. */
export function getMood(state: GameState, data: GameData = GAME_DATA): Mood {
  const { status, market, holdings, pea, lastReport, cash, morale } = state;
  const isInvested = [holdings, pea?.holdings ?? {}].some(
    (securities) => Object.keys(securities).length > 0,
  );
  if (
    status === 'bankrupt' ||
    (market.phase === 'crash' && isInvested) ||
    (lastReport?.failedBusinesses.length ?? 0) > 0
  ) {
    return 'shocked';
  }
  if (cash < 0 || morale <= LOW_MORALE || isBankAlarmed(state, data)) {
    return 'stressed';
  }
  return morale >= HIGH_MORALE ? 'joyful' : 'serene';
}

/** Visage du joueur quand une carte s'ouvre. */
export const getEventMood = (tone: EventTone): Mood => EVENT_MOODS[tone];

/**
 * Ce qu'un effet change pour un hôtel, tout compté en nuits : une mauvaise note ou des murs abîmés
 * se paient plus tard, et des clients en plus remplissent les chambres tant que dure l'effet.
 */
const countNights = ({ hotel }: EventEffect): number =>
  (hotel?.nights ?? 0) +
  (hotel?.rating ?? 0) * 40 +
  (hotel?.condition ?? 0) * 50 +
  (hotel?.demandRate ?? 0) * (hotel?.demandMonths ?? 0) * 18;

/** Nuits gagnées ou perdues qui se voient sur le visage. */
const GOOD_BUSINESS = 4;
const SMALL_COST = -1.5;
const TROUBLE = -6;

function getHotelMood(nights: number): Mood {
  if (nights >= GOOD_BUSINESS) return 'joyful';
  if (nights >= SMALL_COST) return 'serene';
  return nights > TROUBLE ? 'thoughtful' : 'stressed';
}

/** Visage du joueur quand il découvre l'issue de son choix. */
export function getOutcomeMood({
  probability,
  effects,
}: Pick<EventOutcome, 'probability' | 'effects'>): Mood {
  const immediate = effects.filter(({ delayMonths }) => !delayMonths);
  const morale = sum(immediate.map((effect) => effect.morale ?? 0));
  if (morale <= BLOW) return 'shocked';
  if (morale <= SADNESS) return 'stressed';
  if (morale >= JOY) return 'joyful';

  // Sans émotion forte, le visage suit l'argent et les affaires. Une issue certaine a déjà tout
  // annoncé sur la carte ; sinon, il ne trahit pas les effets encore à venir.
  const known = probability === 1 ? effects : immediate;
  if (known.some(({ hotel }) => hotel)) {
    return getHotelMood(sum(known.map(countNights)));
  }
  const changes = known.flatMap(({ cash = 0, salaryRate = 0, monthlyExpenses = 0 }) => [
    cash,
    salaryRate,
    -monthlyExpenses,
  ]);
  const hasLoss = changes.some((change) => change < 0);
  if (morale < 0) return 'thoughtful';
  if (morale > 0) return hasLoss ? 'serene' : 'joyful';
  if (hasLoss) return 'thoughtful';
  return changes.some((change) => change > 0) ? 'joyful' : 'serene';
}
