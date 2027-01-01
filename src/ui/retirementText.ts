import { requireOnlyAsset, GAME_DATA } from '../core/gameData';
import { getOwnSavings, getSustainableIncome } from '../core/retirement';
import type { RetirementReport } from '../types';
import { formatGameDate, formatOfGameDate, formatShortEuros, formatWholePercent } from './format';

// Leçons du bilan de retraite : chaque texte tient compte de ce que le joueur a vraiment vécu.

/** Écart en dessous duquel deux stratégies se valent. */
const TIE = 0.05;

/** Le patrimoine peut-il remplacer un revenu du travail ? */
export function describeIndependence(report: RetirementReport): string {
  const share = getSustainableIncome(report) / Math.max(1, report.monthlyExpenses);
  if (share >= 1) {
    return 'Ton patrimoine peut payer toutes tes dépenses\u00a0: travailler devient un choix.';
  }
  return share < 0.01
    ? 'Ton patrimoine ne peut pas encore remplacer un revenu.'
    : `Ton patrimoine peut payer ${formatWholePercent(share)} de tes dépenses. Le reste viendrait d’une pension ou d’un travail.`;
}

/** Le joueur face au portefeuille témoin, qui a vécu la même vie. */
export function describeComparison({ netWorth, passiveNetWorth }: RetirementReport): string {
  // Un grand train de vie, payé par des hôtels ou une entreprise, ruine le témoin.
  if (passiveNetWorth < 0 && netWorth > 0) {
    return 'Avec elle, tes revenus du travail n’auraient pas suffi à payer ta vie. Ce sont tes placements qui l’ont financée.';
  }
  const gap = netWorth - passiveNetWorth;
  if (Math.abs(gap) <= TIE * Math.abs(passiveNetWorth)) {
    return 'Match nul\u00a0: tes choix valent la stratégie la plus simple.';
  }
  return gap > 0
    ? `Tes choix ont rapporté ${formatShortEuros(gap)} de plus. Tu as pris plus de risques, et ils ont payé.`
    : `Elle aurait donné ${formatShortEuros(-gap)} de plus, sans effort. Battre le marché est difficile, même pour les professionnels.`;
}

/** Ce qui vient du travail et ce qui vient de l'argent placé. */
export function describeSources(report: RetirementReport): string {
  const own = getOwnSavings(report);
  const gain = report.netWorth - own;
  if (gain <= 0) {
    return 'Frais, impôts et inflation compris, tes placements t’ont coûté plus qu’ils n’ont rapporté.';
  }
  return own > 0
    ? `Sur 100\u00a0€ de patrimoine, ${Math.round((100 * gain) / report.netWorth)}\u00a0€ viennent de tes placements. C’est l’effet des intérêts composés, année après année.`
    : 'Tu as dépensé plus que tes revenus du travail\u00a0: ton patrimoine vient tout entier de tes placements.';
}

/** Impôts, frais et intérêts, comparés à ce que le travail a rapporté. */
export function describeCosts({
  taxes,
  fees,
  loanInterest,
  workIncome,
  gains,
}: RetirementReport): string {
  const total = taxes + fees + loanInterest;
  const usedPea = gains.some(({ assetId }) => assetId === requireOnlyAsset(GAME_DATA, 'pea').id);
  const hasGroup = gains.some(
    ({ assetId }) => assetId === requireOnlyAsset(GAME_DATA, 'hotelGroup').id,
  );
  return [
    workIncome > 0 &&
      `L’équivalent de ${formatWholePercent(total / workIncome)} de tes revenus du travail.`,
    !usedPea && 'Un PEA aurait allégé l’impôt sur tes gains en bourse.',
    hasGroup && 'Ton groupe hôtelier paie ses propres impôts, frais et intérêts, à part.',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Unité des montants, et début des comptes si la partie est plus ancienne qu'eux. */
export const describeScope = ({ month, startMonth }: RetirementReport): string =>
  [
    `Tous les montants sont en euros ${formatOfGameDate(month)}, inflation déduite.`,
    startMonth > 0 &&
      `Les comptes commencent en ${formatGameDate(startMonth)}\u00a0: ce que tu possédais alors compte comme mis de côté par toi.`,
  ]
    .filter(Boolean)
    .join(' ');
