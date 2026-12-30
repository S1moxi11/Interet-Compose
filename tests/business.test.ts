import { describe, expect, it } from 'vitest';
import {
  advanceBusiness,
  getBusinessValue,
  getExpectedProfit,
  getFailureRisk,
} from '../src/core/business';
import { GAME_DATA } from '../src/core/gameData';
import { createRandom, type RandomGenerator } from '../src/core/market';
import type { Business, BusinessAsset, BusinessCommitment, BusinessPlan } from '../src/types';

const company = GAME_DATA.assets.find(
  (asset): asset is BusinessAsset => asset.kind === 'business',
)!;
const { side, 'full-time': fullTime } = company.commitments;

/** Entreprise simple à calculer : lancement de 10 mois, aucun hasard. */
const steadyWith = (
  plan: Partial<BusinessPlan> = {},
  rules: Partial<BusinessAsset> = {},
): BusinessAsset => {
  const calm = { annualGrowth: 0, annualVolatility: 0, monthlyFailureRate: 0 };
  return {
    ...company,
    marketSensitivity: 0,
    ...rules,
    commitments: {
      ...company.commitments,
      side: {
        ...side,
        profitVolatility: 0,
        valuationMultiple: 4,
        rampUpMonths: 10,
        launchProfitRatio: -1,
        launchValueRatio: 0.3,
        earlyStage: { ...calm, durationMonths: 36 },
        matureStage: calm,
        ...plan,
      },
    },
  };
};
const steady = steadyWith();
const steadyPlan = steady.commitments.side;

const business = (overrides: Partial<Business> = {}): Business => ({
  id: 'business-1',
  assetId: company.id,
  costBasis: 40_000,
  monthsActive: 0,
  normalMonthlyProfit: 1_000,
  commitment: 'side',
  ...overrides,
});

const fixedRandom = (value: number): RandomGenerator => ({ next: () => value, getState: () => 0 });

describe('lancement', () => {
  it('commence par des pertes, atteint l’équilibre puis le bénéfice normal', () => {
    const profitAt = (monthsActive: number) => getExpectedProfit(business({ monthsActive }), steady);
    expect(profitAt(0)).toBe(-1_000);
    expect(profitAt(5)).toBe(0);
    expect(profitAt(10)).toBe(1_000);
    expect(profitAt(200)).toBe(1_000);
  });

  it('se revend mal au début, puis quatre ans de bénéfices', () => {
    const valueAt = (monthsActive: number) => getBusinessValue(business({ monthsActive }), steady);
    expect(valueAt(0)).toBeCloseTo(0.3 * 48_000, 6);
    expect(valueAt(10)).toBe(48_000);
    expect(valueAt(0)).toBeLessThan(40_000);
  });
});

describe('advanceBusiness', () => {
  it('verse le bénéfice attendu quand il n’y a aucun hasard', () => {
    const result = advanceBusiness(business({ monthsActive: 10 }), steady, 'expansion', fixedRandom(0.5));
    expect(result.profit).toBe(1_000);
    expect(result.business).toMatchObject({ monthsActive: 11, normalMonthlyProfit: 1_000 });
  });

  it('ferme sans dette ni bénéfice quand elle échoue', () => {
    const doomed = steadyWith({ earlyStage: { ...steadyPlan.earlyStage, monthlyFailureRate: 1 } });
    expect(advanceBusiness(business(), doomed, 'expansion', fixedRandom(0.5))).toEqual({
      business: null,
      profit: 0,
    });
  });

  it('applique les risques des débuts, puis ceux de la maturité', () => {
    const asset = steadyWith({
      earlyStage: { ...steadyPlan.earlyStage, monthlyFailureRate: 1 },
      matureStage: { ...steadyPlan.matureStage, monthlyFailureRate: 0 },
    });
    const survives = (monthsActive: number) =>
      advanceBusiness(business({ monthsActive }), asset, 'expansion', fixedRandom(0.5)).business !==
      null;
    expect(survives(35)).toBe(false);
    expect(survives(36)).toBe(true);
  });

  it('souffre d’un krach si elle est sensible aux cycles', () => {
    const exposed = steadyWith({}, { marketSensitivity: 0.5 });
    const after = advanceBusiness(business(), exposed, 'crash', fixedRandom(0.5)).business!;
    expect(after.normalMonthlyProfit).toBeLessThan(1_000);
    expect(after.normalMonthlyProfit).toBeGreaterThan(900);
  });
});

describe('risque et potentiel (vraies données du jeu)', () => {
  /** Fait vivre des entreprises pendant 5 ans, hors cycles économiques. */
  const simulate = (count: number, commitment: BusinessCommitment = 'side') =>
    Array.from({ length: count }, (_, seed) => {
      const random = createRandom(seed * 104_729 + 7);
      const { targetMonthlyProfit } = company.commitments[commitment];
      let current: Business | null = business({
        commitment,
        normalMonthlyProfit: targetMonthlyProfit,
      });
      for (let month = 0; month < 60 && current; month++) {
        current = advanceBusiness(current, company, 'expansion', random).business;
      }
      return current ? getBusinessValue(current, company) : 0;
    });
  const values = simulate(3_000);
  const share = (test: (value: number) => boolean, sample = values) =>
    sample.filter(test).length / sample.length;

  it('calcule un risque de fermeture proche des chiffres de l’Insee', () => {
    expect(getFailureRisk(side, 0)).toBe(0);
    expect(getFailureRisk(side, 60)).toBeGreaterThan(0.31);
    expect(getFailureRisk(side, 60)).toBeLessThan(0.42);
    expect(getFailureRisk(side, 120)).toBeGreaterThan(getFailureRisk(side, 60));
  });

  it('ferme aussi souvent que le risque annoncé', () => {
    expect(Math.abs(share((value) => value === 0) - getFailureRisk(side, 60))).toBeLessThan(0.03);
    const closed = share((value) => value === 0, simulate(3_000, 'full-time'));
    expect(Math.abs(closed - getFailureRisk(fullTime, 60))).toBeLessThan(0.03);
  });

  it('peut multiplier sa valeur par cinq, mais rarement', () => {
    const jackpot = share((value) => value >= 5 * company.startupCost);
    expect(jackpot).toBeGreaterThan(0.04);
    expect(jackpot).toBeLessThan(0.2);
  });
});
