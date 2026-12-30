import type { EventChoice, EventEffect } from '../types';
import {
  formatSignedEuros,
  formatSignedPercent,
  formatSignedRating,
  formatSignedShortEuros,
} from './format';

export interface EffectLine {
  text: string;
  tone: 'good' | 'bad';
}

/** Prix du jour, pour convertir les effets en euros. */
export interface EventPrices {
  priceLevel: number;
  /** Prix d'une nuit dans toutes les chambres des hôtels concernés. */
  nightValue: number;
}

/** Conséquences d'un effet, aux prix du jour. */
export function describeEffect(
  effect: EventEffect,
  { priceLevel, nightValue }: EventPrices,
): EffectLine[] {
  const { delayMonths, durationMonths, cash, salaryRate, monthlyExpenses, morale } = effect;
  const { skillRate, businessRate } = effect;
  const { nights, rating, condition, demandRate, demandMonths = 1 } = effect.hotel ?? {};
  const delay = delayMonths ? ` dans ${delayMonths} mois` : '';
  const duration = durationMonths ? ` pendant ${durationMonths} mois` : '';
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
  add(cash, (v) => formatSignedEuros(v * priceLevel));
  add(nights, (v) => `Groupe ${formatSignedShortEuros(v * nightValue)}`);
  add(salaryRate, (v) => `Revenus ${formatSignedPercent(v)}${duration}`);
  // Un changement de revenus dit déjà l'essentiel : le marché du travail le suit en silence.
  add(salaryRate ? 0 : skillRate, (v) => `Valeur sur le marché ${formatSignedPercent(v)}`);
  add(businessRate, (v) => `Bénéfice de l’entreprise ${formatSignedPercent(v)}`);
  add(
    monthlyExpenses,
    (v) => `Dépenses ${formatSignedEuros(v * priceLevel)}/mois${duration}`,
    (monthlyExpenses ?? 0) < 0,
  );
  add(rating, (v) => `Note ${formatSignedRating(v)}`);
  add(condition, (v) => `État ${formatSignedPercent(v)}`);
  add(demandRate, (v) => `Clients ${formatSignedPercent(v)} pendant ${demandMonths} mois`);
  add(morale, (v) => `Moral ${v > 0 ? '+' : '−'}${Math.abs(v)}`);
  return lines;
}

/**
 * Ce que le joueur sait avant de choisir : les conséquences communes à toutes les issues.
 * Les autres restent cachées et le choix est signalé comme incertain.
 */
export function previewChoice(
  choice: EventChoice,
  prices: EventPrices,
): { lines: EffectLine[]; isUncertain: boolean } {
  const [first, ...others] = choice.outcomes.map(({ effects }) =>
    effects.flatMap((effect) => describeEffect(effect, prices)),
  );
  const lines = first.filter((line) =>
    others.every((candidate) => candidate.some(({ text }) => text === line.text)),
  );
  return { lines, isUncertain: others.length > 0 };
}
