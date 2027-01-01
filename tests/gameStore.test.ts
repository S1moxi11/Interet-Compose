import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameState, NewPlayer } from '../src/types';
import { PLAYER as TEST_PLAYER } from './fixtures';
import VERSION_8_SAVE from './saves/version-8.json';

const PLAYER: NewPlayer = { ...TEST_PLAYER, profileId: 'freelance', goalId: 'freedom' };
/** Le même, tel que la partie le garde : ses traits sont ceux du personnage. */
const { appearance: APPEARANCE, ...IDENTITY } = PLAYER;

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

/**
 * Une partie de la version 6 : crédits d'hôtel à taux variable, une entreprise, et deux hausses de
 * revenus encore attendues, l'une pour toujours, l'autre pour six mois. Figée.
 */
const VERSION_6_GAME = {
  ...VERSION_5_GAME,
  scheduledEffects: [
    { dueMonth: 150, effect: { cash: 0, monthlyExpenses: 0, salaryRate: 0.2, morale: 4 } },
    {
      dueMonth: 151,
      effect: { cash: 0, monthlyExpenses: 0, salaryRate: 0.1, durationMonths: 6 },
      hotelIds: ['hotel-4'],
    },
  ],
  businesses: [
    {
      id: 'business-1',
      assetId: 'own-company',
      costBasis: 21_000,
      monthsActive: 40,
      normalMonthlyProfit: 820,
    },
  ],
  nextBusinessNumber: 2,
  hotelGroup: {
    ...VERSION_5_GAME.hotelGroup,
    marketRate: 0.034,
    hotels: [
      { ...VERSION_5_HOTEL, loan: { balance: 380_000, monthsLeft: 210, margin: 0.012 } },
      VERSION_5_GAME.hotelGroup.hotels[1],
    ],
  },
};

/** Ce que la version 5 ajoute : aucun hôtel, et une suite de hasard qui leur est réservée. */
const WITHOUT_HOTELS = {
  randomStates: { ...VERSION_3_GAME.randomStates, hotels: expect.any(Number) },
  hotelGroup: null,
  pendingEventHotelIds: [],
};

/**
 * Ce que les versions 7 et 9 ajoutent : le salaire suit le marché, les comptes partent d'aujourd'hui,
 * et aucun placement n'est automatique.
 */
const startLongGame = (ledger: object) => ({
  autoInvest: null,
  lastReport: { ...VERSION_3_GAME.lastReport, autoInvested: null },
  scheduledEvents: [],
  marketSalary: 1_900 / 1.05,
  careerHistory: {},
  pea: null,
  capitalLosses: [],
  retirementReport: null,
  ledger: { workIncome: 0, taxes: 0, fees: 0, loanInterest: 0, ...ledger },
});

/** Sans hôtel ni entreprise : 4 000 € sur le compte, 5 000 € de livret et 6 000 € d'ETF. */
const LONG_GAME = startLongGame({
  startMonth: 30,
  flows: { 'regulated-savings': -5_000 / 1.05, 'world-etf': -6_000 / 1.05 },
  invested: expect.closeTo(11_000, 8),
  passive: { savings: 15_000, security: { units: 0, costBasis: 0 } },
});

/**
 * Ce que la version 8 ajoute : une vie privée, supposée d'après le profil et les souvenirs, et un
 * personnage que le joueur dessinera lui-même. Le loyer sort des dépenses du quotidien.
 */
const startPrivateLife = (
  { homeId, car, outfitId }: { homeId: string; car: object | null; outfitId: string },
  dailyExpenses: number,
) => ({
  baseExpenses: expect.closeTo(dailyExpenses, 6),
  privateLife: {
    love: 'single',
    loveSince: 0,
    partner: null,
    pastPartners: [],
    children: [],
    expectedBirth: null,
    home: { homeId, sinceMonth: 0, purchase: null },
    car,
    dogSince: null,
    lifestyleId: 'balanced',
    father: 'well',
    abroadUntil: null,
    moveHistory: {},
  },
  character: {
    appearance: null,
    ownedItemIds: [outfitId],
    worn: { outfit: outfitId, coat: null, watch: null, accessory: null },
  },
  pendingEventChild: null,
});

/** Sans personnage : le studio d'une personne seule, dont le loyer valait déjà 540 € × 1,05. */
const QUIET_LIFE = startPrivateLife(
  { homeId: 'studio', car: null, outfitId: 'linen-shirt' },
  1_365 - 540 * 1.05,
);
/** En freelance : l'appartement et la citadine du profil, à 800 et 150 € par mois. */
const FREELANCE_LIFE = {
  ...startPrivateLife(
    {
      homeId: 'apartment',
      car: { carId: 'city', sinceMonth: -60, price: 9_500, lease: null },
      outfitId: 'overshirt',
    },
    1_365 - 950 * 1.05,
  ),
  player: { firstName: 'Camille', profileId: 'freelance', goalId: 'real-estate' },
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
    expect(getGame()).toMatchObject({ month: 0, cash: 12_000, startAge: 34 });
    expect(getGame().player).toEqual(IDENTITY);
    expect(getGame().character.appearance).toEqual(APPEARANCE);
    expect(readSave()).toEqual(getGame());
    expect((await openGame()).getGame().player).toEqual(IDENTITY);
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
    const { resolvedEvent } = store.getState();
    expect(resolvedEvent?.title).toBe('Le placement miracle');
    // La même scène se rejoue, avec un autre visage : elle a besoin de la partie d'avant.
    expect(resolvedEvent?.scene).toEqual({ decor: 'cloud', prop: 'phone-chart' });
    expect(resolvedEvent?.before.pendingEventId).toBe('miracle-investment');
    expect(getGame().pendingEventId).toBeNull();
    store.getState().dismissResolvedEvent();
    expect(store.getState().resolvedEvent).toBeNull();
  });

  it('raconte une démarche professionnelle, et refuse de la retenter aussitôt', async () => {
    const { store, getGame, readSave } = await openNewGame();
    expect(store.getState().pursueCareer('raise-rates')).toBe('too-soon');
    expect(store.getState().pursueCareer('conquer-the-world')).toBe('unknown-option');
    expect(store.getState().resolvedEvent).toBeNull();

    store.setState({ game: { ...getGame(), month: 6 } });
    expect(store.getState().pursueCareer('raise-rates')).toBeNull();
    const { resolvedEvent } = store.getState();
    expect(resolvedEvent?.title).toBe('Augmenter tes tarifs');
    expect(resolvedEvent?.scene.prop).toBe('price-tag');
    expect(resolvedEvent?.outcome.text).not.toBe('');
    expect(getGame().careerHistory).toEqual({ 'raise-rates': 6 });
    expect(readSave()).toEqual(getGame());
    expect(store.getState().pursueCareer('raise-rates')).toBe('too-soon');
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
    expect(resolvedEvent?.before.pendingEventHotelIds).toEqual([hotel.id]);
    expect(JSON.stringify(resolvedEvent)).not.toContain('{hotel}');
    expect(getGame().pendingEventHotelIds).toEqual([]);
  });

  it('écarte une sauvegarde dont un hôtel n’existe plus dans le jeu', async () => {
    const { getGame, SAVE_KEY, buyCheapest } = await openHotelGame();
    const { SAVE_VERSION } = await import('../src/store/saves');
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
        JSON.stringify({ state: { game: withHotel(change) }, version: SAVE_VERSION }),
      );
      expect((await openGame()).store.getState().game !== null, JSON.stringify(change)).toBe(
        isUsable,
      );
    }
  });
});

describe('export et import', () => {
  const openSaves = async () => ({
    ...(await openNewGame()),
    ...(await import('../src/store/saves')),
  });

  it('rend exactement la même partie, puis la garde au rechargement', async () => {
    const { store, getGame, serializeSave, parseSave } = await openSaves();
    store.getState().skipMonths();
    const exported = getGame();
    const file = serializeSave(exported);
    const { sessionNumber } = store.getState();
    store.getState().startGame({ ...PLAYER, firstName: 'Alix' });

    const result = parseSave(file);
    expect(result).toEqual({ ok: true, game: exported });
    if (result.ok) store.getState().importGame(result.game);
    expect(getGame()).toEqual(exported);
    // Chaque partie ouverte compte : l'écran repart de zéro, sans un son.
    expect(store.getState().sessionNumber).toBe(sessionNumber + 2);
    store.getState().nextMonth();
    expect(store.getState().sessionNumber).toBe(sessionNumber + 2);
    store.getState().importGame(exported);
    expect((await openGame()).getGame()).toEqual(exported);
  });

  it('convertit le fichier d’une ancienne version', async () => {
    const { parseSave } = await openSaves();
    const read = (game: unknown, version: number) =>
      parseSave(JSON.stringify({ state: { game }, version }));
    expect(read(VERSION_3_GAME, 3)).toMatchObject({ ok: true, game: { month: 30, pea: null } });
    expect(read(VERSION_6_GAME, 6)).toMatchObject({ ok: true, game: { capitalLosses: [] } });
    expect(read(VERSION_6_GAME, 6)).toMatchObject({ ok: true, game: FREELANCE_LIFE });
  });

  it('explique pourquoi un fichier est refusé', async () => {
    const { getGame, parseSave, SAVE_VERSION } = await openSaves();
    const game = getGame();
    const read = (changes: object, version = SAVE_VERSION) => {
      const result = parseSave(JSON.stringify({ state: { game: { ...game, ...changes } }, version }));
      return result.ok ? null : result.error;
    };
    for (const text of ['', 'bonjour', 'null', '[]', '{}', '{"version":7}', '{"state":{}}']) {
      expect(parseSave(text), text).toEqual({ ok: false, error: 'not-a-save' });
    }
    expect(read({})).toBeNull();
    expect(read({}, SAVE_VERSION + 1)).toBe('newer-version');
    expect(read({}, 0)).toBe('damaged-save');
    expect(read({ cash: null })).toBe('damaged-save');
    expect(read({ modifiers: 'aucun' })).toBe('damaged-save');
    expect(read({ savings: { 'regulated-savings': 'beaucoup' } })).toBe('damaged-save');
    expect(read({ pendingEventId: 'unknown-event' })).toBe('damaged-save');
    const plan = { assetId: 'regulated-savings', isInPea: false, reserveMonths: 1 };
    expect(read({ autoInvest: plan })).toBeNull();
    expect(read({ autoInvest: { ...plan, assetId: 'moon-etf' } })).toBe('damaged-save');
    expect(read({ autoInvest: { ...plan, reserveMonths: null } })).toBe('damaged-save');
    const { privateLife, character } = game;
    const withLife = (changes: object) => read({ privateLife: { ...privateLife, ...changes } });
    expect(withLife({})).toBeNull();
    expect(withLife({ home: { ...privateLife.home, homeId: 'castle' } })).toBe('damaged-save');
    expect(withLife({ car: { ...privateLife.car, carId: 'tractor' } })).toBe('damaged-save');
    expect(withLife({ love: 'complicated' })).toBe('damaged-save');
    expect(withLife({ lifestyleId: 'royal' })).toBe('damaged-save');
    expect(withLife({ children: null })).toBe('damaged-save');
    const withCharacter = (changes: object) => read({ character: { ...character, ...changes } });
    expect(withCharacter({ appearance: null })).toBeNull();
    expect(withCharacter({ appearance: { ...APPEARANCE, skinId: 'blue' } })).toBe('damaged-save');
    expect(withCharacter({ ownedItemIds: ['armour'] })).toBe('damaged-save');
    expect(withCharacter({ worn: { ...character.worn, outfit: null } })).toBe('damaged-save');
  });

  it('accepte une partie qui attend une réponse, ou déjà perdue', async () => {
    const { getGame, parseSave, serializeSave } = await openSaves();
    const waiting = { ...getGame(), pendingEventId: 'car-breakdown' };
    expect(parseSave(serializeSave(waiting))).toEqual({ ok: true, game: waiting });
    const lost: GameState = { ...getGame(), status: 'bankrupt', cash: -5_000 };
    expect(parseSave(serializeSave(lost))).toEqual({ ok: true, game: lost });
  });
});

describe('anciennes sauvegardes', () => {
  it('garde une copie de l’original avant de le convertir, une seule fois', async () => {
    storeSave(VERSION_6_GAME, 6);
    const original = localStorage.getItem('interet-compose-save');
    const { getGame, SAVE_KEY } = await openGame();
    expect(getGame().month).toBe(VERSION_6_GAME.month);
    expect(localStorage.getItem(`${SAVE_KEY}-v6`)).toBe(original);
    // Une partie à jour, ou l'absence de partie, ne laisse aucune copie.
    await openGame();
    expect(localStorage.length).toBe(2);
    storeSave(null, 7);
    await openGame();
    expect(localStorage.length).toBe(2);
  });

  it('ne perd pas une partie impossible à reprendre, même quand une autre la remplace', async () => {
    for (const [game, version] of [
      // Une version du jeu que celle-ci ne connaît pas encore, puis une partie abîmée.
      [VERSION_6_GAME, 99],
      [{ ...VERSION_6_GAME, hotelGroup: { hotels: null } }, 6],
      [{ ...VERSION_6_GAME, cash: null }, 5],
    ] as const) {
      localStorage.clear();
      storeSave(game, version);
      const original = localStorage.getItem('interet-compose-save');
      const { store, readSave, SAVE_KEY } = await openGame();
      expect(store.getState().game, `version ${version}`).toBeNull();
      store.getState().startGame(PLAYER);
      expect(readSave().month).toBe(0);
      expect(localStorage.getItem(`${SAVE_KEY}-v${version}`)).toBe(original);
    }
  });

  it('reprend une vraie partie de la version 8 sans rien y changer', async () => {
    const original = JSON.stringify(VERSION_8_SAVE);
    localStorage.setItem('interet-compose-save', original);
    const { store, getGame, SAVE_KEY } = await openGame();
    const { game: old } = VERSION_8_SAVE.state;
    expect(getGame()).toEqual({
      ...old,
      autoInvest: null,
      lastReport: { ...old.lastReport, autoInvested: null },
      ledger: { ...old.ledger, invested: expect.any(Number) },
    });
    expect(localStorage.getItem(`${SAVE_KEY}-v8`)).toBe(original);

    // Son épargne est celle de son bilan de retraite, sans l'inflation subie par le compte courant.
    const { buildRetirementReport, getOwnSavings } = await import('../src/core/retirement');
    const { getNetWorth, getSavedMoney } = await import('../src/core/wealth');
    const saved = getSavedMoney(getGame());
    const erosion = old.ledger.flows['checking-account'] * old.market.priceLevel;
    expect(erosion).toBeLessThan(0);
    expect(saved).toBeCloseTo(getOwnSavings(buildRetirementReport(getGame())) + erosion, 6);
    expect(saved).toBeLessThan(getNetWorth(getGame()));

    // Les mois d'avant ne connaissent pas cette épargne ; les suivants, si.
    expect(getGame().pendingEventId).toBe('guarantee');
    expect(store.getState().chooseOption('refuse')).toBeNull();
    expect(store.getState().nextMonth()).toBeNull();
    const { history, journal } = getGame();
    expect(history.filter((month) => month.saved !== undefined)).toHaveLength(1);
    expect(history.at(-1)!.saved).toBeDefined();
    // Les 10 000 € étaient déjà passés : personne ne les fête après coup.
    expect(journal.some((entry) => entry.kind === 'milestone' && entry.amount === 10_000)).toBe(
      false,
    );
  });

  it('reprend une partie de la version 6 : comptes, marché du travail et entreprise', async () => {
    storeSave(VERSION_6_GAME, 6);
    const { getGame } = await openGame();
    const [lasting, temporary] = VERSION_6_GAME.scheduledEffects;
    expect(getGame()).toEqual({
      ...VERSION_6_GAME,
      ...startLongGame({
        startMonth: 148,
        flows: expect.any(Object),
        invested: expect.any(Number),
        passive: { savings: expect.any(Number), security: { units: 0, costBasis: 0 } },
      }),
      // Seule la hausse définitive change ce que vaut le travail du joueur.
      scheduledEffects: [
        { ...lasting, effect: { ...lasting.effect, skillRate: 0.2 } },
        temporary,
      ],
      businesses: [{ ...VERSION_6_GAME.businesses[0], commitment: 'side' }],
      ...FREELANCE_LIFE,
    });

    // Le témoin part avec tout ce que possède le joueur, et chaque bien compte à sa valeur du jour.
    const { getNetWorth } = await import('../src/core/wealth');
    const { ledger, cash } = getGame();
    expect(ledger.passive.savings).toBeCloseTo(getNetWorth(getGame()), 6);
    const invested = -Object.values(ledger.flows).reduce((total, flow) => total + flow, 0);
    expect(invested * 1.05).toBeCloseTo(getNetWorth(getGame()) - cash, 6);
    // Ce qu'il possède déjà compte comme mis de côté : ses gains se mesurent à partir d'aujourd'hui.
    expect(ledger.invested).toBeCloseTo(getNetWorth(getGame()) - cash, 6);
    expect(Object.keys(ledger.flows).sort()).toEqual([
      'hotel-group',
      'own-company',
      'regulated-savings',
      'world-etf',
    ]);
  });

  it('continue une partie de la version 6 avec son entreprise et ses hôtels', async () => {
    storeSave(VERSION_6_GAME, 6);
    const { store, getGame, readSave } = await openGame();
    expect(store.getState().nextMonth()).toBeNull();
    const { month, businesses, hotelGroup, workStatus } = getGame();
    expect({ month, workStatus }).toEqual({ month: 149, workStatus: 'freelance' });
    expect(businesses[0]).toMatchObject({ monthsActive: 41, commitment: 'side' });
    expect(hotelGroup?.hotels[0].loan?.monthsLeft).toBe(209);
    expect(readSave()).toEqual(getGame());
    expect((await openGame()).getGame()).toEqual(getGame());
  });

  it('reprend une partie de la version 5 : ses crédits deviennent variables, sans surcoût', async () => {
    storeSave(VERSION_5_GAME, 5);
    const { getGame } = await openGame();
    const { hotelGroup } = VERSION_5_GAME;
    const [hotel, unencumbered] = hotelGroup.hotels;
    expect(getGame()).toMatchObject({
      ...VERSION_5_GAME,
      ...FREELANCE_LIFE,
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
    const { GAME_DATA } = await import('../src/core/gameData');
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
    expect(getGame()).toEqual({
      ...VERSION_4_GAME,
      ...WITHOUT_HOTELS,
      ...LONG_GAME,
      ...FREELANCE_LIFE,
    });
    // La même conversion donne toujours le même hasard : recharger la page n'y change rien.
    const { hotels } = getGame().randomStates;
    storeSave(VERSION_4_GAME, 4);
    expect((await openGame()).getGame().randomStates.hotels).toBe(hotels);
    expect(Number.isInteger(hotels) && hotels >= 0 && hotels < 2 ** 32).toBe(true);
  });

  it('reprend une partie de la version 3 telle quelle, sans imposer de personnage', async () => {
    storeSave(VERSION_3_GAME, 3);
    const { getGame } = await openGame();
    expect(getGame()).toEqual({
      ...VERSION_3_GAME,
      ...WITHOUT_CHARACTER,
      ...WITHOUT_HOTELS,
      ...LONG_GAME,
      ...QUIET_LIFE,
    });
  });

  it('reprend une partie de la version 2, dont les courbes partent d’aujourd’hui', async () => {
    storeSave(VERSION_2_GAME, 2);
    const { getGame } = await openGame();
    expect(getGame()).toEqual({
      ...VERSION_2_GAME,
      history: [],
      ...WITHOUT_CHARACTER,
      ...WITHOUT_HOTELS,
      ...LONG_GAME,
      ...QUIET_LIFE,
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
      history: [],
      ...WITHOUT_CHARACTER,
      ...WITHOUT_HOTELS,
      ...LONG_GAME,
      ...QUIET_LIFE,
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
    ['vide', JSON.stringify({ state: {}, version: 9 })],
    ['sans les prix des actifs', JSON.stringify({ state: { game: { month: 5, cash: 10 } }, version: 9 })],
    ['ancienne et incomplète', JSON.stringify({ state: { game: { month: 5, cash: 10 } }, version: 1 })],
    ['d’une version future', JSON.stringify({ state: { game: VERSION_3_GAME }, version: 99 })],
    ['de version 4 sans journal', JSON.stringify({ state: { game: VERSION_3_GAME }, version: 4 })],
    ['de version 5 sans hôtels', JSON.stringify({ state: { game: VERSION_4_GAME }, version: 5 })],
    ['de version 6 sans hôtels', JSON.stringify({ state: { game: VERSION_4_GAME }, version: 6 })],
    ['de version 7 sans comptes', JSON.stringify({ state: { game: VERSION_6_GAME }, version: 7 })],
    ['de version 9 sans épargne', JSON.stringify({ ...VERSION_8_SAVE, version: 9 })],
    [
      'de version 8 sans vie privée',
      JSON.stringify({ state: { game: { ...VERSION_6_GAME, ...LONG_GAME } }, version: 8 }),
    ],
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
