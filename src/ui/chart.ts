import type { MonthlySnapshot } from '../types';

/** Point d'une courbe, avec son mois pour pouvoir le dater. */
export interface ChartPoint {
  month: number;
  value: number;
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
  history.map(({ month, netWorth }) => ({ month, value: netWorth }));

export const getPricePoints = (history: MonthlySnapshot[], assetId: string): ChartPoint[] =>
  history.map(({ month, prices }) => ({ month, value: prices[assetId] }));

export interface ChartGeometry {
  /** Position de chaque point, en pourcentage de la largeur et de la hauteur. */
  positions: { x: number; y: number }[];
  linePath: string;
  areaPath: string;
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
 * valeurs de toutes les séries du même dessin, pour qu'elles partagent leur échelle.
 */
export function buildChart(values: number[], scale = values): ChartGeometry {
  const positions = values.map((value, index) => ({
    x: (index / (values.length - 1)) * 100,
    y: getVerticalPosition(value, scale),
  }));
  const linePath = positions
    .map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`)
    .join('');
  return { positions, linePath, areaPath: `${linePath}L100 100L0 100Z` };
}

/** Variation entre deux valeurs. Le pourcentage n'a pas de sens en partant de zéro ou moins. */
export function getChange(from: number, to: number): { amount: number; rate: number | null } {
  return { amount: to - from, rate: from > 0 ? to / from - 1 : null };
}
