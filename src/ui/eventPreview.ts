import type { EventChoice, EventEffect } from '../types';
import { formatSignedEuros, formatSignedPercent } from './format';

export interface EffectLine {
  text: string;
  tone: 'good' | 'bad';
}

/** Conséquences d'un effet, aux prix du jour. */
export function describeEffect(effect: EventEffect, priceLevel: number): EffectLine[] {
  const { delayMonths, durationMonths, cash, salaryRate, monthlyExpenses, morale } = effect;
  const delay = delayMonths ? ` dans ${delayMonths} mois` : '';
  const duration = durationMonths ? ` pendant ${durationMonths} mois` : '';
  const lines: EffectLine[] = [];

  const add = (value: number | undefined, text: (value: number) => string, isGood: boolean) => {
    if (value) {
      lines.push({ text: text(value), tone: isGood ? 'good' : 'bad' });
    }
  };
  add(cash, (v) => `${formatSignedEuros(v * priceLevel)}${delay}`, (cash ?? 0) > 0);
  add(
    salaryRate,
    (v) => `Salaire ${formatSignedPercent(v)}${duration}${delay}`,
    (salaryRate ?? 0) > 0,
  );
  add(
    monthlyExpenses,
    (v) => `Dépenses ${formatSignedEuros(v * priceLevel)}/mois${duration}${delay}`,
    (monthlyExpenses ?? 0) < 0,
  );
  add(
    morale,
    (v) => `Moral ${v > 0 ? '+' : '−'}${Math.abs(v)}${delay}`,
    (morale ?? 0) > 0,
  );
  return lines;
}

/**
 * Ce que le joueur sait avant de choisir : les conséquences communes à toutes les issues.
 * Les autres restent cachées et le choix est signalé comme incertain.
 */
export function previewChoice(
  choice: EventChoice,
  priceLevel: number,
): { lines: EffectLine[]; isUncertain: boolean } {
  const [first, ...others] = choice.outcomes.map(({ effects }) =>
    effects.flatMap((effect) => describeEffect(effect, priceLevel)),
  );
  const lines = first.filter((line) =>
    others.every((candidate) => candidate.some(({ text }) => text === line.text)),
  );
  return { lines, isUncertain: others.length > 0 };
}
