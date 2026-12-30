import { describe, expect, it } from 'vitest';
import { annualToMonthlyRate } from '../src/core/finance';
import { GAME_DATA } from '../src/core/gameData';
import {
  advanceMarket,
  createMarket,
  createRandom,
  monthlyAssetReturn,
  nextGaussian,
  nextPhase,
  type RandomGenerator,
} from '../src/core/market';
import type { MarketAsset, MarketPhase, MarketState, SecurityAsset } from '../src/types';

const etf: SecurityAsset = {
  id: 'etf',
  kind: 'security',
  name: 'ETF',
  description: '',
  unlockLevel: 1,
  isListed: true,
  initialPrice: 100,
  annualReturn: 0.07,
  annualVolatility: 0.14,
  marketSensitivity: 1,
  transactionFeeRate: 0,
};

/** Générateur qui renvoie toujours la même valeur. */
const fixedRandom = (value: number): RandomGenerator => ({
  next: () => value,
  getState: () => 0,
});

const simulate = (seed: number, months: number, assets: MarketAsset[] = [etf]): MarketState[] => {
  const random = createRandom(seed);
  const history = [createMarket(assets)];
  for (let month = 0; month < months; month++) {
    history.push(advanceMarket(history[month], assets, random));
  }
  return history;
};

const mean = (values: number[]): number =>
  values.reduce((total, value) => total + value, 0) / values.length;

describe('createRandom', () => {
  it('reproduit la même suite avec la même graine', () => {
    const a = createRandom(42);
    const b = createRandom(42);
    const c = createRandom(43);
    const sequence = Array.from({ length: 5 }, () => a.next());
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(sequence);
    expect(Array.from({ length: 5 }, () => c.next())).not.toEqual(sequence);
  });

  it('reprend la suite depuis un état sauvegardé', () => {
    const original = createRandom(7);
    original.next();
    const restored = createRandom(original.getState());
    expect(restored.next()).toBe(original.next());
  });

  it('reste dans [0, 1[ avec une moyenne proche de 0,5', () => {
    const random = createRandom(1);
    const draws = Array.from({ length: 20_000 }, () => random.next());
    expect(Math.min(...draws)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...draws)).toBeLessThan(1);
    expect(mean(draws)).toBeCloseTo(0.5, 1);
  });
});

describe('nextGaussian', () => {
  it('a une moyenne de 0 et un écart-type de 1', () => {
    const random = createRandom(2);
    const draws = Array.from({ length: 50_000 }, () => nextGaussian(random));
    expect(Math.abs(mean(draws))).toBeLessThan(0.02);
    expect(Math.abs(mean(draws.map((x) => x * x)) - 1)).toBeLessThan(0.03);
  });

  it('reste un nombre fini aux bornes du tirage', () => {
    expect(Number.isFinite(nextGaussian(fixedRandom(0)))).toBe(true);
    expect(Number.isFinite(nextGaussian(fixedRandom(1 - 2 ** -32)))).toBe(true);
  });
});

describe('nextPhase (cycles économiques)', () => {
  it('peut passer de l’expansion au krach, à la récession, ou y rester', () => {
    expect(nextPhase('expansion', fixedRandom(0))).toBe('crash');
    expect(nextPhase('expansion', fixedRandom(0.01))).toBe('recession');
    expect(nextPhase('expansion', fixedRandom(0.5))).toBe('expansion');
  });

  it('sort toujours d’un krach ou d’une récession par une reprise', () => {
    expect(nextPhase('crash', fixedRandom(0))).toBe('recovery');
    expect(nextPhase('recession', fixedRandom(0))).toBe('recovery');
    expect(nextPhase('recovery', fixedRandom(0))).toBe('expansion');
  });

  it('visite toutes les phases, avec des krachs rares et courts', () => {
    const phases = simulate(3, 6_000).map((market) => market.phase);
    const share = (phase: MarketPhase) =>
      phases.filter((current) => current === phase).length / phases.length;
    expect(share('expansion')).toBeGreaterThan(0.5);
    expect(share('crash')).toBeGreaterThan(0);
    expect(share('crash')).toBeLessThan(0.05);
    expect(share('recession')).toBeGreaterThan(share('crash'));
    expect(share('recovery')).toBeGreaterThan(share('crash'));
  });
});

describe('monthlyAssetReturn', () => {
  it('redonne le taux mensuel composé sans volatilité ni sensibilité aux cycles', () => {
    const steady = { annualReturn: 0.07, annualVolatility: 0, marketSensitivity: 0 };
    for (const phase of ['expansion', 'recession', 'crash', 'recovery'] as const) {
      expect(monthlyAssetReturn(steady, phase, fixedRandom(0.3))).toBeCloseTo(
        annualToMonthlyRate(0.07),
        12,
      );
    }
  });

  it('chute pendant un krach, d’autant plus que l’actif est sensible au marché', () => {
    const crashReturn = (marketSensitivity: number) =>
      monthlyAssetReturn(
        { annualReturn: 0.07, annualVolatility: 0, marketSensitivity },
        'crash',
        fixedRandom(0.5),
      );
    expect(crashReturn(1)).toBeLessThan(-0.1);
    expect(crashReturn(1.3)).toBeLessThan(crashReturn(1));
    expect(crashReturn(0.2)).toBeGreaterThan(-0.03);
  });

  it('ne fait jamais perdre 100 % ou plus, même pour un actif extrême', () => {
    const extreme = { annualReturn: -0.5, annualVolatility: 5, marketSensitivity: 3 };
    const random = createRandom(4);
    for (let i = 0; i < 5_000; i++) {
      expect(monthlyAssetReturn(extreme, 'crash', random)).toBeGreaterThan(-1);
    }
  });
});

describe('advanceMarket', () => {
  it('est reproductible et ne modifie pas l’état reçu', () => {
    const market = createMarket([etf]);
    const snapshot = structuredClone(market);
    const next = advanceMarket(market, [etf], createRandom(5));
    expect(market).toEqual(snapshot);
    expect(advanceMarket(market, [etf], createRandom(5))).toEqual(next);
    expect(next.prices.etf).not.toBe(100);
  });

  it('garde des prix positifs et une inflation réaliste pendant 100 ans', () => {
    for (const market of simulate(6, 1_200)) {
      expect(market.prices.etf).toBeGreaterThan(0);
      expect(market.annualInflation).toBeGreaterThan(0);
      expect(market.annualInflation).toBeLessThanOrEqual(0.025);
    }
  });

  it('fait monter le niveau des prix de 2 à 2,5 % par an en moyenne', () => {
    const years = 200;
    const finalLevel = simulate(8, years * 12).at(-1)!.priceLevel;
    const averageInflation = finalLevel ** (1 / years) - 1;
    expect(averageInflation).toBeGreaterThan(0.019);
    expect(averageInflation).toBeLessThan(0.025);
  });

  it('donne à long terme le rendement annoncé (7 % par an), cycles compris', () => {
    const years = 40;
    const annualized = Array.from({ length: 400 }, (_, seed) => {
      const finalPrice = simulate(seed * 7_919 + 1, years * 12).at(-1)!.prices.etf;
      return Math.log(finalPrice / 100) / years;
    });
    expect(Math.expm1(mean(annualized))).toBeGreaterThan(0.065);
    expect(Math.expm1(mean(annualized))).toBeLessThan(0.075);
  });

  it('peut perdre de l’argent sur un an, mais presque jamais sur 20 ans', () => {
    const lossShare = (months: number) => {
      const losses = Array.from({ length: 400 }, (_, seed) => simulate(seed * 104_729 + 3, months))
        .map((history) => history.at(-1)!.prices.etf)
        .filter((price) => price < 100);
      return losses.length / 400;
    };
    expect(lossShare(12)).toBeGreaterThan(0.15);
    expect(lossShare(240)).toBeLessThan(0.1);
  });
});

describe('cryptomonnaie (vraies données du jeu)', () => {
  const crypto = GAME_DATA.assets.find(({ id }) => id === 'crypto') as SecurityAsset;
  const multiples = Array.from({ length: 1_000 }, (_, seed) => {
    const history = simulate(seed * 7_919 + 5, 60, [crypto]);
    return history.at(-1)!.prices.crypto / crypto.initialPrice;
  });
  const share = (test: (multiple: number) => boolean) =>
    multiples.filter(test).length / multiples.length;

  it('fait perdre de l’argent à la majorité des joueurs en 5 ans', () => {
    expect(share((multiple) => multiple < 1)).toBeGreaterThan(0.55);
    expect(share((multiple) => multiple < 0.25)).toBeGreaterThan(0.2);
  });

  it('enrichit fortement une petite minorité', () => {
    expect(share((multiple) => multiple >= 5)).toBeGreaterThan(0.03);
    expect(share((multiple) => multiple >= 5)).toBeLessThan(0.15);
  });
});
