import type { MonthlySnapshot } from '../types';

/** Point d'une courbe, avec son mois pour pouvoir le dater. */
export interface ChartPoint {
  month: number;
  value: number;
  /** Part mise de côté par le joueur, si elle est connue : le reste, ses placements l'ont gagné. */
  saved?: number;
}

export interface ChartRange {
  label: string;
  months: number;
}

const ALL_MONTHS: ChartRange = { label: 'Tout', months: Infinity };
const SHORT_RANGES: ChartRange[] = [
  { label: '1 an', months: 12 },
  { label: '5 ans', months: 60 },
];

/** Durées qui montrent autre chose que la courbe entière. */
export const getChartRanges = (pointCount: number): ChartRange[] => [
  ...SHORT_RANGES.filter(({ months }) => pointCount > months + 1),
  ALL_MONTHS,
];

/** Garde les `months` derniers mois, plus leur point de départ. */
export const keepLastMonths = <T>(points: T[], months: number): T[] =>
  points.slice(-(months + 1));

export const getNetWorthPoints = (history: MonthlySnapshot[]): ChartPoint[] =>
  history.map(({ month, netWorth, saved }) => ({ month, value: netWorth, saved }));

export const getPricePoints = (history: MonthlySnapshot[], assetId: string): ChartPoint[] =>
  history.map(({ month, prices }) => ({ month, value: prices[assetId] }));

/** Ce qui fait monter un patrimoine, depuis le premier mois où ses deux parts sont connues. */
export interface GrowthSplit {
  /** Rang de ce premier mois : 0, sauf dans une partie plus ancienne que ces comptes. */
  start: number;
  /** Ce que vaudrait le patrimoine, mois après mois, si rien n'avait fructifié depuis. */
  savedValues: number[];
}

/** Sépare ce que le joueur a mis de côté de ce que son argent a gagné ; null s'il est trop tôt. */
export function splitGrowth(points: ChartPoint[]): GrowthSplit | null {
  const start = points.findIndex(({ saved }) => saved !== undefined);
  if (start === -1 || start > points.length - 2) {
    return null;
  }
  const { value, saved: firstSaved = 0 } = points[start];
  return {
    start,
    savedValues: points.slice(start).map(({ saved = 0 }) => value + saved - firstSaved),
  };
}

/** Ce que le joueur a mis de côté et ce que ses placements ont gagné, jusqu'à ce point de la courbe. */
export function getGrowth(
  { start, savedValues }: GrowthSplit,
  points: ChartPoint[],
  index: number,
): { saved: number; gained: number } {
  // Avant les premiers comptes, rien ne distingue encore l'un de l'autre.
  const known = Math.max(0, index - start);
  return {
    saved: savedValues[known] - savedValues[0],
    gained: points[start + known].value - savedValues[known],
  };
}

export interface ChartGeometry {
  /** Position de chaque point, en pourcentage de la largeur et de la hauteur. */
  positions: { x: number; y: number }[];
  linePath: string;
  /** Surface sous la ligne, puis au-dessus. */
  areaPath: string;
  abovePath: string;
}

/** Marge en haut et en bas, pour que la ligne ne touche jamais les bords. */
const VERTICAL_MARGIN = 6;

/** Hauteur d'une valeur sur une courbe qui montre `values`, de 0 (en haut) à 100. */
export function getVerticalPosition(value: number, values: number[]): number {
  const min = Math.min(...values);
  const spread = Math.max(...values) - min;
  // Une série constante est tracée au milieu.
  return spread === 0
    ? 50
    : VERTICAL_MARGIN + (1 - (value - min) / spread) * (100 - 2 * VERTICAL_MARGIN);
}

/**
 * Place une série dans un carré de 100 × 100. Il faut au moins deux valeurs. `scale` contient les
 * valeurs de toutes les séries du même dessin, pour qu'elles partagent leur échelle. `start` décale
 * vers la droite une série qui commence plus tard que les autres.
 */
export function buildChart(values: number[], scale = values, start = 0): ChartGeometry {
  const lastIndex = start + values.length - 1;
  const positions = values.map((value, index) => ({
    x: ((start + index) / lastIndex) * 100,
    y: getVerticalPosition(value, scale),
  }));
  const linePath = positions
    .map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`)
    .join('');
  const left = Number(positions[0].x.toFixed(2));
  return {
    positions,
    linePath,
    areaPath: `${linePath}L100 100L${left} 100Z`,
    abovePath: `${linePath}L100 0L${left} 0Z`,
  };
}

/** Variation entre deux valeurs. Le pourcentage n'a pas de sens en partant de zéro ou moins. */
export function getChange(from: number, to: number): { amount: number; rate: number | null } {
  return { amount: to - from, rate: from > 0 ? to / from - 1 : null };
}
