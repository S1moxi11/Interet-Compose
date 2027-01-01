import { describe, expect, it } from 'vitest';
import {
  advanceMonth,
  buyProperty,
  createInitialState,
  sellBusiness,
  sellProperty,
  startBusiness,
} from '../src/core/engine';
import { chooseEventOption } from '../src/core/events';
import { buySecurity, sellSecurity } from '../src/core/securities';
import type {
  ActionResult,
  GameState,
  JournalEntry,
  JournalEvent,
} from '../src/types';
import { describeEntry, groupByYear, isNews, listUnlockedNames } from '../src/ui/journalText';
import { PLAYER, quietData, quietDataWith, withBusinessPlan } from './fixtures';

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
    const launched = unwrap(startBusiness(investor(), COMPANY, 'side'));
    const { costBasis, id } = launched.businesses[0];
    expect(launched.journal).toEqual([
      { month: 0, kind: 'purchase', assetId: COMPANY, amount: costBasis, borrowed: 0 },
    ]);
    expect(kinds(unwrap(sellBusiness(launched, id)))).toEqual(['purchase', 'sale']);

    const doomed = withBusinessPlan({
      earlyStage: {
        durationMonths: 36,
        annualGrowth: 0,
        annualVolatility: 0,
        monthlyFailureRate: 1,
      },
    });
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

  it('présente ce que chaque niveau rend possible', () => {
    expect(listUnlockedNames(4)).toBe('PEA, Cryptomonnaie, Ton entreprise');
    expect(listUnlockedNames(5)).toBe('Groupe hôtelier');
    expect(listUnlockedNames(6)).toBe(
      'Paris, Nice, Megève, 5 étoiles, construction d’hôtels, équipe de direction',
    );
    expect(listUnlockedNames(7)).toBe('Lisbonne, Marrakech, Santorin, Kyoto, Palace');
    expect(tell({ kind: 'level-up', level: 5 }).title).toBe('Niveau 5 débloqué');
  });

  it('raconte l’achat, l’ouverture et la vente d’un hôtel', () => {
    const opening = {
      kind: 'hotel-opened',
      hotelName: 'Hôtel Canut',
      destinationId: 'lyon',
      stars: 3,
      rooms: 12,
      amount: 1_250_000,
    } as const;
    const bought = tell({ ...opening, isNew: false });
    expect([bought.title, plain(bought.detail), bought.tone]).toEqual([
      'Tu achètes l’Hôtel Canut',
      '3 étoiles à Lyon, 12 chambres. 1,25 M€.',
      'neutral',
    ]);
    const built = tell({ ...opening, isNew: true });
    expect([built.title, plain(built.detail), built.tone]).toEqual([
      'Hôtel Canut ouvre ses portes',
      '3 étoiles à Lyon, 12 chambres. Construit pour 1,25 M€.',
      'good',
    ]);
    const sale = (gain: number, isForced = false) =>
      tell({ kind: 'hotel-sold', hotelName: 'Le Quai Rambert', gain, isForced });
    expect(sale(20_000)).toMatchObject({ title: 'Tu vends Le Quai Rambert', tone: 'good' });
    expect(plain(sale(-20_000).detail)).toBe('20 000 € de perte, frais compris.');
    const forced = sale(-20_000, true);
    expect([forced.title, plain(forced.detail), forced.tone]).toEqual([
      'La banque vend Le Quai Rambert',
      '20 000 € de perte, frais compris. Le groupe a dépassé trop longtemps les limites de la banque.',
      'bad',
    ]);
    // Une vente subie reste une mauvaise nouvelle, même si l'hôtel avait pris de la valeur.
    expect(sale(20_000, true).tone).toBe('bad');
  });

  it('raconte le PEA, le départ du travail et le bilan de retraite', () => {
    expect(tell({ kind: 'pea-opened' })).toMatchObject({ title: 'Tu ouvres un PEA', tone: 'neutral' });
    const matured = tell({ kind: 'pea-matured' });
    expect(matured.tone).toBe('good');
    expect(plain(matured.detail)).toContain('ses gains ne paient plus que 18,6 %');
    expect(tell({ kind: 'job-quit', assetId: COMPANY }).title).toBe('Tu quittes ton travail');
    const retire = (netWorth: number) =>
      tell({ kind: 'retirement', netWorth, passiveNetWorth: 1_200_000 });
    expect(plain(retire(1_900_000).detail)).toBe(
      '1,9 M€ de patrimoine. Un livret et un ETF en auraient donné 1,2 M€.',
    );
    expect([retire(1_900_000).tone, retire(900_000).tone]).toEqual(['good', 'neutral']);
  });

  it('raconte une somme ronde, et ce que les placements y ont apporté', () => {
    const milestone = {
      kind: 'milestone',
      amount: 200_000,
      previous: 100_000,
      months: 28,
      gained: 71_000.4,
      firstMonths: 132,
    } as const;
    const { title, detail, tone } = tell(milestone);
    expect([plain(title), plain(detail), tone]).toEqual([
      '200 000 € de patrimoine',
      '100 000 € de plus en 2 ans et 4 mois, dont 71 000 € gagnés par tes placements. Au début, la même somme t’avait pris 11 ans.',
      'good',
    ]);
    const first = tell({ ...milestone, amount: 10_000, previous: 0, months: 22, firstMonths: null });
    expect(plain(first.detail)).toBe(
      'Atteints en 1 an et 10 mois, dont 71 000 € gagnés par tes placements.',
    );
    // Une perte, ou des comptes trop jeunes, ne font pas une phrase.
    const loss = tell({ ...milestone, gained: -3_000, firstMonths: null });
    expect(plain(loss.detail)).toBe('100 000 € de plus en 2 ans et 4 mois.');
    const unknown = tell({ ...milestone, months: null, gained: null, firstMonths: null });
    expect(unknown.detail).toBe('Tu n’avais encore jamais possédé autant.');
  });

  it('raconte le jour où les gains dépassent l’épargne', () => {
    const { title, detail, tone } = tell({ kind: 'tipping-point', saved: 310_000, gained: 312_000 });
    expect([title, plain(detail), tone]).toEqual([
      'Tes gains dépassent ton épargne',
      'Tes placements ont gagné 312 000 €, plus que les 310 000 € venus de toi, capital de départ compris. C’est la force des intérêts composés.',
      'good',
    ]);
  });

  it('distingue une nouvelle étoile d’un palace', () => {
    const upgrade = (stars: 4 | 6) =>
      tell({ kind: 'hotel-upgraded', hotelName: 'Anemos', stars }).title;
    expect(upgrade(4)).toBe('Anemos obtient sa 4ᵉ étoile');
    expect(upgrade(6)).toBe('Anemos devient un palace');
  });

  it('résume les verdicts du guide en une phrase, même pour un empire', () => {
    const verdict = (isGain: boolean, ...hotels: [string, number][]) =>
      tell({
        kind: 'laurels',
        isGain,
        hotels: hotels.map(([name, laurels]) => ({ name, laurels })),
      });
    expect(verdict(true, ['Hôtel Canut', 2])).toEqual({
      title: 'Le guide distingue l’Hôtel Canut',
      detail: '2 lauriers sur 3.',
      tone: 'good',
    });
    expect(verdict(false, ['Anemos', 1]).detail).toBe('1 laurier sur 3.');
    expect(verdict(false, ['Anemos', 0])).toEqual({
      title: 'Le guide déclasse Anemos',
      detail: 'Plus aucun laurier.',
      tone: 'bad',
    });
    expect(verdict(true, ['A', 1], ['B', 1])).toMatchObject({
      title: 'Le guide distingue 2 de tes hôtels',
      detail: 'A et B.',
    });
    expect(verdict(true, ['A', 1], ['B', 1], ['C', 1]).detail).toBe('A, B et C.');
    expect(verdict(true, ['A', 1], ['B', 1], ['C', 1], ['D', 1]).detail).toBe('A, B, C et 1 autre.');
    const five = ['A', 'B', 'C', 'D', 'E'].map((name): [string, number] => [name, 1]);
    expect(verdict(true, ...five).detail).toBe('A, B, C et 2 autres.');
  });

  it('raconte la vie du groupe', () => {
    expect(tell({ kind: 'group-founded', name: 'Maison Camille' }).title).toBe(
      'Tu fondes Maison Camille',
    );
    expect(tell({ kind: 'group-rank', rank: 4 }).title).toBe('4ᵉ groupe hôtelier du classement');
    expect(tell({ kind: 'group-rank', rank: 1 }).title).toBe(
      'Premier groupe hôtelier du classement',
    );
    const failure = (loss: number) => tell({ kind: 'group-failed', name: 'Maison Camille', loss });
    expect(failure(40_000)).toMatchObject({ title: 'La banque liquide Maison Camille', tone: 'bad' });
    expect(plain(failure(40_000).detail)).toBe(
      'Les 40 000 € que tu y avais laissés sont perdus, et ton moral en prend un coup. Tes biens personnels, eux, ne sont pas touchés.',
    );
    expect(failure(0).detail).toBe(
      'Ton moral en prend un coup, mais tes biens personnels ne sont pas touchés.',
    );
  });

  it('annonce ce qui arrive sans décision du joueur, pas ce qu’il vient de faire', () => {
    const opened = {
      month: 1,
      kind: 'hotel-opened',
      hotelName: 'A',
      destinationId: 'lyon',
      stars: 2,
      rooms: 6,
      amount: 1,
    } as const;
    expect(isNews({ ...opened, isNew: true })).toBe(true);
    expect(isNews({ ...opened, isNew: false })).toBe(false);
    const sold = { month: 1, kind: 'hotel-sold', hotelName: 'A', gain: 1 } as const;
    expect(isNews({ ...sold, isForced: true })).toBe(true);
    expect(isNews({ ...sold, isForced: false })).toBe(false);
    expect(isNews({ month: 1, kind: 'group-founded', name: 'A' })).toBe(false);
    expect(isNews({ month: 1, kind: 'pea-opened' })).toBe(false);
    expect(isNews({ month: 1, kind: 'pea-matured' })).toBe(true);
    expect(isNews({ month: 1, kind: 'laurels', isGain: false, hotels: [] })).toBe(true);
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
