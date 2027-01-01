import { describe, expect, it } from 'vitest';
import { easeTo } from '../src/ui/animation';
import {
  buildChart,
  getChange,
  getChartRanges,
  getGrowth,
  getNetWorthPoints,
  getVerticalPosition,
  keepLastMonths,
  splitGrowth,
  type ChartPoint,
} from '../src/ui/chart';

describe('buildChart', () => {
  it('va de gauche à droite, et plus haut quand la valeur monte', () => {
    const { positions, linePath, areaPath } = buildChart([10, 30, 20]);
    expect(positions.map(({ x }) => x)).toEqual([0, 50, 100]);
    expect(positions[1].y).toBeLessThan(positions[2].y);
    expect(positions[2].y).toBeLessThan(positions[0].y);
    expect(linePath).toBe('M0.00 94.00L50.00 6.00L100.00 50.00');
    expect(areaPath).toBe(`${linePath}L100 100L0 100Z`);
  });

  it('décale une série qui commence plus tard, sans déborder à sa gauche', () => {
    const scale = [0, 100];
    const { positions, areaPath, abovePath, linePath } = buildChart([0, 100], scale, 2);
    expect(positions.map(({ x }) => x)).toEqual([(2 / 3) * 100, 100]);
    expect(linePath).toBe('M66.67 94.00L100.00 6.00');
    expect(areaPath).toBe(`${linePath}L100 100L66.67 100Z`);
    expect(abovePath).toBe(`${linePath}L100 0L66.67 0Z`);
  });

  it('trace une série constante au milieu, sans NaN', () => {
    expect(buildChart([500, 500]).positions).toEqual([
      { x: 0, y: 50 },
      { x: 100, y: 50 },
    ]);
    expect(buildChart([0, 0, 0]).linePath).not.toContain('NaN');
  });

  it('partage une échelle entre deux courbes du même dessin', () => {
    const saved = [0, 420];
    const invested = [0, 840];
    const lower = buildChart(saved, invested).positions;
    const upper = buildChart(invested, invested).positions;
    expect(lower[0].y).toBe(upper[0].y);
    // Deux fois moins d'argent : deux fois moins haut.
    expect(lower[0].y - lower[1].y).toBeCloseTo((upper[0].y - upper[1].y) / 2, 12);
  });

  it('garde les patrimoines négatifs dans le cadre', () => {
    for (const { y } of buildChart([-800, 200, -2_500, 0]).positions) {
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(100);
    }
  });
});

describe('épargne et gains', () => {
  const points = (...values: [value: number, saved?: number][]): ChartPoint[] =>
    values.map(([value, saved], month) => ({ month, value, saved }));
  const growthAt = (list: ChartPoint[], index: number) =>
    getGrowth(splitGrowth(list)!, list, index);

  it('se séparent depuis le premier point affiché', () => {
    // 1 500 € au départ, 1 000 € de plus mis de côté, et 300 € gagnés en chemin.
    const list = points([1_500, 1_500], [2_050, 2_000], [2_800, 2_500]);
    expect(splitGrowth(list)).toEqual({ start: 0, savedValues: [1_500, 2_000, 2_500] });
    expect(growthAt(list, 0)).toEqual({ saved: 0, gained: 0 });
    expect(growthAt(list, 2)).toEqual({ saved: 1_000, gained: 300 });
    // Sur une durée plus courte, seuls comptent les gains de cette durée.
    expect(growthAt(list.slice(1), 1)).toEqual({ saved: 500, gained: 250 });
  });

  it('s’additionnent toujours pour donner la variation affichée', () => {
    const list = points([900, 1_000], [400, 1_200], [5_000, 700], [-200, -350]);
    for (const [index, { value }] of list.entries()) {
      const { saved, gained } = growthAt(list, index);
      expect(saved + gained).toBeCloseTo(value - 900, 10);
    }
  });

  it('partent du premier mois connu dans une ancienne partie', () => {
    const list = points([10_000], [11_000], [12_000, 9_000], [12_700, 9_500]);
    expect(splitGrowth(list)).toEqual({ start: 2, savedValues: [12_000, 12_500] });
    expect(growthAt(list, 0)).toEqual({ saved: 0, gained: 0 });
    expect(growthAt(list, 3)).toEqual({ saved: 500, gained: 200 });
  });

  it('attendent deux mois connus', () => {
    expect(splitGrowth(points([10_000], [11_000]))).toBeNull();
    expect(splitGrowth(points([10_000], [11_000, 9_000]))).toBeNull();
  });

  it('viennent de l’historique de la partie', () => {
    const history = [
      { month: 4, netWorth: 50, prices: {} },
      { month: 5, netWorth: 90, saved: 70, prices: {} },
    ];
    expect(getNetWorthPoints(history)).toEqual([
      { month: 4, value: 50, saved: undefined },
      { month: 5, value: 90, saved: 70 },
    ]);
  });
});

describe('getVerticalPosition', () => {
  it('situe une valeur sur la même échelle que la courbe', () => {
    const values = [-50, 0, 150];
    const { points } = { points: values.map((value) => getVerticalPosition(value, values)) };
    expect(points[0]).toBeGreaterThan(points[1]);
    expect(points[1]).toBeGreaterThan(points[2]);
    // Zéro est au quart de la hauteur utile, en partant du bas.
    expect((points[0] - points[1]) / (points[0] - points[2])).toBeCloseTo(0.25, 12);
    expect(buildChart(values).linePath).toContain(points[1].toFixed(2));
  });

  it('place une série constante au milieu', () => {
    expect(getVerticalPosition(7, [7, 7])).toBe(50);
  });
});

describe('durées affichées', () => {
  const labels = (pointCount: number) => getChartRanges(pointCount).map(({ label }) => label);

  it('ne propose une durée que si la partie est plus longue', () => {
    expect(labels(13)).toEqual(['Tout']);
    expect(labels(14)).toEqual(['1 an', 'Tout']);
    expect(labels(62)).toEqual(['1 an', '5 ans', 'Tout']);
  });

  it('compte le point de départ en plus des mois demandés', () => {
    expect(keepLastMonths([1, 2, 3, 4, 5], 2)).toEqual([3, 4, 5]);
    expect(keepLastMonths([1, 2], 12)).toEqual([1, 2]);
    expect(keepLastMonths([1, 2, 3], Infinity)).toEqual([1, 2, 3]);
  });
});

describe('getChange', () => {
  it('donne le montant et le pourcentage', () => {
    expect(getChange(200, 250)).toEqual({ amount: 50, rate: 0.25 });
  });

  it('ne calcule pas de pourcentage en partant de zéro ou d’une dette', () => {
    expect(getChange(0, 100).rate).toBeNull();
    expect(getChange(-500, 100)).toEqual({ amount: 600, rate: null });
  });
});

describe('easeTo', () => {
  it('part de l’ancienne valeur et finit exactement sur la nouvelle', () => {
    expect(easeTo(100, 0.1 + 0.2, 0)).toBe(100);
    expect(easeTo(100, 0.1 + 0.2, 1)).toBe(0.1 + 0.2);
    expect(easeTo(100, 200, 1.4)).toBe(200);
    expect(easeTo(100, 200, -0.1)).toBe(100);
  });

  it('avance sans jamais reculer ni dépasser', () => {
    const steps = Array.from({ length: 11 }, (_, index) => easeTo(0, 50, index / 10));
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(Math.max(...steps)).toBe(50);
  });
});
