import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameState, Player } from '../src/types';

const PLAYER: Player = {
  firstName: 'Camille',
  avatarId: 'leaf',
  profileId: 'freelance',
  goalId: 'freedom',
};

/** localStorage en mémoire : les tests tournent sans navigateur. */
function createMemoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  };
}

/** Recharge le module du store, comme un rechargement de la page. */
async function openGame() {
  vi.resetModules();
  const { useGameStore, SAVE_KEY } = await import('../src/store/gameStore');
  const readSave = (): GameState => JSON.parse(localStorage.getItem(SAVE_KEY)!).state.game;
  /** Partie en cours ; échoue s'il n'y en a pas. */
  const getGame = (): GameState => {
    const { game } = useGameStore.getState();
    if (!game) {
      throw new Error('No game in progress');
    }
    return game;
  };
  return { store: useGameStore, SAVE_KEY, readSave, getGame };
}

/** Comme openGame, avec un personnage déjà créé. */
async function openNewGame() {
  const opened = await openGame();
  opened.store.getState().startGame(PLAYER);
  return opened;
}

/** Forme exacte d'une sauvegarde de la version 3, figée : elle ne doit pas suivre le code. */
const VERSION_3_GAME = {
  month: 30,
  status: 'playing',
  randomStates: { market: 111, life: 222 },
  market: {
    phase: 'expansion',
    annualInflation: 0.023,
    priceLevel: 1.05,
    prices: { 'world-etf': 120, 'single-stock': 70, 'rental-apartment': 125_000, crypto: 900 },
  },
  cash: 4_000,
  savings: { 'regulated-savings': 5_000 },
  holdings: { 'world-etf': { units: 50, costBasis: 5_000 } },
  properties: [],
  nextPropertyNumber: 1,
  businesses: [],
  nextBusinessNumber: 1,
  baseSalary: 1_900,
  baseExpenses: 1_365,
  morale: 57.5,
  unlockedLevel: 2,
  scheduledEffects: [{ dueMonth: 31, effect: { cash: -200, morale: -6, monthlyExpenses: 0 } }],
  modifiers: [{ lastMonth: 40, salaryRate: 0, monthlyExpenses: 65 }],
  pendingEventId: null,
  eventHistory: { 'energy-bills': 28 },
  lastReport: {
    salary: 1_900,
    rent: 0,
    businessProfit: 0,
    eventCash: 0,
    livingExpenses: 1_430,
    propertyCharges: 0,
    loanPayments: 0,
    tax: 85,
    overdraftFees: 0,
    netCashFlow: 385,
    savingsInterest: 7,
    failedBusinesses: [],
  },
  history: [{ month: 29, netWorth: 14_500, prices: { 'world-etf': 118 } }],
};

/** La même partie telle que l'écrivaient les versions 2 (sans courbes) et 1 (sans niveau 4). */
const { history: _history, ...VERSION_2_GAME } = VERSION_3_GAME;
const createVersion1Game = () => {
  const { businesses, nextBusinessNumber, ...game } = structuredClone(VERSION_2_GAME);
  const { crypto, ...prices } = game.market.prices;
  const { businessProfit, failedBusinesses, ...lastReport } = game.lastReport;
  return { ...game, market: { ...game.market, prices }, lastReport };
};

const storeSave = (game: unknown, version: number) =>
  localStorage.setItem('interet-compose-save', JSON.stringify({ state: { game }, version }));

/** Ce que la version 4 ajoute à une partie commencée sans personnage. */
const WITHOUT_CHARACTER = { player: null, startAge: 22, workStatus: 'employee', journal: [] };

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

describe('gameStore', () => {
  it('sauvegarde après chaque action et reprend la partie au rechargement', async () => {
    const first = await openNewGame();
    expect(first.store.getState().nextMonth()).toBeNull();
    expect(first.store.getState().deposit('regulated-savings', 100)).toBeNull();
    const game = first.getGame();
    expect(game.month).toBe(1);
    expect(first.readSave()).toEqual(game);

    const second = await openGame();
    expect(second.store).not.toBe(first.store);
    expect(second.store.getState().game).toEqual(game);
  });

  it('n’a pas de partie avant la création du personnage, et refuse toute action', async () => {
    const { store } = await openGame();
    expect(store.getState().game).toBeNull();
    expect(store.getState().nextMonth()).toBe('game-over');
    expect(store.getState().chooseOption('repair')).toBe('game-over');
    expect(store.getState().game).toBeNull();
  });

  it('garde l’absence de partie au rechargement', async () => {
    const first = await openGame();
    first.store.getState().dismissResolvedEvent();
    expect(first.readSave()).toBeNull();
    expect((await openGame()).store.getState().game).toBeNull();
  });

  it('commence une partie avec le personnage choisi et la sauvegarde', async () => {
    const { getGame, readSave } = await openNewGame();
    expect(getGame()).toMatchObject({ player: PLAYER, month: 0, cash: 12_000, startAge: 34 });
    expect(readSave()).toEqual(getGame());
    expect((await openGame()).getGame().player).toEqual(PLAYER);
  });

  it('recommence une partie neuve et remplace la sauvegarde', async () => {
    const { store, readSave, getGame } = await openNewGame();
    store.getState().nextMonth();
    const oldSeed = getGame().randomStates.market;
    store.getState().startGame({ ...PLAYER, firstName: 'Noé', profileId: 'student' });
    expect(getGame()).toMatchObject({ month: 0, workStatus: 'student' });
    expect(getGame().randomStates.market).not.toBe(oldSeed);
    expect(readSave().player?.firstName).toBe('Noé');
  });

  it('renvoie la raison d’un refus sans toucher à la partie', async () => {
    const { store, getGame } = await openNewGame();
    const game = getGame();
    expect(store.getState().buyUnits('world-etf', 100)).toBe('locked-asset');
    expect(store.getState().deposit('regulated-savings', 1e9)).toBe('insufficient-funds');
    expect(store.getState().game).toBe(game);
  });

  it('garde l’issue d’un événement jusqu’à ce que le joueur la ferme', async () => {
    const { store, getGame } = await openNewGame();
    store.setState({ game: { ...getGame(), pendingEventId: 'miracle-investment' } });
    expect(store.getState().nextMonth()).toBe('event-pending');
    expect(store.getState().chooseOption('check')).toBeNull();
    expect(store.getState().resolvedEvent?.title).toBe('Le placement miracle');
    expect(getGame().pendingEventId).toBeNull();
    store.getState().dismissResolvedEvent();
    expect(store.getState().resolvedEvent).toBeNull();
  });
});

describe('anciennes sauvegardes', () => {
  it('reprend une partie de la version 3 telle quelle, sans imposer de personnage', async () => {
    storeSave(VERSION_3_GAME, 3);
    const { getGame } = await openGame();
    expect(getGame()).toEqual({ ...VERSION_3_GAME, ...WITHOUT_CHARACTER });
  });

  it('reprend une partie de la version 2, dont les courbes partent d’aujourd’hui', async () => {
    storeSave(VERSION_2_GAME, 2);
    const { getGame } = await openGame();
    expect(getGame()).toEqual({ ...VERSION_2_GAME, history: [], ...WITHOUT_CHARACTER });
  });

  it('reprend une partie de la version 1, avec la crypto à son prix de départ', async () => {
    const oldGame = createVersion1Game();
    expect(oldGame.market.prices).not.toHaveProperty('crypto');
    storeSave(oldGame, 1);
    const { getGame } = await openGame();
    expect(getGame()).toEqual({
      ...oldGame,
      market: { ...oldGame.market, prices: { ...oldGame.market.prices, crypto: 1_000 } },
      businesses: [],
      nextBusinessNumber: 1,
      lastReport: { ...oldGame.lastReport, businessProfit: 0, failedBusinesses: [] },
      history: [],
      ...WITHOUT_CHARACTER,
    });
  });

  it.each([
    [1, createVersion1Game()],
    [2, VERSION_2_GAME],
    [3, VERSION_3_GAME],
  ])('peut continuer à jouer une partie de la version %i', async (version, oldGame) => {
    storeSave(oldGame, version);
    const { store, getGame, readSave } = await openGame();
    expect(store.getState().nextMonth()).toBeNull();
    // Le salaire reste fixe, et l'effet différé d'avant la conversion arrive bien.
    expect(getGame()).toMatchObject({ month: 31, player: null, lastReport: { salary: 1_900 } });
    expect(getGame().lastReport?.eventCash).toBe(-200);
    expect(getGame().history.at(-1)?.month).toBe(30);
    expect(readSave()).toEqual(getGame());
    // La sauvegarde est désormais au format actuel : elle se relit sans conversion.
    expect((await openGame()).getGame()).toEqual(getGame());
  });

  it.each([
    ['illisible', '{pas du json'],
    ['vide', JSON.stringify({ state: {}, version: 4 })],
    ['sans les prix des actifs', JSON.stringify({ state: { game: { month: 5, cash: 10 } }, version: 4 })],
    ['ancienne et incomplète', JSON.stringify({ state: { game: { month: 5, cash: 10 } }, version: 1 })],
    ['d’une version future', JSON.stringify({ state: { game: VERSION_3_GAME }, version: 99 })],
    ['de version 4 sans journal', JSON.stringify({ state: { game: VERSION_3_GAME }, version: 4 })],
    [
      'au profil disparu',
      JSON.stringify({
        state: {
          game: { ...VERSION_3_GAME, ...WITHOUT_CHARACTER, player: { ...PLAYER, profileId: 'king' } },
        },
        version: 4,
      }),
    ],
  ])('propose de créer un personnage si la sauvegarde est %s', async (_label, content) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    localStorage.setItem('interet-compose-save', content);
    const { store, getGame } = await openGame();
    expect(store.getState().game).toBeNull();
    store.getState().startGame(PLAYER);
    expect(getGame().month).toBe(0);
    expect(store.getState().nextMonth()).toBeNull();
    vi.restoreAllMocks();
  });
});
