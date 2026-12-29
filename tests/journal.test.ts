import { describe, expect, it } from 'vitest';
import {
  advanceMonth,
  buyProperty,
  buySecurity,
  chooseEventOption,
  createInitialState,
  GAME_DATA,
  sellBusiness,
  sellProperty,
  sellSecurity,
  startBusiness,
} from '../src/core/engine';
import type {
  ActionResult,
  BusinessAsset,
  GameData,
  GameState,
  JournalEntry,
  JournalEvent,
} from '../src/types';
import { describeEntry, groupByYear } from '../src/ui/journalText';
import { PLAYER, quietData, quietDataWith } from './fixtures';

const SAVINGS = 'regulated-savings';
const ETF = 'world-etf';
const FLAT = 'rental-apartment';
const COMPANY = 'own-company';

const start = (overrides: Partial<GameState> = {}, data = quietData): GameState => ({
  ...createInitialState(123, PLAYER, data),
  journal: [],
  ...overrides,
});
const investor = (overrides: Partial<GameState> = {}) =>
  start({ cash: 100_000, unlockedLevel: 4, ...overrides });

const unwrap = (result: ActionResult): GameState => {
  if (!result.ok) {
    throw new Error(`Unexpected failure: ${result.error}`);
  }
  return result.state;
};
const next = (state: GameState, data = quietData) => unwrap(advanceMonth(state, data));
const kinds = ({ journal }: GameState) => journal.map(({ kind }) => kind);

/** Avance jusqu'à la première entrée du type voulu. */
function playUntil(kind: JournalEvent['kind'], state: GameState, maxMonths: number): GameState {
  let current = state;
  for (let i = 0; i < maxMonths && !kinds(current).includes(kind); i++) {
    current = next(current);
  }
  return current;
}

describe('journal : début et fin', () => {
  it('commence par la naissance du personnage', () => {
    expect(createInitialState(1, PLAYER, quietData).journal).toEqual([
      { month: 0, kind: 'start', cash: 1_500 },
    ]);
  });

  it('n’écrit rien pendant un mois ordinaire', () => {
    expect(next(start()).journal).toEqual([]);
  });

  it('note la faillite', () => {
    const ruined = next(start({ cash: -5_000, baseSalary: 0 }));
    expect(ruined.status).toBe('bankrupt');
    expect(ruined.journal).toEqual([{ month: 1, kind: 'bankruptcy' }]);
  });
});

describe('journal : achats et ventes', () => {
  it('note le premier achat d’un titre, puis seulement les gros', () => {
    const first = unwrap(buySecurity(investor(), ETF, 100));
    expect(first.journal).toEqual([
      { month: 0, kind: 'purchase', assetId: ETF, amount: 100, borrowed: 0 },
    ]);
    const small = unwrap(buySecurity(first, ETF, 10_000));
    expect(small.journal).toHaveLength(1);
    const big = unwrap(buySecurity(small, ETF, 30_000));
    expect(big.journal.at(-1)).toMatchObject({ kind: 'purchase', amount: 30_000 });
  });

  it('ne répète pas le premier achat après avoir tout revendu', () => {
    const bought = unwrap(buySecurity(investor(), ETF, 100));
    const sold = unwrap(sellSecurity(bought, ETF, bought.holdings[ETF].units));
    expect(unwrap(buySecurity(sold, ETF, 100)).journal).toHaveLength(1);
  });

  it('ignore un achat qui ne pèse que dans un petit patrimoine', () => {
    const modest = start({ cash: 2_000, unlockedLevel: 2 });
    const twice = unwrap(buySecurity(unwrap(buySecurity(modest, ETF, 100)), ETF, 1_500));
    expect(twice.journal).toHaveLength(1);
  });

  it('note une vente de titres seulement si le gain ou la perte compte', () => {
    const units = 100;
    const holding = (costBasis: number) =>
      start({ cash: 0, unlockedLevel: 2, holdings: { [ETF]: { units, costBasis } } });
    const value = units * start().market.prices[ETF];
    expect(unwrap(sellSecurity(holding(value), ETF, units)).journal).toEqual([]);

    const [win] = unwrap(sellSecurity(holding(value / 2), ETF, units)).journal;
    expect(win).toMatchObject({ kind: 'sale', assetId: ETF });
    expect((win as { gain: number }).gain).toBeGreaterThan(0);
    const [loss] = unwrap(sellSecurity(holding(value * 2), ETF, units)).journal;
    expect((loss as { gain: number }).gain).toBeLessThan(0);
  });

  it('note chaque logement acheté, avec son crédit, puis vendu', () => {
    const plan = { downPayment: 20_000, durationMonths: 240 };
    const bought = unwrap(buyProperty(investor({ baseSalary: 5_000 }), FLAT, plan));
    const price = bought.market.prices[FLAT];
    expect(bought.journal).toEqual([
      { month: 0, kind: 'purchase', assetId: FLAT, amount: price, borrowed: price - 20_000 },
    ]);
    const sold = unwrap(sellProperty(bought, bought.properties[0].id));
    expect(sold.journal.at(-1)).toMatchObject({ kind: 'sale', assetId: FLAT });
    expect((sold.journal.at(-1) as { gain: number }).gain).toBeLessThan(0);
  });

  it('note la création, la vente et la fermeture d’une entreprise', () => {
    const launched = unwrap(startBusiness(investor(), COMPANY));
    const { costBasis, id } = launched.businesses[0];
    expect(launched.journal).toEqual([
      { month: 0, kind: 'purchase', assetId: COMPANY, amount: costBasis, borrowed: 0 },
    ]);
    expect(kinds(unwrap(sellBusiness(launched, id)))).toEqual(['purchase', 'sale']);

    const doomed: GameData = {
      ...quietData,
      assets: GAME_DATA.assets.map((asset) =>
        asset.kind === 'business'
          ? ({
              ...asset,
              earlyStage: { ...asset.earlyStage, monthlyFailureRate: 1 },
            } satisfies BusinessAsset)
          : asset,
      ),
    };
    expect(next(launched, doomed).journal.at(-1)).toEqual({
      month: 1,
      kind: 'business-failed',
      assetId: COMPANY,
      loss: costBasis,
    });
  });

  it('n’écrit rien quand une action est refusée', () => {
    const state = start();
    expect(buySecurity(state, ETF, 100).ok).toBe(false);
    expect(state.journal).toEqual([]);
  });
});

describe('journal : mois marquants', () => {
  it('note le début d’un krach, une seule fois par krach', () => {
    const crashed = playUntil('crash', investor(), 600);
    expect(crashed.market.phase).toBe('crash');
    expect(crashed.journal.at(-1)).toEqual({ month: crashed.month, kind: 'crash' });
    const during = next(crashed);
    expect(during.market.phase).toBe('crash');
    expect(kinds(during).filter((kind) => kind === 'crash')).toHaveLength(1);
  });

  it('note chaque niveau atteint', () => {
    const after = next(start({ savings: { [SAVINGS]: 4_500 } }));
    expect(after.journal).toEqual([{ month: 1, kind: 'level-up', level: 2 }]);
    expect(next(after).journal).toHaveLength(1);
  });

  it('note l’objectif atteint une seule fois, même s’il est perdu puis retrouvé', () => {
    const rich = investor({ cash: 200_000, savings: { [SAVINGS]: 20_000 } });
    const reached = next(rich);
    expect(reached.journal).toEqual([{ month: 1, kind: 'goal-reached', goalId: 'security' }]);
    const lost = next({ ...reached, cash: 0 });
    expect(next({ ...lost, cash: 200_000 }).journal).toHaveLength(1);
  });

  it('attend que toutes les conditions de l’objectif soient remplies', () => {
    expect(next(investor({ cash: 200_000 })).journal).toEqual([]);
    expect(next(investor({ cash: 0, savings: { [SAVINGS]: 20_000 } })).journal).toEqual([]);
  });

  it('ne cherche pas d’objectif dans une ancienne partie sans personnage', () => {
    const old = investor({ player: null, cash: 1_000_000, savings: { [SAVINGS]: 20_000 } });
    expect(next(old).journal).toEqual([]);
  });

  it('raconte un effet différé quand il arrive, et un choix aussitôt', () => {
    const data = quietDataWith({
      effects: [
        { cash: 100, memory: 'Tout de suite.' },
        { delayMonths: 2, morale: 5, memory: 'Plus tard.' },
      ],
    });
    const state = createInitialState(1, PLAYER, data);
    expect(state.journal.slice(1)).toEqual([{ month: 0, kind: 'choice', text: 'Tout de suite.' }]);
    expect(next(state, data).journal).toHaveLength(2);
    expect(next(next(state, data), data).journal.at(-1)).toEqual({
      month: 2,
      kind: 'consequence',
      text: 'Plus tard.',
    });
  });

  it('garde la trace d’un choix de vie important du jeu', () => {
    const state = start({ pendingEventId: 'inheritance' });
    const result = chooseEventOption(state, 'share');
    expect(result.ok && result.state.journal).toEqual([
      { month: 0, kind: 'choice', text: expect.stringContaining('héritage') },
    ]);
  });
});

describe('récit du journal', () => {
  const plain = (text = '') => text.replace(/\s/g, ' ');
  const player = { ...PLAYER, profileId: 'freelance' };
  const tell = (event: JournalEvent) => describeEntry({ month: 0, ...event }, player);

  it('présente le personnage, ou reste neutre sans personnage', () => {
    const { title, detail } = tell({ kind: 'start', cash: 12_000 });
    expect(title).toBe('Camille se lance');
    expect(plain(detail)).toBe(
      'Reconversion en freelance, 12 000 € en poche. Objectif : Sécurité.',
    );
    expect(describeEntry({ month: 0, kind: 'start', cash: 1 }, null).title).not.toContain('null');
  });

  it('distingue un logement, une entreprise et un titre', () => {
    const buy = (assetId: string, borrowed = 0) =>
      tell({ kind: 'purchase', assetId, amount: 40_000, borrowed });
    expect(buy(FLAT, 30_000).title).toBe('Tu achètes un logement');
    expect(plain(buy(FLAT, 30_000).detail)).toContain('40 000 € dont 30 000 € à crédit');
    expect(plain(buy(FLAT).detail)).toContain('payés comptant');
    expect(buy(COMPANY).title).toBe('Tu crées ton entreprise');
    expect(plain(buy(ETF).title)).toBe('Tu investis : ETF Monde');
  });

  it('donne le signe d’une vente par le texte autant que par la couleur', () => {
    const win = tell({ kind: 'sale', assetId: FLAT, gain: 5_000 });
    expect([plain(win.detail), win.tone]).toEqual(['5 000 € de gain, frais et impôt déduits.', 'good']);
    const loss = tell({ kind: 'sale', assetId: FLAT, gain: -5_000 });
    expect([plain(loss.detail), loss.tone]).toEqual(['5 000 € de perte, frais compris.', 'bad']);
  });

  it('regroupe par année, du plus récent au plus ancien', () => {
    const at = (month: number): JournalEntry => ({ month, kind: 'crash' });
    const groups = groupByYear([at(0), at(5), at(30)], (month) => 2027 + Math.floor(month / 12));
    expect(groups.map(({ year, entries }) => [year, entries.map(({ month }) => month)])).toEqual([
      [2029, [30]],
      [2027, [5, 0]],
    ]);
    expect(groupByYear([], () => 0)).toEqual([]);
  });
});
