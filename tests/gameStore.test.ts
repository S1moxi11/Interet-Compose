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

/** Une partie de la version 4, avec un personnage : figée elle aussi. */
const VERSION_4_GAME = {
  ...VERSION_3_GAME,
  player: { firstName: 'Camille', avatarId: 'leaf', profileId: 'freelance', goalId: 'real-estate' },
  startAge: 34,
  workStatus: 'freelance',
  journal: [
    { month: 0, kind: 'start', cash: 12_000 },
    { month: 4, kind: 'level-up', level: 2 },
    { month: 9, kind: 'purchase', assetId: 'world-etf', amount: 5_000, borrowed: 0 },
  ],
};

/** Hôtel de la version 5 : son crédit, à taux fixe, était décrit par ses conditions de départ. */
const VERSION_5_HOTEL = {
  id: 'hotel-4',
  name: 'Le Quai Rambert',
  destinationId: 'lyon',
  stars: 3,
  rooms: 18,
  maxRooms: 24,
  styleId: 'design',
  amenityIds: ['bar'],
  condition: 0.72,
  rating: 8.1,
  laurels: 1,
  policies: {
    prices: { low: 0.9, mid: 1, high: 1.15 },
    isClosedOffSeason: false,
    serviceId: 'standard',
    upkeepId: 'standard',
    channelId: 'mixed',
  },
  project: null,
  demandBoosts: [],
  openingMonth: 118,
  costBasis: 720_000,
  bookValue: 690_000,
  loan: {
    terms: { principal: 420_000, annualRate: 0.045, durationMonths: 240 },
    monthsPaid: 30,
  },
  recentMonths: [],
};

/** Une partie de la version 5 avec un groupe de deux hôtels, dont un seul à crédit. Figée. */
const VERSION_5_GAME = {
  ...VERSION_4_GAME,
  month: 148,
  unlockedLevel: 5,
  pendingEventHotelIds: [],
  randomStates: { market: 111, life: 222, hotels: 333 },
  scheduledEffects: [],
  hotelGroup: {
    name: 'Maison Camille',
    foundedMonth: 112,
    cash: 64_000,
    shareholderLoan: 90_000,
    hotels: [
      VERSION_5_HOTEL,
      { ...VERSION_5_HOTEL, id: 'hotel-6', name: 'La Treille', destinationId: 'annecy', loan: null },
    ],
    listings: [],
    nextHotelNumber: 9,
    talentIds: [],
    tourismIndex: 1.01,
    trends: { lyon: 0.04 },
    bestRank: 11,
    currentYear: { revenue: 210_000, operatingProfit: 48_000, taxableProfit: 21_000 },
    carriedLoss: 0,
    monthsOverLimit: 0,
    lastReport: null,
    history: [{ month: 147, value: 910_000 }],
    years: [],
  },
};

/** Ce que la version 5 ajoute : aucun hôtel, et une suite de hasard qui leur est réservée. */
const WITHOUT_HOTELS = {
  randomStates: { ...VERSION_3_GAME.randomStates, hotels: expect.any(Number) },
  hotelGroup: null,
  pendingEventHotelIds: [],
};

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

describe('hôtels dans la sauvegarde', () => {
  /** Partie riche, au niveau des hôtels, avec un groupe déjà fondé. */
  async function openHotelGame() {
    const opened = await openNewGame();
    const { store, getGame } = opened;
    store.setState({ game: { ...getGame(), cash: 900_000, unlockedLevel: 5 } });
    const { buyHotel, foundHotelGroup } = await import('../src/core/hotelActions');
    expect(
      store.getState().act((game) => foundHotelGroup(game, 'Maison Camille', 800_000)),
    ).toBeNull();
    const buyCheapest = () => {
      const [inn] = getGame().hotelGroup!.listings;
      const financing = { borrowed: 0, durationMonths: 240 };
      return store.getState().act((game) => buyHotel(game, inn.id, financing));
    };
    return { ...opened, buyCheapest };
  }

  it('garde le groupe et ses hôtels au rechargement', async () => {
    const { store, getGame, readSave, buyCheapest } = await openHotelGame();
    expect(buyCheapest()).toBeNull();
    store.getState().nextMonth();
    expect(getGame().hotelGroup?.hotels).toHaveLength(1);
    expect(readSave()).toEqual(getGame());
    expect((await openGame()).getGame()).toEqual(getGame());
  });

  it('renvoie la raison d’un refus sans toucher à la partie', async () => {
    const { store, getGame, buyCheapest } = await openHotelGame();
    const { withdrawFromGroup } = await import('../src/core/hotelActions');
    const game = getGame();
    expect(store.getState().act((state) => withdrawFromGroup(state, 1e9))).toBe(
      'insufficient-group-funds',
    );
    expect(getGame()).toBe(game);
    expect(buyCheapest()).toBeNull();
    expect(getGame()).not.toBe(game);
  });

  it('avance jusqu’à la prochaine nouvelle, un an au plus', async () => {
    const { store, getGame } = await openNewGame();
    expect(store.getState().skipMonths()).toBeNull();
    const { month } = getGame();
    expect(month).toBeGreaterThan(0);
    expect(month).toBeLessThanOrEqual(12);
    store.setState({ game: { ...getGame(), pendingEventId: 'miracle-investment' } });
    expect(store.getState().skipMonths()).toBe('event-pending');
  });

  it('raconte l’issue d’un événement d’hôtel avec son nom et ses montants', async () => {
    const { store, getGame, buyCheapest } = await openHotelGame();
    buyCheapest();
    const [hotel] = getGame().hotelGroup!.hotels;
    store.setState({
      game: { ...getGame(), pendingEventId: 'hotel-boiler', pendingEventHotelIds: [hotel.id] },
    });
    expect(store.getState().chooseOption('replace')).toBeNull();
    const { resolvedEvent } = store.getState();
    expect(resolvedEvent?.nightValue).toBeGreaterThan(0);
    expect(JSON.stringify(resolvedEvent)).not.toContain('{hotel}');
    expect(getGame().pendingEventHotelIds).toEqual([]);
  });

  it('écarte une sauvegarde dont un hôtel n’existe plus dans le jeu', async () => {
    const { getGame, SAVE_KEY, buyCheapest } = await openHotelGame();
    buyCheapest();
    const game = getGame();
    const withHotel = (change: object) => ({
      ...game,
      hotelGroup: {
        ...game.hotelGroup,
        hotels: game.hotelGroup!.hotels.map((hotel) => ({ ...hotel, ...change })),
      },
    });
    for (const [change, isUsable] of [
      [{}, true],
      [{ destinationId: 'atlantis' }, false],
      [{ styleId: 'baroque' }, false],
      [{ stars: 1 }, false],
      [{ amenityIds: ['casino'] }, false],
    ] as const) {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({ state: { game: withHotel(change) }, version: 6 }),
      );
      expect((await openGame()).store.getState().game !== null, JSON.stringify(change)).toBe(
        isUsable,
      );
    }
  });
});

describe('anciennes sauvegardes', () => {
  it('reprend une partie de la version 5 : ses crédits deviennent variables, sans surcoût', async () => {
    storeSave(VERSION_5_GAME, 5);
    const { getGame } = await openGame();
    const { hotelGroup } = VERSION_5_GAME;
    const [hotel, unencumbered] = hotelGroup.hotels;
    expect(getGame()).toEqual({
      ...VERSION_5_GAME,
      hotelGroup: {
        ...hotelGroup,
        marketRate: 0.03,
        hotels: [{ ...hotel, loan: expect.any(Object) }, unencumbered],
      },
    });
    const { loan } = getGame().hotelGroup!.hotels[0];
    expect(loan?.monthsLeft).toBe(210);
    expect(loan?.margin).toBeCloseTo(0.015, 12);

    const { calculateMonthlyPayment, getRemainingBalance } = await import('../src/core/finance');
    const { createNeutralContext, getLoanPayment } = await import('../src/core/hotelGroup');
    const { GAME_DATA } = await import('../src/core/engine');
    const { terms, monthsPaid } = VERSION_5_HOTEL.loan;
    expect(loan?.balance).toBeCloseTo(getRemainingBalance(terms, monthsPaid), 6);
    expect(getLoanPayment(loan!, createNeutralContext(1, GAME_DATA.hotels))).toBeCloseTo(
      calculateMonthlyPayment(terms),
      6,
    );
  });

  it('continue une partie de la version 5 avec ses hôtels', async () => {
    storeSave(VERSION_5_GAME, 5);
    const { store, getGame, readSave } = await openGame();
    expect(store.getState().nextMonth()).toBeNull();
    const { hotelGroup, month } = getGame();
    expect(month).toBe(149);
    expect(hotelGroup?.hotels[0].loan?.monthsLeft).toBe(209);
    expect(hotelGroup?.lastReport?.loanPayments).toBeCloseTo(2_657.13, 1);
    expect(readSave()).toEqual(getGame());
    expect((await openGame()).getGame()).toEqual(getGame());
  });

  it('reprend une partie de la version 4 telle quelle, sans hôtel', async () => {
    storeSave(VERSION_4_GAME, 4);
    const { getGame } = await openGame();
    expect(getGame()).toEqual({ ...VERSION_4_GAME, ...WITHOUT_HOTELS });
    // La même conversion donne toujours le même hasard : recharger la page n'y change rien.
    const { hotels } = getGame().randomStates;
    storeSave(VERSION_4_GAME, 4);
    expect((await openGame()).getGame().randomStates.hotels).toBe(hotels);
    expect(Number.isInteger(hotels) && hotels >= 0 && hotels < 2 ** 32).toBe(true);
  });

  it('reprend une partie de la version 3 telle quelle, sans imposer de personnage', async () => {
    storeSave(VERSION_3_GAME, 3);
    const { getGame } = await openGame();
    expect(getGame()).toEqual({ ...VERSION_3_GAME, ...WITHOUT_CHARACTER, ...WITHOUT_HOTELS });
  });

  it('reprend une partie de la version 2, dont les courbes partent d’aujourd’hui', async () => {
    storeSave(VERSION_2_GAME, 2);
    const { getGame } = await openGame();
    expect(getGame()).toEqual({
      ...VERSION_2_GAME,
      history: [],
      ...WITHOUT_CHARACTER,
      ...WITHOUT_HOTELS,
    });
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
      ...WITHOUT_HOTELS,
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
    ['vide', JSON.stringify({ state: {}, version: 6 })],
    ['sans les prix des actifs', JSON.stringify({ state: { game: { month: 5, cash: 10 } }, version: 6 })],
    ['ancienne et incomplète', JSON.stringify({ state: { game: { month: 5, cash: 10 } }, version: 1 })],
    ['d’une version future', JSON.stringify({ state: { game: VERSION_3_GAME }, version: 99 })],
    ['de version 4 sans journal', JSON.stringify({ state: { game: VERSION_3_GAME }, version: 4 })],
    ['de version 5 sans hôtels', JSON.stringify({ state: { game: VERSION_4_GAME }, version: 5 })],
    ['de version 6 sans hôtels', JSON.stringify({ state: { game: VERSION_4_GAME }, version: 6 })],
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
