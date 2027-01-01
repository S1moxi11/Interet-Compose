import { describe, expect, it } from 'vitest';
import {
  advanceMonth,
  buyProperty,
  createInitialState,
  startBusiness,
} from '../src/core/engine';
import { GAME_DATA } from '../src/core/gameData';
import { foundHotelGroup } from '../src/core/hotelActions';
import { buyItem, changeCar } from '../src/core/lifeActions';
import { findMilestone, findTippingPoint } from '../src/core/milestones';
import { depositToSavings, withdrawFromSavings } from '../src/core/savings';
import { buyInPea, buySecurity, openPea, sellSecurity } from '../src/core/securities';
import { getHistory, getNetWorth, getSavedMoney } from '../src/core/wealth';
import type { ActionResult, GameData, GameState, MonthlySnapshot } from '../src/types';
import { PLAYER, quietData, quietDataWith, unwrap } from './fixtures';

const SAVINGS = 'regulated-savings';
const ETF = 'world-etf';

/** Les données calmes des tests, avec les sommes rondes du jeu. */
const celebrating = (data: GameData = quietData): GameData => ({
  ...data,
  wealth: GAME_DATA.wealth,
});

const start = (overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialState(123, PLAYER, quietData),
  ...overrides,
});

/** Mois passés d'une partie, résumés à leur patrimoine et à l'épargne du joueur. */
const remembered = (points: [month: number, netWorth: number, saved?: number][]) =>
  points.map(
    ([month, netWorth, saved]): MonthlySnapshot => ({
      month,
      netWorth,
      ...(saved === undefined ? {} : { saved }),
      prices: {},
    }),
  );

/** Une partie au mois `month`, dont le joueur possède `cash` et en a mis de côté `saved`. */
const reach = (month: number, cash: number, history: MonthlySnapshot[], saved = cash) => {
  const before = start({ month: month - 1, history: history.slice(0, -1) });
  const after = start({ month, cash, history });
  after.ledger = { ...after.ledger, invested: saved - cash };
  return { before, after };
};

describe('sommes rondes', () => {
  const data = celebrating();

  it('vont de la plus petite à la plus grande, avec des étapes entre deux niveaux', () => {
    const { milestones } = GAME_DATA.wealth;
    expect(milestones).toEqual([...milestones].sort((a, b) => a - b));
    expect(new Set(milestones).size).toBe(milestones.length);
    // Entre les niveaux 3 (20 000 €) et 4 (100 000 €), le joueur attend des années.
    expect(milestones.filter((amount) => amount > 20_000 && amount < 100_000).length).toBe(2);
  });

  it('se fêtent la première fois, avec le temps et les gains qu’elles ont demandés', () => {
    const history = remembered([
      [0, 1_500, 1_500],
      [20, 9_900, 9_700],
    ]);
    const { before, after } = reach(21, 10_200, history, 9_900);
    expect(findMilestone(before, after, data)).toEqual({
      kind: 'milestone',
      amount: 10_000,
      previous: 0,
      months: 21,
      gained: expect.closeTo(300, 8),
      firstMonths: null,
    });
    const poorer = { ...after, cash: 9_999 };
    expect(findMilestone(before, { ...poorer, ledger: before.ledger }, data)).toBeNull();
  });

  it('comparent deux étapes de même taille', () => {
    const history = remembered([
      [0, 1_500, 1_500],
      [130, 100_500, 80_000],
      [180, 199_000, 95_000],
    ]);
    const { before, after } = reach(181, 200_500, history, 96_000);
    expect(findMilestone(before, after, data)).toMatchObject({
      amount: 200_000,
      previous: 100_000,
      months: 51,
      // 100 000 € de plus, dont 16 000 € mis de côté.
      gained: 84_000,
      firstMonths: 130,
    });
  });

  it('ne retiennent que la plus haute quand plusieurs arrivent d’un coup', () => {
    const history = remembered([
      [0, 1_500, 1_500],
      [12, 30_000, 30_000],
    ]);
    const { before, after } = reach(13, 320_000, history);
    expect(findMilestone(before, after, data)).toMatchObject({
      amount: 300_000,
      months: null,
      gained: null,
      firstMonths: null,
    });
  });

  it('ne fêtent pas le capital de départ', () => {
    const rich = quietDataWith({ cash: 12_000 });
    let state = createInitialState(5, PLAYER, rich);
    state = unwrap(advanceMonth(state, celebrating(rich))).state;
    expect(getNetWorth(state)).toBeGreaterThan(12_000);
    expect(state.journal.map(({ kind }) => kind)).toEqual(['start']);
  });

  it('ne reviennent jamais, même après une chute', () => {
    const play = (state: GameState) => unwrap(advanceMonth(state, data)).state;
    const count = ({ journal }: GameState) =>
      journal.filter(({ kind }) => kind === 'milestone').length;
    const reached = play(start({ cash: 9_900 }));
    expect(reached.journal.at(-1)).toMatchObject({ month: 1, amount: 10_000, months: 1 });
    const fallen = play({ ...reached, cash: 500 });
    const back = play({ ...fallen, cash: 12_000 });
    expect([count(reached), count(fallen), count(back), count(play(back))]).toEqual([1, 1, 1, 1]);
  });

  it('se voient même si c’est la réponse à une carte qui a fait franchir la somme', () => {
    const play = (state: GameState) => unwrap(advanceMonth(state, data)).state;
    // Un héritage reçu en cours de mois : le mois suivant le remarque.
    const heir = { ...play(play(start({ cash: 5_000 }))), cash: 11_000 };
    expect(play(heir).journal.at(-1)).toMatchObject({ kind: 'milestone', amount: 10_000, month: 3 });
  });

  it('n’inventent pas de durée dans une partie dont le début est perdu', () => {
    // Une partie convertie au mois 30, déjà riche : rien ne dit quand elle avait eu ses 100 000 €.
    const history = remembered([
      [30, 190_000],
      [31, 196_000],
      [32, 199_000],
    ]);
    const { before, after } = reach(33, 200_400, history);
    expect(findMilestone(before, after, data)).toMatchObject({
      amount: 200_000,
      months: null,
      gained: null,
      firstMonths: null,
    });
  });

  it('se succèdent dans une vraie vie, chacune une seule fois', () => {
    let state = start({ cash: 40_000, baseSalary: 6_000, unlockedLevel: 2 });
    while (state.month < 480) {
      const spare = state.cash - 2_000;
      if (spare > 0) {
        state = unwrap(buySecurity(state, ETF, spare, data)).state;
      }
      state = unwrap(advanceMonth(state, data)).state;
    }
    const entries = state.journal.filter((entry) => entry.kind === 'milestone');
    const amounts = entries.map(({ amount }) => amount);
    expect(amounts.length).toBeGreaterThan(8);
    expect(amounts).toEqual([...new Set(amounts)].sort((a, b) => a - b));
    // Une même somme vient de moins en moins de l'épargne : c'est tout l'intérêt composé.
    const shares = entries
      .filter(({ amount, previous }) => amount - previous === 100_000)
      .map(({ gained }) => gained! / 100_000);
    expect(shares.at(-1)).toBeGreaterThan(shares[0]);
    expect(state.journal.filter(({ kind }) => kind === 'tipping-point')).toHaveLength(1);
  });
});

describe('le jour où les gains dépassent l’épargne', () => {
  const data = celebrating();
  const owning = (netWorth: number, saved: number) => {
    const state = start({ cash: netWorth });
    return { ...state, ledger: { ...state.ledger, invested: saved - netWorth } };
  };

  it('se raconte une fois, avec les deux sommes', () => {
    const event = findTippingPoint(start(), owning(90_000, 44_000), data);
    expect(event).toEqual({ kind: 'tipping-point', saved: 44_000, gained: 46_000 });
    const told = start({ journal: [{ month: 9, kind: 'tipping-point', saved: 1, gained: 2 }] });
    expect(findTippingPoint(told, owning(90_000, 44_000), data)).toBeNull();
  });

  it('attend un vrai patrimoine, et une épargne positive', () => {
    expect(findTippingPoint(start(), owning(90_000, 46_000), data)).toBeNull();
    expect(findTippingPoint(start(), owning(3_000, 1_000), data)).toBeNull();
    // Qui a dépensé plus que son travail ne lui a rapporté n'a rien « mis de côté ».
    expect(findTippingPoint(start(), owning(90_000, -5_000), data)).toBeNull();
  });
});

describe('épargne du joueur', () => {
  const wealthy = () => start({ cash: 800_000, unlockedLevel: 5 });
  const getGains = (state: GameState) => getNetWorth(state) - getSavedMoney(state);
  /** Ce qu'une décision change à l'épargne du joueur et à ses gains. */
  const act = (state: GameState, result: ActionResult) => {
    const after = unwrap(result).state;
    return {
      saved: getSavedMoney(after) - getSavedMoney(state),
      gains: getGains(after) - getGains(state),
      after,
    };
  };

  it('ne change pas quand l’argent passe d’un placement à un autre', () => {
    const state = wealthy();
    const price = state.market.prices['rental-apartment'];
    const moves: [string, ActionResult][] = [
      ['livret', depositToSavings(state, SAVINGS, 5_000)],
      ['titre', buySecurity(state, ETF, 40_000)],
      [
        'logement',
        buyProperty(state, 'rental-apartment', { downPayment: price / 2, durationMonths: 240 }),
      ],
      ['entreprise', startBusiness(state, 'own-company', 'side')],
      ['hôtels', foundHotelGroup(state, 'Maison Camille', 300_000)],
    ];
    for (const [name, result] of moves) {
      const { saved, gains } = act(state, result);
      expect(saved, name).toBeCloseTo(0, 6);
      // Les frais d'achat sont une perte du placement, pas une épargne en moins.
      expect(gains, name).toBeLessThanOrEqual(1e-6);
    }
    const opened = unwrap(openPea(state)).state;
    expect(act(opened, buyInPea(opened, ETF, 10_000))).toMatchObject({
      saved: expect.closeTo(0, 6),
      gains: expect.closeTo(-20, 6),
    });
  });

  it('ne change pas non plus à la vente : le gain reste un gain', () => {
    const bought = unwrap(buySecurity(wealthy(), ETF, 40_000)).state;
    const prices = { ...bought.market.prices, [ETF]: bought.market.prices[ETF] * 2 };
    const doubled = { ...bought, market: { ...bought.market, prices } };
    expect(getSavedMoney(doubled)).toBeCloseTo(800_000, 6);
    expect(getGains(doubled)).toBeCloseTo(40_000 * 0.998 * 2 - 40_000, 6);
    const { saved, after } = act(doubled, sellSecurity(doubled, ETF, doubled.holdings[ETF].units));
    expect(saved).toBeCloseTo(0, 6);
    expect(getNetWorth(after)).toBe(after.cash);
    // L'impôt et les frais viennent du gain.
    expect(getGains(after)).toBeCloseTo(after.cash - 800_000, 6);

    const saver = unwrap(depositToSavings(wealthy(), SAVINGS, 9_000)).state;
    expect(act(saver, withdrawFromSavings(saver, SAVINGS, 4_000)).saved).toBeCloseTo(0, 6);
  });

  it('baisse du prix exact d’une dépense de vie', () => {
    const state = wealthy();
    for (const result of [
      buyItem(state, GAME_DATA.wardrobe.items.find(({ slot }) => slot === 'watch')!.id),
      changeCar(state, GAME_DATA.privateLife.cars[0].id, 'buy'),
    ]) {
      const { saved, gains, after } = act(state, result);
      expect(saved).toBeCloseTo(after.cash - state.cash, 6);
      expect(saved).toBeLessThan(0);
      expect(gains).toBeCloseTo(0, 6);
    }
  });

  it('augmente chaque mois de ce que laisse le travail, intérêts et agios à part', () => {
    const saver = unwrap(depositToSavings(start({ cash: 10_000 }), SAVINGS, 8_000)).state;
    const after = unwrap(advanceMonth(saver, quietData)).state;
    const { salary, tax, livingExpenses, savingsInterest } = after.lastReport!;
    expect(getSavedMoney(after) - getSavedMoney(saver)).toBeCloseTo(
      salary - tax - livingExpenses,
      8,
    );
    expect(getGains(after)).toBeCloseTo(savingsInterest, 8);

    const indebted = start({ cash: -400 });
    const later = unwrap(advanceMonth(indebted, quietData)).state;
    expect(getGains(later)).toBeCloseTo(-later.lastReport!.overdraftFees, 8);
    expect(getGains(later)).toBeLessThan(0);
  });

  it('se lit dans chaque mois de l’historique', () => {
    let state = start({ unlockedLevel: 2 });
    for (let i = 0; i < 24; i++) {
      state = unwrap(buySecurity(state, ETF, 300)).state;
      state = unwrap(advanceMonth(state, quietData)).state;
    }
    const history = getHistory(state, quietData);
    expect(history).toHaveLength(25);
    expect(history[0].saved).toBe(1_500);
    for (let i = 1; i < history.length; i++) {
      expect(history[i].saved! - history[i - 1].saved!).toBeGreaterThan(300);
    }
    expect(history.at(-1)!.saved).toBe(getSavedMoney(state));
  });
});
