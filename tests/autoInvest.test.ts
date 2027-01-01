import { describe, expect, it } from 'vitest';
import {
  getAutoInvestQuote,
  getAutoInvestTargets,
  isAutoInvestBlocked,
  setAutoInvest,
  suggestAutoInvestTarget,
} from '../src/core/autoInvest';
import { advanceMonth, advanceToNextNews, createInitialState } from '../src/core/engine';
import { GAME_DATA, requireAsset, requireOnlyAsset } from '../src/core/gameData';
import { depositToSavings } from '../src/core/savings';
import { buyInPea, buySecurity, closePea, openPea, sellInPea } from '../src/core/securities';
import { getLivingCost, getMonthlyExpenses, getNetWorth } from '../src/core/wealth';
import type { AutoInvestPlan, GameState } from '../src/types';
import { expectCleanNumbers, PLAYER, quietData, refusal, unwrap } from './fixtures';

const SAVINGS = 'regulated-savings';
const ETF = 'world-etf';
const STOCK = 'single-stock';
const CRYPTO = 'crypto';

const plan = (assetId: string, overrides: Partial<AutoInvestPlan> = {}): AutoInvestPlan => ({
  assetId,
  isInPea: false,
  reserveMonths: 1,
  ...overrides,
});

const start = (overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialState(123, PLAYER, quietData),
  unlockedLevel: 4,
  ...overrides,
});

const next = (state: GameState): GameState => unwrap(advanceMonth(state, quietData)).state;
const withPea = (state: GameState): GameState => unwrap(openPea(state, quietData)).state;

describe('destinations du placement automatique', () => {
  const list = (state: GameState) =>
    getAutoInvestTargets(state).map(({ assetId, isInPea }) => `${assetId}${isInPea ? ' (PEA)' : ''}`);

  it('suivent le niveau du joueur, sans rien qui s’achète à l’unité', () => {
    expect(list(start({ unlockedLevel: 1 }))).toEqual([SAVINGS]);
    expect(list(start({ unlockedLevel: 3 }))).toEqual([SAVINGS, ETF, STOCK]);
    expect(list(start())).toEqual([SAVINGS, ETF, STOCK, CRYPTO]);
  });

  it('proposent d’abord le PEA ouvert, pour les titres cotés seulement', () => {
    expect(list(withPea(start()))).toEqual([
      SAVINGS,
      `${ETF} (PEA)`,
      ETF,
      `${STOCK} (PEA)`,
      STOCK,
      CRYPTO,
    ]);
  });
});

describe('destination proposée au départ', () => {
  const suggest = (state: GameState) => suggestAutoInvestTarget(state, quietData);

  it('est le livret tant que l’épargne de précaution n’est pas prête', () => {
    expect(suggest(start({ unlockedLevel: 1 }))).toEqual({ assetId: SAVINGS, isInPea: false });
    const almost = start({ savings: { [SAVINGS]: 3 * 1_300 - 1 } });
    expect(suggest(almost)).toEqual({ assetId: SAVINGS, isInPea: false });
  });

  it('devient l’ETF ensuite, dans le PEA s’il est ouvert', () => {
    const ready = start({ cash: 5_000, savings: { [SAVINGS]: 4_000 } });
    expect(suggest(ready)).toEqual({ assetId: ETF, isInPea: false });
    expect(suggest(withPea(ready))).toEqual({ assetId: ETF, isInPea: true });
    // Une grosse épargne ne remplace pas le niveau.
    expect(suggest({ ...ready, unlockedLevel: 1 })).toEqual({ assetId: SAVINGS, isInPea: false });
  });

  it('est toujours acceptée', () => {
    for (const state of [start(), start({ unlockedLevel: 1 }), withPea(start())]) {
      expect(setAutoInvest(state, { ...suggest(state), reserveMonths: 1 }).ok).toBe(true);
    }
  });
});

describe('setAutoInvest', () => {
  it('met en place, change et arrête le placement sans toucher à l’argent', () => {
    const state = start({ cash: 9_000 });
    const planned = unwrap(setAutoInvest(state, plan(ETF))).state;
    expect(planned).toEqual({ ...state, autoInvest: plan(ETF) });
    const changed = unwrap(setAutoInvest(planned, plan(SAVINGS, { reserveMonths: 3 }))).state;
    expect(changed).toEqual({ ...state, autoInvest: plan(SAVINGS, { reserveMonths: 3 }) });
    expect(unwrap(setAutoInvest(changed, null)).state).toEqual(state);
  });

  it('refuse une destination fermée ou inconnue', () => {
    const beginner = start({ unlockedLevel: 1 });
    for (const choice of [
      plan(ETF),
      plan('rental-apartment'),
      plan('checking-account'),
      plan('moon'),
    ]) {
      expect(setAutoInvest(beginner, choice), choice.assetId).toEqual(refusal('locked-asset'));
    }
    // Sans PEA, ou hors de ce qu'un PEA accepte.
    expect(setAutoInvest(start(), plan(ETF, { isInPea: true }))).toEqual(refusal('locked-asset'));
    const opened = withPea(start());
    expect(setAutoInvest(opened, plan(ETF, { isInPea: true })).ok).toBe(true);
    expect(setAutoInvest(opened, plan(CRYPTO, { isInPea: true }))).toEqual(refusal('locked-asset'));
    expect(setAutoInvest(opened, plan(SAVINGS, { isInPea: true }))).toEqual(
      refusal('locked-asset'),
    );
  });

  it('refuse une réserve que le jeu ne propose pas, et toute décision après une faillite', () => {
    for (const reserveMonths of [0, -1, 1.5, NaN, Infinity]) {
      expect(setAutoInvest(start(), plan(ETF, { reserveMonths }))).toEqual(
        refusal('unknown-option'),
      );
    }
    const ruined = start({ status: 'bankrupt', autoInvest: plan(ETF) });
    expect(setAutoInvest(ruined, null)).toEqual(refusal('game-over'));
  });
});

describe('ce qui partira à la fin du mois', () => {
  const quote = (state: GameState, choice: AutoInvestPlan) =>
    getAutoInvestQuote(state, choice, quietData);

  it('est ce qui dépasse la réserve, en euros entiers', () => {
    const state = start({ cash: 2_000.75 });
    expect(quote(state, plan(ETF))).toEqual({
      reserve: 1_300,
      room: Infinity,
      amount: 700,
      isBlocked: false,
    });
    expect(quote(state, plan(ETF, { reserveMonths: 0.5 })).amount).toBe(1_350);
    expect(quote(state, plan(ETF, { reserveMonths: 2 })).amount).toBe(0);
  });

  it('n’est jamais négatif, même à découvert ou pile à la réserve', () => {
    for (const cash of [1_300, 1_300.99, 1_299.99, 0, -500]) {
      const { amount } = quote(start({ cash }), plan(ETF));
      expect(Object.is(amount, 0), String(cash)).toBe(true);
    }
  });

  it('compte la mensualité du logement dans la réserve', () => {
    const state = start({ cash: 10_000 });
    const loan = {
      terms: { principal: 120_000, annualRate: 0.03, durationMonths: 240 },
      monthsPaid: 0,
    };
    const owner: GameState = {
      ...state,
      privateLife: {
        ...state.privateLife,
        home: {
          ...state.privateLife.home,
          purchase: { costBasis: 150_000, share: 1, loan, boughtMonth: 0 },
        },
      },
    } as GameState;
    const cost = getLivingCost(owner, quietData);
    expect(cost).toBeGreaterThan(getMonthlyExpenses(owner, quietData) + 600);
    expect(quote(owner, plan(ETF)).reserve).toBe(cost);
  });

  it('s’arrête au plafond du livret, puis au plafond du PEA', () => {
    const { depositCap } = requireAsset(GAME_DATA, SAVINGS, 'savings');
    const saver = (balance: number) => start({ cash: 50_000, savings: { [SAVINGS]: balance } });
    expect(quote(saver(depositCap - 250.5), plan(SAVINGS))).toMatchObject({
      room: 250.5,
      amount: 250,
      isBlocked: false,
    });
    // Les intérêts peuvent avoir dépassé le plafond.
    for (const balance of [depositCap - 0.4, depositCap, depositCap + 300]) {
      expect(quote(saver(balance), plan(SAVINGS))).toMatchObject({ amount: 0, isBlocked: true });
    }

    const inPea = plan(ETF, { isInPea: true });
    const peaCap = requireOnlyAsset(GAME_DATA, 'pea').depositCap;
    const opened = withPea(start({ cash: 50_000 }));
    const filled = { ...opened, pea: { ...opened.pea!, deposits: peaCap - 1_000 } };
    expect(quote(filled, inPea)).toMatchObject({ amount: 1_000, isBlocked: false });
    const full = { ...opened, pea: { ...opened.pea!, deposits: peaCap } };
    expect(quote(full, inPea)).toMatchObject({ amount: 0, isBlocked: true });
    // Le même titre hors du PEA n'a pas de plafond.
    expect(quote(full, plan(ETF)).isBlocked).toBe(false);
  });
});

describe('placement automatique, mois après mois', () => {
  it('fait exactement ce que ferait un joueur appliqué', () => {
    let automatic = start({ autoInvest: plan(ETF) });
    let byHand = start();
    for (let i = 0; i < 120; i++) {
      const { amount } = getAutoInvestQuote(byHand, plan(ETF), quietData);
      if (amount > 0) {
        byHand = unwrap(buySecurity(byHand, ETF, amount, quietData)).state;
      }
      byHand = next(byHand);
      automatic = next(automatic);
      expect(automatic.lastReport!.autoInvested).toEqual(
        amount > 0 ? { assetId: ETF, isInPea: false, amount } : null,
      );
    }
    const { autoInvest, lastReport, ...rest } = automatic;
    const { autoInvest: _none, lastReport: manualReport, ...expected } = byHand;
    expect(rest).toEqual(expected);
    expect({ ...lastReport, autoInvested: null }).toEqual(manualReport);
    expect(automatic.holdings[ETF].costBasis).toBeGreaterThan(30_000);
    expectCleanNumbers(automatic);
  });

  it('achète au prix que le joueur a sous les yeux, avant que le marché bouge', () => {
    const state = start({ cash: 2_300, autoInvest: plan(ETF) });
    const after = next(state);
    expect(after.holdings[ETF].units).toBeCloseTo((1_000 * 0.998) / state.market.prices[ETF], 10);
    // Le mois terminé garde la trace de l'achat : il ne reste que les frais à déduire.
    expect(after.history[0].netWorth).toBeCloseTo(getNetWorth(state) - 2, 8);
    expect(after.cash).toBeCloseTo(1_300 + after.lastReport!.netCashFlow, 8);
  });

  it('attend que la carte du mois ait reçu sa réponse', () => {
    const waiting = start({ cash: 9_000, autoInvest: plan(ETF), pendingEventId: 'car-breakdown' });
    expect(advanceMonth(waiting, quietData)).toEqual(refusal('event-pending'));
    expect(waiting.holdings).toEqual({});
  });

  it('ne place rien tant que le compte est sous la réserve', () => {
    const poor = next(start({ cash: 200, autoInvest: plan(ETF) }));
    expect(poor).toMatchObject({ holdings: {}, lastReport: { autoInvested: null } });
    const broke = next(start({ cash: -300, autoInvest: plan(SAVINGS) }));
    expect(broke.savings).toEqual({});
  });

  it('remplit le livret jusqu’à son plafond exact, puis laisse l’argent sur le compte', () => {
    const { depositCap } = requireAsset(GAME_DATA, SAVINGS, 'savings');
    const almost = start({ cash: 5_000, autoInvest: plan(SAVINGS) });
    const filled = unwrap(depositToSavings(almost, SAVINGS, 3_000, quietData)).state;
    const state = { ...filled, cash: 50_000, savings: { [SAVINGS]: depositCap - 300 } };
    const after = next(state);
    expect(after.lastReport!.autoInvested).toMatchObject({ amount: 300 });
    expect(after.savings[SAVINGS]).toBeGreaterThan(depositCap);
    expect(after.cash).toBeCloseTo(49_700 + after.lastReport!.netCashFlow, 8);
    expect(isAutoInvestBlocked(after, quietData)).toBe(true);
    expect(next(after).lastReport!.autoInvested).toBeNull();
  });
});

describe('placement automatique dans le PEA', () => {
  const inPea = plan(ETF, { isInPea: true });

  it('verse l’argent du compte, et réinvestit celui qui attendait dans le plan', () => {
    const opened = withPea(start({ cash: 30_000, autoInvest: inPea }));
    const bought = unwrap(buyInPea(opened, STOCK, 10_000, quietData)).state;
    const sold = unwrap(
      sellInPea(bought, STOCK, bought.pea!.holdings[STOCK].units, quietData),
    ).state;
    const waiting = sold.pea!.cash;
    expect(waiting).toBeGreaterThan(9_000);

    const after = next(sold);
    expect(after.lastReport!.autoInvested).toEqual({ assetId: ETF, isInPea: true, amount: 18_700 });
    expect(after.pea).toMatchObject({ cash: 0, deposits: 28_700, costBasis: 28_700 });
    expect(after.pea!.holdings[ETF].costBasis).toBeCloseTo(18_700 + waiting, 6);
    expect(after.holdings).toEqual({});
  });

  it('atteint le plafond pile, même avec des centimes dans le plan', () => {
    const { depositCap } = requireOnlyAsset(GAME_DATA, 'pea');
    const opened = withPea(start({ cash: 30_000, autoInvest: inPea }));
    for (const cash of [0, 0.1, 428.13, 1e-9]) {
      const pea = { ...opened.pea!, deposits: depositCap - 428, costBasis: depositCap - 428, cash };
      const after = next({ ...opened, pea });
      expect(after.pea!.deposits, String(cash)).toBe(depositCap);
      expect(after.pea!.cash).toBe(0);
      expect(isAutoInvestBlocked(after, quietData)).toBe(true);
    }
  });

  it('laisse l’argent sur le compte si le plan a été fermé', () => {
    const opened = withPea(start({ cash: 30_000, autoInvest: inPea }));
    const closed = unwrap(closePea(next(opened), quietData)).state;
    expect(isAutoInvestBlocked(closed, quietData)).toBe(true);
    const after = next(closed);
    expect(after).toMatchObject({ holdings: {}, pea: null, lastReport: { autoInvested: null } });
  });
});

describe('placement automatique et avance rapide', () => {
  const skip = (state: GameState) => unwrap(advanceToNextNews(state, 12, quietData)).state;

  it('place chaque mois sans que ses achats arrêtent l’avance', () => {
    const after = skip(start({ cash: 3_000, autoInvest: plan(ETF) }));
    expect(after.month).toBe(12);
    // Le premier achat entre au journal, à la date où il a été décidé.
    expect(after.journal.slice(1)).toEqual([
      { month: 0, kind: 'purchase', assetId: ETF, amount: 1_700, borrowed: 0 },
    ]);
    expect(after.holdings[ETF].costBasis).toBeGreaterThan(5_000);
  });

  it('s’arrête une fois quand le placement est plein, pour que le joueur choisisse la suite', () => {
    const { depositCap } = requireAsset(GAME_DATA, SAVINGS, 'savings');
    const almost = start({
      cash: 1_400,
      savings: { [SAVINGS]: depositCap - 1_000 },
      autoInvest: plan(SAVINGS),
    });
    const stopped = skip(almost);
    expect(stopped.month).toBeGreaterThan(1);
    expect(stopped.month).toBeLessThan(6);
    expect(isAutoInvestBlocked(stopped, quietData)).toBe(true);
    expect(skip(stopped).month).toBe(stopped.month + 12);
  });
});
