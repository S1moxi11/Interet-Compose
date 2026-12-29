import { describe, expect, it } from 'vitest';
import {
  advanceBusiness,
  getBusinessValue,
  getExpectedProfit,
  getFailureRisk,
} from '../src/core/business';
import { GAME_DATA } from '../src/core/engine';
import { createRandom, type RandomGenerator } from '../src/core/market';
import type { Business, BusinessAsset } from '../src/types';

const company = GAME_DATA.assets.find(
  (asset): asset is BusinessAsset => asset.kind === 'business',
)!;

/** Entreprise simple à calculer : lancement de 10 mois, aucun hasard. */
const steady: BusinessAsset = {
  ...company,
  profitVolatility: 0,
  marketSensitivity: 0,
  valuationMultiple: 4,
  rampUpMonths: 10,
  launchProfitRatio: -1,
  launchValueRatio: 0.3,
  earlyStage: { durationMonths: 36, annualGrowth: 0, annualVolatility: 0, monthlyFailureRate: 0 },
  matureStage: { annualGrowth: 0, annualVolatility: 0, monthlyFailureRate: 0 },
};

const business = (overrides: Partial<Business> = {}): Business => ({
  id: 'business-1',
  assetId: company.id,
  costBasis: 40_000,
  monthsActive: 0,
  normalMonthlyProfit: 1_000,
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
    const doomed = { ...steady, earlyStage: { ...steady.earlyStage, monthlyFailureRate: 1 } };
    expect(advanceBusiness(business(), doomed, 'expansion', fixedRandom(0.5))).toEqual({
      business: null,
      profit: 0,
    });
  });

  it('applique les risques des débuts, puis ceux de la maturité', () => {
    const asset = {
      ...steady,
      earlyStage: { ...steady.earlyStage, monthlyFailureRate: 1 },
      matureStage: { ...steady.matureStage, monthlyFailureRate: 0 },
    };
    const survives = (monthsActive: number) =>
      advanceBusiness(business({ monthsActive }), asset, 'expansion', fixedRandom(0.5)).business !==
      null;
    expect(survives(35)).toBe(false);
    expect(survives(36)).toBe(true);
  });

  it('souffre d’un krach si elle est sensible aux cycles', () => {
    const exposed = { ...steady, marketSensitivity: 0.5 };
    const after = advanceBusiness(business(), exposed, 'crash', fixedRandom(0.5)).business!;
    expect(after.normalMonthlyProfit).toBeLessThan(1_000);
    expect(after.normalMonthlyProfit).toBeGreaterThan(900);
  });
});

describe('risque et potentiel (vraies données du jeu)', () => {
  /** Fait vivre des entreprises pendant 5 ans, hors cycles économiques. */
  const simulate = (count: number) =>
    Array.from({ length: count }, (_, seed) => {
      const random = createRandom(seed * 104_729 + 7);
      let current: Business | null = business({ normalMonthlyProfit: company.targetMonthlyProfit });
      for (let month = 0; month < 60 && current; month++) {
        current = advanceBusiness(current, company, 'expansion', random).business;
      }
      return current ? getBusinessValue(current, company) : 0;
    });
  const values = simulate(3_000);
  const share = (test: (value: number) => boolean) => values.filter(test).length / values.length;

  it('calcule un risque de fermeture proche des chiffres de l’Insee', () => {
    expect(getFailureRisk(company, 0)).toBe(0);
    expect(getFailureRisk(company, 60)).toBeGreaterThan(0.31);
    expect(getFailureRisk(company, 60)).toBeLessThan(0.42);
    expect(getFailureRisk(company, 120)).toBeGreaterThan(getFailureRisk(company, 60));
  });

  it('ferme aussi souvent que le risque annoncé', () => {
    expect(Math.abs(share((value) => value === 0) - getFailureRisk(company, 60))).toBeLessThan(0.03);
  });

  it('peut multiplier sa valeur par cinq, mais rarement', () => {
    const jackpot = share((value) => value >= 5 * company.startupCost);
    expect(jackpot).toBeGreaterThan(0.04);
    expect(jackpot).toBeLessThan(0.2);
  });
});
