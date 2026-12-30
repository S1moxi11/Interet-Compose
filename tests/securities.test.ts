import { describe, expect, it } from 'vitest';
import { advanceMonth, advanceToNextNews, createInitialState } from '../src/core/engine';
import {
  buyInPea,
  buySecurity,
  closePea,
  openPea,
  sellInPea,
  sellSecurity,
  withdrawFromPea,
} from '../src/core/securities';
import {
  getDeductibleLosses,
  getLiquidationValue,
  getMonthsToPeaMaturity,
  getNetWorth,
  getPeaValue,
} from '../src/core/wealth';
import type { GameState } from '../src/types';
import { expectCleanNumbers, PLAYER, quietData, refusal, unwrap } from './fixtures';

const ETF = 'world-etf';
const STOCK = 'single-stock';
const CRYPTO = 'crypto';
/** Frais de courtage de l'ETF. */
const FEE = 0.002;

const investor = (overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialState(123, PLAYER, quietData),
  cash: 300_000,
  unlockedLevel: 4,
  journal: [],
  ...overrides,
});

const withPrices = (state: GameState, prices: Record<string, number>): GameState => ({
  ...state,
  market: { ...state.market, prices: { ...state.market.prices, ...prices } },
});

const sellAll = (state: GameState, assetId: string): GameState =>
  unwrap(sellSecurity(state, assetId, state.holdings[assetId].units)).state;

/** Achète un titre, puis le revend au prix donné. */
const trade = (state: GameState, assetId: string, amount: number, price: number): GameState => {
  const bought = unwrap(buySecurity(state, assetId, amount)).state;
  const start = state.market.prices[assetId];
  return withPrices(sellAll(withPrices(bought, { [assetId]: price }), assetId), {
    [assetId]: start,
  });
};

describe('report des moins-values', () => {
  const lost = trade(investor(), ETF, 10_000, 50);
  const loss = 10_000 - 10_000 * (1 - FEE) ** 2 * 0.5;
  /** Plus-value d'un doublement du cours, après frais. */
  const gain = 10_000 * (1 - FEE) ** 2 * 2 - 10_000;

  it('garde une perte en bourse pour plus tard', () => {
    expect(getDeductibleLosses(lost)).toBeCloseTo(loss, 8);
    expect(getDeductibleLosses({ ...lost, month: 120 })).toBeCloseTo(loss, 8);
    expect(getDeductibleLosses({ ...lost, month: 121 })).toBe(0);
    expect(lost.capitalLosses).toHaveLength(1);
    expect(lost.capitalLosses[0].month).toBe(0);
    expect(lost.capitalLosses[0].amount).toBeCloseTo(loss, 8);
    expect(lost.cash).toBeCloseTo(300_000 - loss, 8);
  });

  it('la déduit du gain suivant, et ne laisse que le reste à déduire', () => {
    const next = trade(lost, STOCK, 2_000, 100);
    const smallGain = 2_000 * (1 - 0.005) ** 2 * 2 - 2_000;
    expect(next.cash - lost.cash).toBeCloseTo(smallGain, 8);
    expect(next.capitalLosses[0].amount).toBeCloseTo(loss - smallGain, 8);

    const last = trade(next, ETF, 10_000, 200);
    const taxed = gain - (loss - smallGain);
    expect(last.capitalLosses).toEqual([]);
    expect(last.cash - next.cash).toBeCloseTo(gain - taxed * 0.314, 6);
  });

  it('expire après dix ans', () => {
    const inTime = trade({ ...lost, month: 120 }, ETF, 10_000, 200);
    const tooLate = trade({ ...lost, month: 121 }, ETF, 10_000, 200);
    expect(inTime.cash - lost.cash).toBeCloseTo(gain - (gain - loss) * 0.314, 6);
    expect(tooLate.cash - lost.cash).toBeCloseTo(gain * (1 - 0.314), 6);
    expect(tooLate.capitalLosses).toEqual([]);
  });

  it('ne mélange pas la bourse et la crypto', () => {
    const cryptoLoss = trade(investor(), CRYPTO, 10_000, 500);
    expect(cryptoLoss.capitalLosses).toEqual([]);
    // Un gain en crypto n'entame pas la perte en bourse.
    const cryptoGain = trade(lost, CRYPTO, 1_000, 2_000);
    expect(cryptoGain.capitalLosses).toEqual(lost.capitalLosses);
    const taxed = 1_000 * 0.99 ** 2 * 2 - 1_000;
    expect(cryptoGain.cash - lost.cash).toBeCloseTo(taxed * (1 - 0.314), 8);
  });
});

describe('ouverture du PEA', () => {
  it('attend le niveau 4, et se fait une seule fois', () => {
    expect(openPea(investor({ unlockedLevel: 3 }))).toEqual(refusal('locked-asset'));
    expect(openPea(investor({ status: 'bankrupt' }))).toEqual(refusal('game-over'));
    const opened = unwrap(openPea(investor({ month: 70 }))).state;
    expect(opened.pea).toEqual({ openedMonth: 70, deposits: 0, costBasis: 0, cash: 0, holdings: {} });
    expect(opened.cash).toBe(300_000);
    expect(opened.journal).toEqual([{ month: 70, kind: 'pea-opened' }]);
    expect(openPea(opened)).toEqual(refusal('pea-exists'));
  });

  it('compte les cinq ans à partir de l’ouverture, même sans versement', () => {
    const { pea } = unwrap(openPea(investor({ month: 70 }))).state;
    expect(getMonthsToPeaMaturity(pea!, 70)).toBe(60);
    expect(getMonthsToPeaMaturity(pea!, 129)).toBe(1);
    expect(getMonthsToPeaMaturity(pea!, 130)).toBe(0);
    expect(getMonthsToPeaMaturity(pea!, 500)).toBe(0);
  });

  it('refuse toute opération sans plan', () => {
    const state = investor();
    expect(buyInPea(state, ETF, 100)).toEqual(refusal('no-pea'));
    expect(sellInPea(state, ETF, 1)).toEqual(refusal('no-pea'));
    expect(withdrawFromPea(state, 100)).toEqual(refusal('no-pea'));
    expect(closePea(state)).toEqual(refusal('no-pea'));
  });
});

describe('titres dans le PEA', () => {
  const holder = (overrides: Partial<GameState> = {}) =>
    unwrap(openPea(investor(overrides))).state;
  const invested = (amount = 50_000, overrides: Partial<GameState> = {}) =>
    unwrap(buyInPea(holder(overrides), ETF, amount)).state;

  it('achète depuis le compte courant, frais compris', () => {
    const state = invested();
    expect(state.cash).toBe(250_000);
    expect(state.holdings).toEqual({});
    expect(state.pea).toMatchObject({ deposits: 50_000, costBasis: 50_000, cash: 0 });
    expect(state.pea!.holdings[ETF]).toEqual({ units: 500 * (1 - FEE), costBasis: 50_000 });
    expect(getNetWorth(state)).toBeCloseTo(300_000 - 100, 8);
  });

  it('n’accepte que des titres cotés, débloqués et payables', () => {
    const state = holder();
    expect(buyInPea(state, CRYPTO, 100)).toEqual(refusal('not-listed'));
    expect(buyInPea(state, 'rental-apartment', 100)).toEqual(refusal('unknown-asset'));
    expect(buyInPea(state, ETF, 300_001)).toEqual(refusal('insufficient-funds'));
    for (const amount of [0, -5, NaN, Infinity]) {
      expect(buyInPea(state, ETF, amount)).toEqual(refusal('invalid-amount'));
    }
    expect(buyInPea({ ...state, unlockedLevel: 1 }, ETF, 100)).toEqual(refusal('locked-asset'));
    expect(buyInPea({ ...state, status: 'bankrupt' }, ETF, 100)).toEqual(refusal('game-over'));
  });

  it('limite les versements cumulés, jamais la valeur du plan', () => {
    const full = invested(150_000);
    expect(buyInPea(full, ETF, 0.01)).toEqual(refusal('deposit-cap-exceeded'));
    expect(buyInPea(invested(149_000), STOCK, 1_000.01)).toEqual(refusal('deposit-cap-exceeded'));
    // Le plan peut valoir bien plus, et l'argent d'une vente se réinvestit sans nouveau versement.
    const doubled = withPrices(full, { [ETF]: 200 });
    const sold = unwrap(sellInPea(doubled, ETF, 700)).state;
    expect(sold.pea!.cash).toBeCloseTo(700 * 200 * (1 - FEE), 8);
    const reinvested = unwrap(buyInPea(sold, STOCK, 100_000)).state;
    expect(reinvested.pea!.deposits).toBe(150_000);
    expect(reinvested.cash).toBe(full.cash);
  });

  it('utilise d’abord l’argent qui attend dans le plan', () => {
    const sold = unwrap(sellInPea(invested(10_000), ETF, 50)).state;
    const waiting = sold.pea!.cash;
    const next = unwrap(buyInPea(sold, STOCK, waiting + 1_000)).state;
    expect(next.pea!.cash).toBeCloseTo(0, 8);
    expect(next.pea!.deposits).toBeCloseTo(11_000, 8);
    expect(sold.cash - next.cash).toBeCloseTo(1_000, 8);
  });

  it('vend sans impôt, et garde l’argent dans le plan', () => {
    const risen = withPrices(invested(), { [ETF]: 300 });
    const { units } = risen.pea!.holdings[ETF];
    const sold = unwrap(sellInPea(risen, ETF, units)).state;
    expect(sold.cash).toBe(risen.cash);
    expect(sold.pea!.holdings).toEqual({});
    expect(sold.pea!.cash).toBeCloseTo(units * 300 * (1 - FEE), 8);
    expect(sold.pea!.costBasis).toBe(50_000);
    expect(sellInPea(sold, ETF, 1)).toEqual(refusal('insufficient-holdings'));
    expect(sellInPea(risen, ETF, units + 1)).toEqual(refusal('insufficient-holdings'));
  });

  it('ne note au journal que le premier achat d’un titre et les gros', () => {
    const kinds = ({ journal }: GameState) => journal.map(({ kind }) => kind);
    const small = unwrap(buyInPea(invested(1_000), ETF, 1_000)).state;
    expect(kinds(small)).toEqual(['pea-opened', 'purchase']);
    expect(kinds(unwrap(buyInPea(small, ETF, 100_000)).state)).toHaveLength(3);
    // Le même titre, déjà acheté sur le compte-titres, n'est plus une nouveauté.
    const known = unwrap(buySecurity(holder(), ETF, 1_000)).state;
    expect(kinds(unwrap(buyInPea(known, ETF, 1_000)).state)).toEqual(['pea-opened', 'purchase']);
  });

  describe('retrait', () => {
    /** Plan de `months` mois dont l'ETF a triplé. */
    const grown = (months: number, amount = 50_000) =>
      withPrices({ ...invested(amount), month: months }, { [ETF]: 300 });

    it('est refusé avant cinq ans', () => {
      expect(withdrawFromPea(grown(59), 1_000)).toEqual(refusal('pea-too-young'));
      expect(withdrawFromPea(grown(60), 1_000).ok).toBe(true);
    });

    it('n’impose que la part de gain, à 18,6 %', () => {
      const state = grown(60);
      const value = getPeaValue(state.pea!, state.market.prices);
      const after = unwrap(withdrawFromPea(state, value / 4)).state;
      const received = (value / 4) * (1 - FEE);
      const gain = received - 12_500;
      expect(after.cash - state.cash).toBeCloseTo(received - gain * 0.186, 6);
      expect(after.pea).toMatchObject({ openedMonth: 0, deposits: 50_000 });
      expect(after.pea!.costBasis).toBeCloseTo(37_500, 6);
      expect(getPeaValue(after.pea!, after.market.prices)).toBeCloseTo(value * 0.75, 6);
    });

    it('prend d’abord l’argent disponible, sans frais', () => {
      const state = grown(60);
      const sold = unwrap(sellInPea(state, ETF, 100)).state;
      const after = unwrap(withdrawFromPea(sold, 20_000)).state;
      expect(after.pea!.holdings).toEqual(sold.pea!.holdings);
      expect(after.pea!.cash).toBeCloseTo(sold.pea!.cash - 20_000, 8);
      expect(after.ledger.fees).toBe(sold.ledger.fees);
    });

    it('refuse un montant invalide ou plus grand que le plan', () => {
      const state = grown(60);
      const value = getPeaValue(state.pea!, state.market.prices);
      expect(withdrawFromPea(state, value + 0.01)).toEqual(refusal('insufficient-holdings'));
      expect(withdrawFromPea(state, 0)).toEqual(refusal('invalid-amount'));
      expect(withdrawFromPea(state, NaN)).toEqual(refusal('invalid-amount'));
      const emptied = unwrap(withdrawFromPea(state, value)).state;
      expect(emptied.pea).toMatchObject({ holdings: {}, cash: 0 });
      expect(emptied.pea!.costBasis).toBeCloseTo(0, 8);
      expectCleanNumbers(emptied);
    });

    it('ne paie aucun impôt à perte, et n’en tire aucun avantage non plus', () => {
      const state = withPrices(grown(60), { [ETF]: 60 });
      const after = unwrap(withdrawFromPea(state, 10_000)).state;
      expect(after.cash - state.cash).toBeCloseTo(10_000 * (1 - FEE), 8);
      expect(after.capitalLosses).toEqual([]);
    });
  });

  describe('fermeture', () => {
    it('impose le gain comme sur un compte-titres avant cinq ans', () => {
      const state = withPrices(invested(), { [ETF]: 150 });
      const after = unwrap(closePea({ ...state, month: 59 })).state;
      const ordinary = trade(investor({ month: 59 }), ETF, 50_000, 150);
      expect(after.pea).toBeNull();
      expect(after.cash).toBeCloseTo(ordinary.cash, 6);
    });

    it('devient avantageuse après cinq ans', () => {
      const state = withPrices(invested(50_000, { cash: 60_000 }), { [ETF]: 150 });
      const after = unwrap(closePea({ ...state, month: 60 })).state;
      const gain = 50_000 * (1 - FEE) ** 2 * 1.5 - 50_000;
      expect(after.cash - 10_000).toBeCloseTo(50_000 + gain * (1 - 0.186), 6);
      expect(after.journal.at(-1)).toMatchObject({ kind: 'sale', assetId: 'equity-savings-plan' });
    });

    it('utilise les pertes reportées avant cinq ans seulement', () => {
      const capitalLosses = [{ month: 0, amount: 5_000 }];
      const state = { ...withPrices(invested(), { [ETF]: 150 }), capitalLosses };
      expect(unwrap(closePea({ ...state, month: 59 })).state.capitalLosses).toEqual([]);
      expect(unwrap(closePea({ ...state, month: 60 })).state.capitalLosses).toEqual(capitalLosses);
      const losing = { ...withPrices(invested(), { [ETF]: 50 }), month: 20 };
      const { capitalLosses: carried } = unwrap(closePea(losing)).state;
      expect(carried[0].amount).toBeCloseTo(50_000 - 50_000 * (1 - FEE) ** 2 * 0.5, 6);
    });

    it('donne une moins-value à déduire quand le plan ferme à perte, même après cinq ans', () => {
      const losing = { ...withPrices(invested(), { [ETF]: 50 }), month: 80 };
      const after = unwrap(closePea(losing)).state;
      expect(after.capitalLosses).toEqual([{ month: 80, amount: expect.any(Number) }]);
      expect(getDeductibleLosses(after)).toBeCloseTo(50_000 - 50_000 * (1 - FEE) ** 2 * 0.5, 6);
      expect(after.ledger.taxes).toBe(losing.ledger.taxes);
      // Vider le plan sans le fermer ne donne rien à déduire.
      const value = getPeaValue(losing.pea!, losing.market.prices);
      expect(unwrap(withdrawFromPea(losing, value)).state.capitalLosses).toEqual([]);
    });

    it('permet d’ouvrir un nouveau plan, qui repart de zéro', () => {
      const closed = unwrap(closePea({ ...invested(150_000), month: 80 })).state;
      const reopened = unwrap(openPea(closed)).state;
      expect(reopened.pea).toMatchObject({ openedMonth: 80, deposits: 0 });
      expect(buyInPea(reopened, ETF, 1_000).ok).toBe(true);
    });

    it('accepte un plan vide', () => {
      const after = unwrap(closePea(holder())).state;
      expect(after).toMatchObject({ pea: null, cash: 300_000, capitalLosses: [] });
      expectCleanNumbers(after);
    });
  });

  it('protège de la faillite comme les autres placements', () => {
    const indebted = { ...invested(), cash: -20_000 };
    expect(getLiquidationValue(indebted, quietData)).toBeGreaterThan(45_000);
    expect(unwrap(advanceMonth(indebted, quietData)).state.status).toBe('playing');
    const ruined = { ...indebted, pea: null };
    expect(unwrap(advanceMonth(ruined, quietData)).state.status).toBe('bankrupt');
  });

  it('annonce ses cinq ans, et arrête l’avance rapide ce mois-là', () => {
    const state = { ...invested(1_000, { month: 10 }), journal: [] };
    const waiting = { ...state, month: 64, cash: 10_000 };
    const after = unwrap(advanceToNextNews(waiting, 12, quietData)).state;
    expect(after.month).toBe(70);
    expect(after.journal).toEqual([{ month: 70, kind: 'pea-matured' }]);
    const next = unwrap(advanceMonth(after, quietData)).state;
    expect(next.journal).toHaveLength(1);
  });
});
