import type { CareerOption } from '../core/career';
import { getMarketGap } from '../core/common';
import type { GameState } from '../types';
import { formatDuration, formatSignedPercent, formatWholePercent } from './format';

/** En dessous de 5 % d'écart, le salaire et le marché vont au même pas. */
const NOTICEABLE_GAP = 0.05;

/** Situe les revenus du joueur face au marché du travail. */
export function describeWork(game: GameState): { text: string; isLate: boolean } {
  const calm = (text: string) => ({ text, isLate: false });
  if (game.workStatus === 'student') {
    return calm('Tes études passent d’abord. Un petit boulot peut aider à finir le mois.');
  }
  if (game.workStatus === 'founder') {
    return calm('Ton entreprise est ton métier\u00a0: tu vis de ses bénéfices.');
  }
  const isFreelance = game.workStatus === 'freelance';
  const gap = getMarketGap(game);
  if (gap >= NOTICEABLE_GAP) {
    const advice = isFreelance
      ? 'Tes tarifs ne suivent pas les prix\u00a0: à toi de les augmenter.'
      : 'Ton salaire ne suit pas les prix\u00a0: à toi de demander mieux.';
    return {
      text: `Le marché paie ${formatWholePercent(gap)} de plus pour ton travail. ${advice}`,
      isLate: true,
    };
  }
  if (gap <= -NOTICEABLE_GAP) {
    return calm('Tu gagnes mieux que le prix du marché. La prochaine hausse sera plus dure à obtenir.');
  }
  return calm(
    isFreelance ? 'Tes tarifs suivent le prix du marché.' : 'Ton salaire suit le prix du marché.',
  );
}

/** Ce que rapporte une démarche réussie : « +4,2 % », « +25 % pendant 4 mois ». */
export function describeCareerGain({ move, raise }: CareerOption): string {
  if (raise > 0) {
    return formatSignedPercent(raise);
  }
  const effect = move.successes
    .flatMap(({ effects }) => effects)
    .find(({ salaryRate, skillRate }) => salaryRate || skillRate);
  const rate = formatSignedPercent(effect?.salaryRate ?? effect?.skillRate ?? 0);
  if (effect?.durationMonths) {
    return `${rate} pendant ${effect.durationMonths} mois`;
  }
  return effect?.delayMonths ? `${rate} dans ${effect.delayMonths} mois` : rate;
}

/** Démarches à retenter plus tard, en une phrase ; vide s'il n'y en a pas. */
export function describeWaiting(options: CareerOption[]): string {
  const waiting = options.filter(({ monthsLeft }) => monthsLeft > 0);
  return waiting
    .map(({ move, monthsLeft }) => `${move.name}\u00a0: dans ${formatDuration(monthsLeft)}.`)
    .join(' ');
}
