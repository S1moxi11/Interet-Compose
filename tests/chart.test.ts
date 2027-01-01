import { describe, expect, it } from 'vitest';
import { easeTo } from '../src/ui/animation';
import {
  buildChart,
  getChange,
  getChartRanges,
  getVerticalPosition,
  keepLastMonths,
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
