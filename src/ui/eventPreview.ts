import { getEventNightValue, getImmediateImpact } from '../core/events';
import { GAME_DATA } from '../core/gameData';
import { applyLifeEffect } from '../core/lifeEffects';
import { getChildCost, getHomeModel } from '../core/privateLife';
import { getMonthlyExpenses } from '../core/wealth';
import type { EventChoice, EventEffect, GameState, LifeEffect } from '../types';
import {
  formatSignedEuros,
  formatSignedPercent,
  formatSignedPoints,
  formatSignedRating,
  formatSignedShortEuros,
} from './format';

export interface EffectLine {
  text: string;
  /** Un fait de la vie n'est ni bon ni mauvais : au joueur d'en juger. */
  tone: 'good' | 'bad' | 'neutral';
}

/** Un montant plus petit s'afficherait « 0 € ». */
const MIN_AMOUNT = 0.5;
const { waitMonths } = GAME_DATA.privateLife.family;

/** Ce qu'une nouvelle vie change : le moteur l'applique, et l'écran compare. */
function describeLife(
  life: LifeEffect,
  game: GameState,
): { expenses: number; sale: number; facts: string[] } {
  const lived = applyLifeEffect(game, life, GAME_DATA);
  const { homeId } = lived.privateLife.home;
  return {
    // On ne compte pas les économies d'un deuil.
    expenses: life.hasDog === false ? 0 : getMonthlyExpenses(lived) - getMonthlyExpenses(game),
    sale: lived.cash - game.cash,
    facts: [
      ...(homeId === game.privateLife.home.homeId
        ? []
        : [`Logement\u00a0: ${getHomeModel(homeId).name}`]),
      ...(life.expectsChild
        ? [`Un enfant dans ${waitMonths} mois\u00a0: ${formatSignedEuros(-getChildCost(0, lived))}/mois`]
        : []),
    ],
  };
}

/** Conséquences d'un effet dans la partie en cours. `nightValue` : une nuit dans tous les hôtels concernés. */
export function describeEffect(
  effect: EventEffect,
  game: GameState,
  nightValue = getEventNightValue(game),
): EffectLine[] {
  const { priceLevel } = game.market;
  const { delayMonths, durationMonths, cash, salaryRate, monthlyExpenses = 0, morale } = effect;
  const { skillRate, businessRate, life } = effect;
  const { nights, rating, condition, demandRate, demandMonths = 1 } = effect.hotel ?? {};
  const delay = delayMonths ? ` dans ${delayMonths} mois` : '';
  const duration = durationMonths ? ` pendant ${durationMonths} mois` : '';
  const { expenses, sale, facts } = life
    ? describeLife(life, game)
    : { expenses: 0, sale: 0, facts: [] };
  const lines: EffectLine[] = [];

  const add = (
    value: number | undefined,
    text: (value: number) => string,
    isGood = (value ?? 0) > 0,
  ) => {
    if (value) {
      lines.push({ text: `${text(value)}${delay}`, tone: isGood ? 'good' : 'bad' });
    }
  };
  const addExpenses = (value: number, suffix: string) =>
    add(
      Math.abs(value) < MIN_AMOUNT ? 0 : value,
      (v) => `Dépenses ${formatSignedEuros(v)}/mois${suffix}`,
      value < 0,
    );
  add(cash, (v) => formatSignedEuros(v * priceLevel));
  add(
    Math.abs(sale) < MIN_AMOUNT ? 0 : sale,
    (v) => `${v > 0 ? 'Vente du logement' : 'Rachat de sa part'} ${formatSignedEuros(v)}`,
  );
  add(nights, (v) => `Groupe ${formatSignedShortEuros(v * nightValue)}`);
  add(salaryRate, (v) => `Revenus ${formatSignedPercent(v)}${duration}`);
  // Un changement de revenus dit déjà l'essentiel : le marché du travail le suit en silence.
  add(salaryRate ? 0 : skillRate, (v) => `Valeur sur le marché ${formatSignedPercent(v)}`);
  add(businessRate, (v) => `Bénéfice de l’entreprise ${formatSignedPercent(v)}`);
  // Un nouveau mode de vie dure ; un arrangement passager s'annonce à part, avec sa durée.
  addExpenses(expenses + (durationMonths ? 0 : monthlyExpenses * priceLevel), '');
  addExpenses(durationMonths ? monthlyExpenses * priceLevel : 0, duration);
  add(rating, (v) => `Note ${formatSignedRating(v)}`);
  add(condition, (v) => `État ${formatSignedPercent(v)}`);
  add(demandRate, (v) => `Clients ${formatSignedPercent(v)} pendant ${demandMonths} mois`);
  add(morale, (v) => `Moral ${formatSignedPoints(v)}`);
  return [...lines, ...facts.map((text): EffectLine => ({ text, tone: 'neutral' }))];
}

/**
 * Ce que le joueur sait avant de choisir : les conséquences communes à toutes les issues.
 * Les autres restent cachées et le choix est signalé comme incertain.
 */
export function previewChoice(
  choice: EventChoice,
  game: GameState,
  nightValue?: number,
): { lines: EffectLine[]; isUncertain: boolean } {
  const [first, ...others] = choice.outcomes.map(({ effects }) =>
    effects.flatMap((effect) => describeEffect(effect, game, nightValue)),
  );
  const lines = first.filter((line) =>
    others.every((candidate) => candidate.some(({ text }) => text === line.text)),
  );
  return { lines, isUncertain: others.length > 0 };
}

/** Ce qu'un choix laisse sur le compte qui le paie. */
export interface BalanceChange {
  after: number;
  /** Parts de la barre, de 0 à 1 : ce qui reste, puis ce qui part ou s'ajoute. */
  kept: number;
  moved: number;
  isGain: boolean;
}

/** En dessous de cette part du compte, une barre ne montrerait rien. */
const MIN_VISIBLE_SHARE = 0.02;

/** Montant immédiat d'un choix, ou null s'il dépend de l'issue. */
function getCertainAmount(choice: EventChoice, game: GameState, isGroupEvent: boolean) {
  const amounts = choice.outcomes.map((outcome) => {
    const { cash, groupCash } = getImmediateImpact(game, outcome);
    return isGroupEvent ? groupCash : cash;
  });
  return amounts.every((amount) => Math.abs(amount - amounts[0]) < MIN_AMOUNT) ? amounts[0] : null;
}

/** Barre de chaque choix, à la même échelle pour les comparer d'un coup d'œil. */
export function getBalanceChanges(
  choices: EventChoice[],
  game: GameState,
  isGroupEvent: boolean,
): (BalanceChange | null)[] {
  const balance = isGroupEvent ? (game.hotelGroup?.cash ?? 0) : game.cash;
  const amounts = choices.map((choice) => getCertainAmount(choice, game, isGroupEvent));
  const scale = Math.max(balance, ...amounts.map((amount) => balance + (amount ?? 0)));
  return amounts.map((amount) => {
    if (amount === null || scale <= 0 || Math.abs(amount) < scale * MIN_VISIBLE_SHARE) {
      return null;
    }
    const after = balance + amount;
    const kept = Math.max(0, Math.min(balance, after));
    const top = Math.max(0, balance, after);
    return { after, kept: kept / scale, moved: (top - kept) / scale, isGain: amount > 0 };
  });
}
