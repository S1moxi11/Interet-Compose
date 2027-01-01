import { describe, expect, it } from 'vitest';
import { advanceMonth, createInitialState, startBusiness } from '../src/core/engine';
import { GAME_DATA } from '../src/core/gameData';
import { advancePassive, createLedger, getPassiveNetWorth } from '../src/core/ledger';
import {
  buildRetirementReport,
  getOwnSavings,
  getSustainableIncome,
} from '../src/core/retirement';
import { depositToSavings, withdrawFromSavings } from '../src/core/savings';
import { buyInPea, buySecurity, openPea, sellSecurity } from '../src/core/securities';
import { getAssetValues, getMonthlyExpenses, getNetWorth } from '../src/core/wealth';
import type { GameState } from '../src/types';
import { expectCleanNumbers, PLAYER, quietData, quietDataWith, unwrap } from './fixtures';

const SAVINGS = 'regulated-savings';
const ETF = 'world-etf';
const CHECKING = 'checking-account';

const start = (overrides: Partial<GameState> = {}, data = quietData): GameState => ({
  ...createInitialState(123, PLAYER, data),
  ...overrides,
});

const play = (state: GameState, months: number, data = quietData): GameState => {
  let current = state;
  for (let i = 0; i < months && current.status === 'playing'; i++) {
    current = unwrap(advanceMonth(current, data)).state;
  }
  return current;
};

const getGain = (state: GameState, assetId: string): number =>
  buildRetirementReport(state, quietData).gains.find((gain) => gain.assetId === assetId)?.amount ??
  0;

describe('comptes de la partie', () => {
  it('commencent à zéro, avec le capital de départ chez le témoin', () => {
    expect(start().ledger).toEqual({
      startMonth: 0,
      flows: {},
      invested: 0,
      workIncome: 0,
      taxes: 0,
      fees: 0,
      loanInterest: 0,
      passive: { savings: 1_500, security: { units: 0, costBasis: 0 } },
    });
  });

  it('comptent ce que l’on possède déjà comme acheté aujourd’hui', () => {
    const ledger = createLedger({ month: 30, priceLevel: 1.25 }, 20_000, { [ETF]: 5_000 });
    expect(ledger).toMatchObject({ startMonth: 30, flows: { [ETF]: -4_000 }, invested: 5_000 });
    expect(ledger.passive.savings).toBe(20_000);
    // Un livret vide compte pour 0, jamais pour -0.
    const { flows } = createLedger({ month: 30, priceLevel: 1.25 }, 0, { [SAVINGS]: 0 });
    expect(flows[SAVINGS]).toBe(0);
  });

  it('retiennent les revenus, l’impôt et les frais en euros du premier mois', () => {
    const inflated = start();
    inflated.market = { ...inflated.market, priceLevel: 2 };
    const { ledger, lastReport } = play({ ...inflated, cash: -100 }, 1);
    expect(ledger.workIncome).toBeCloseTo(900, 8);
    expect(ledger.taxes).toBeCloseTo(lastReport!.tax / 2, 8);
    expect(ledger.fees).toBeCloseTo(lastReport!.overdraftFees / 2, 8);
  });

  it('mesurent ce que l’inflation prend à l’argent qui dort', () => {
    const lazy = play(start({ cash: 50_000 }), 60);
    const gain = getGain(lazy, CHECKING);
    expect(gain).toBeLessThan(-4_000);
    // Sur un livret, la même somme perd beaucoup moins.
    const saver = unwrap(depositToSavings(start({ cash: 50_000 }), SAVINGS, 22_000)).state;
    expect(getGain(play(saver, 60), CHECKING)).toBeGreaterThan(gain * 0.75);
  });

  it('donnent le vrai gain d’un placement, après inflation et impôt', () => {
    const rich = start({ cash: 100_000, unlockedLevel: 4 });
    const bought = unwrap(buySecurity(rich, ETF, 10_000)).state;
    expect(getGain(bought, ETF)).toBeCloseTo(-20, 8);

    const later: GameState = {
      ...bought,
      market: { ...bought.market, priceLevel: 1.5, prices: { ...bought.market.prices, [ETF]: 300 } },
    };
    // 10 000 € d'alors en valent 15 000 aujourd'hui : c'est le vrai prix payé.
    expect(getGain(later, ETF)).toBeCloseTo(10_000 * 0.998 * 3 - 15_000, 6);
    const sold = unwrap(sellSecurity(later, ETF, later.holdings[ETF].units)).state;
    expect(getGain(sold, ETF)).toBeCloseTo(sold.cash - later.cash - 15_000, 6);
    expect(sold.ledger.taxes).toBeGreaterThan(0);
  });

  it('suivent le PEA comme un seul placement', () => {
    const opened = unwrap(openPea(start({ cash: 100_000, unlockedLevel: 4 }))).state;
    const invested = unwrap(buyInPea(opened, ETF, 10_000)).state;
    expect(getGain(invested, 'equity-savings-plan')).toBeCloseTo(-20, 8);
    expect(getGain(invested, ETF)).toBe(0);
  });
});

describe('portefeuille témoin', () => {
  const month = { income: 0, expenses: 1_000, month: 1, price: 100 };
  const empty = { units: 0, costBasis: 0 };

  it('garde trois mois de dépenses sur le livret, et place le reste', () => {
    const next = advancePassive({ savings: 2_000, security: empty }, { ...month, income: 3_000 }, quietData);
    expect(next.savings).toBe(3_000);
    const { annualRate } = GAME_DATA.assets.find((asset) => asset.kind === 'savings')!;
    const interest = 2_000 * ((1 + annualRate) ** (1 / 12) - 1);
    expect(next.security.costBasis).toBeCloseTo(2_000 + interest, 8);
    expect(next.security.units).toBeCloseTo(((2_000 + interest) * 0.998) / 100, 8);
  });

  it('respecte le plafond du livret', () => {
    const next = advancePassive({ savings: 40_000, security: empty }, { ...month, expenses: 50_000 }, quietData);
    expect(next.savings).toBe(22_950);
  });

  it('puise dans le livret, puis vend juste ce qu’il faut', () => {
    const security = { units: 100, costBasis: 5_000 };
    const cushioned = advancePassive({ savings: 2_000, security }, { ...month, income: -500 }, quietData);
    expect(cushioned.security).toEqual(security);
    expect(cushioned.savings).toBeGreaterThan(1_500);

    const short = advancePassive({ savings: 0, security }, { ...month, income: -1_000 }, quietData);
    expect(short.savings).toBeCloseTo(0, 8);
    // Il faut vendre plus de 1 000 € de parts : la plus-value est imposée.
    expect(short.security.units).toBeLessThan(90);
    expect(short.security.units).toBeGreaterThan(87);
    expect(short.security.costBasis / short.security.units).toBeCloseTo(50, 8);
  });

  it('peut finir endetté si les dépenses dépassent tout ce qu’il a', () => {
    const security = { units: 1, costBasis: 100 };
    const next = advancePassive({ savings: 0, security }, { ...month, income: -5_000 }, quietData);
    expect(next.security.units).toBe(0);
    expect(next.savings).toBeLessThan(-4_900);
    expectCleanNumbers(next);
  });

  it('obtient le même résultat qu’un joueur qui suit la même règle', () => {
    // Un salaire confortable : ni l'un ni l'autre n'aura à puiser dans ses placements.
    const wealthy = quietDataWith({ monthlyIncome: 4_000 });
    let state = start({ unlockedLevel: 2 }, wealthy);
    for (let i = 0; i < 360; i++) {
      const reserve = Math.min(22_950, 3 * getMonthlyExpenses(state, wealthy));
      const missing = Math.min(state.cash, reserve - (state.savings[SAVINGS] ?? 0));
      if (missing > 0) {
        state = unwrap(depositToSavings(state, SAVINGS, missing)).state;
      }
      if (state.cash > 0) {
        state = unwrap(buySecurity(state, ETF, state.cash)).state;
      }
      state = play(state, 1, wealthy);
    }
    const { passive } = state.ledger;
    const witness = getPassiveNetWorth(passive, state.market.prices[ETF]);
    expect(Math.abs(getNetWorth(state) / witness - 1)).toBeLessThan(0.01);
  });

  it('garde son emploi quand le joueur le quitte pour une entreprise', () => {
    const employed = start({ cash: 60_000, unlockedLevel: 4 });
    const founder = unwrap(startBusiness(employed, 'own-company', 'full-time')).state;
    const side = unwrap(startBusiness(employed, 'own-company', 'side')).state;
    const [kept, quit, reduced] = [employed, founder, side].map(
      (state) => play(state, 1).ledger.passive.savings,
    );
    expect(reduced).toBeCloseTo(kept, 6);
    // Son salaire serait celui qu'il retrouverait en cherchant un poste aujourd'hui.
    const lost = 1_800 * (1 - GAME_DATA.careers.comeback.salaryShare);
    expect(kept - quit).toBeGreaterThan(0);
    expect(kept - quit).toBeLessThan(lost);
  });
});

describe('bilan de retraite', () => {
  const { minMonths } = GAME_DATA.retirement;
  /** Le joueur commence à 60 ans : il en a 65 au mois 60. */
  const late = quietDataWith({ age: 60 });

  it('arrive le mois des 65 ans, une seule fois, et la partie continue', () => {
    const before = play(start({}, late), 59, late);
    expect(before.retirementReport).toBeNull();
    const retired = play(before, 1, late);
    const report = retired.retirementReport!;
    expect(report).toMatchObject({ month: 60, startMonth: 0, netWorth: getNetWorth(retired) });
    expect(retired.journal.at(-1)).toEqual({
      month: 60,
      kind: 'retirement',
      netWorth: report.netWorth,
      passiveNetWorth: report.passiveNetWorth,
    });
    const later = play(retired, 24, late);
    expect(later.month).toBe(84);
    expect(later.retirementReport).toBe(report);
    expect(later.journal.filter(({ kind }) => kind === 'retirement')).toHaveLength(1);
  });

  it('ne fête pas la retraite d’un joueur en faillite', () => {
    const ruined = play(start({ cash: -50_000, month: 59 }, late), 1, late);
    expect(ruined).toMatchObject({ status: 'bankrupt', retirementReport: null });
  });

  it('attend d’avoir assez de recul dans une ancienne partie, convertie après 65 ans', () => {
    // Le joueur a 77 ans quand ses comptes s'ouvrent.
    const startMonth = 17 * 12;
    const state = start({ month: startMonth }, late);
    const converted = { ...state, ledger: { ...state.ledger, startMonth } };
    const before = play(converted, minMonths - 1, late);
    expect(before.retirementReport).toBeNull();
    expect(play(before, 1, late).retirementReport).toMatchObject({
      month: startMonth + minMonths,
      startMonth,
    });
  });

  it('range les gains du meilleur au pire, et retrouve l’épargne du joueur', () => {
    const rich = start({ cash: 60_000, unlockedLevel: 4 });
    let state = unwrap(depositToSavings(rich, SAVINGS, 10_000)).state;
    state = unwrap(buySecurity(state, ETF, 20_000)).state;
    state = unwrap(buySecurity(state, 'crypto', 5_000)).state;
    state = play(state, 120);
    const report = buildRetirementReport(state, quietData);
    const amounts = report.gains.map(({ amount }) => amount);
    expect(amounts).toEqual([...amounts].sort((a, b) => b - a));
    expect(report.gains.map(({ assetId }) => assetId).sort()).toEqual(
      [CHECKING, 'crypto', SAVINGS, ETF].sort(),
    );
    const total = amounts.reduce((sum, amount) => sum + amount, getOwnSavings(report));
    expect(total).toBeCloseTo(report.netWorth, 6);
    expect(getOwnSavings(report)).toBeGreaterThan(0);
    expectCleanNumbers(report);
  });

  it('oublie les placements sans effet, et compte ceux déjà vendus', () => {
    expect(buildRetirementReport(start(), quietData).gains).toEqual([]);
    const saver = unwrap(depositToSavings(start({ cash: 20_000 }), SAVINGS, 15_000)).state;
    const later = play(saver, 24);
    const emptied = unwrap(withdrawFromSavings(later, SAVINGS, later.savings[SAVINGS])).state;
    expect(getAssetValues(emptied)).toMatchObject({ [SAVINGS]: 0 });
    expect(getGain(emptied, SAVINGS)).toBeCloseTo(getGain(later, SAVINGS), 6);
  });

  it('estime ce que les placements peuvent verser chaque mois, sans compter le logement', () => {
    expect(getSustainableIncome({ netWorth: 600_000, homeEquity: 0 })).toBe(2_000);
    expect(getSustainableIncome({ netWorth: 600_000, homeEquity: 300_000 })).toBe(1_000);
    expect(getSustainableIncome({ netWorth: -5_000, homeEquity: 0 })).toBe(0);
  });
});
