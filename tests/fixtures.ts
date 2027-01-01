import { createInitialState } from '../src/core/engine';
import { GAME_DATA } from '../src/core/gameData';
import type { RandomGenerator } from '../src/core/market';
import type {
  ActionFailure,
  BusinessAsset,
  BusinessPlan,
  GameData,
  GameState,
  HomeModel,
  Hotel,
  HotelGroup,
  HotelListing,
  HotelLoan,
  NewPlayer,
  StartingProfile,
} from '../src/types';

/** Logement gratuit : les dépenses d'un joueur de test sont exactement celles de son quotidien. */
const FREE_HOME: HomeModel = {
  id: 'free-home',
  name: 'Test',
  description: 'Test',
  tenure: 'tenant',
  building: 'flat',
  capacity: 2,
  monthlyRent: 0,
  morale: 0,
};

/** Salarié sans bonus ni malus : les autres tests ne dépendent pas de l'équilibrage des profils. */
const PLAIN_PROFILE: StartingProfile = {
  id: 'plain',
  name: 'Test',
  age: 22,
  description: 'Test',
  workStatus: 'employee',
  cash: 1_500,
  monthlyIncome: 1_800,
  monthlyExpenses: 1_300,
  morale: 60,
  homeId: FREE_HOME.id,
  carId: null,
  outfitId: 'white-tee',
  bonus: 'Aucun',
  malus: 'Aucun',
  effects: [],
};

export const PLAYER: NewPlayer = {
  firstName: 'Camille',
  profileId: PLAIN_PROFILE.id,
  goalId: 'security',
  appearance: {
    silhouetteId: 'neutral',
    skinId: 'olive',
    hairStyleId: 'short',
    hairColorId: 'brown',
    eyeColorId: 'brown',
    beardId: 'none',
    glassesId: 'none',
  },
};

/**
 * Mêmes actifs que le jeu, sans événement aléatoire ni somme ronde à fêter : rien n'interrompt un
 * test par hasard. `effects` sont les effets de départ.
 */
export const quietDataWith = (profile: Partial<StartingProfile> = {}): GameData => ({
  ...GAME_DATA,
  events: [],
  wealth: { ...GAME_DATA.wealth, milestones: [] },
  profiles: [{ ...PLAIN_PROFILE, ...profile }],
  privateLife: {
    ...GAME_DATA.privateLife,
    homes: [FREE_HOME, ...GAME_DATA.privateLife.homes],
  },
});

export const quietData = quietDataWith();

/** Mêmes données, avec d'autres règles pour l'entreprise, quel que soit le temps qu'on y passe. */
export const withBusinessPlan = (
  plan: Partial<BusinessPlan>,
  rules: Partial<BusinessAsset> = {},
): GameData => ({
  ...quietData,
  assets: GAME_DATA.assets.map((asset) =>
    asset.kind === 'business'
      ? {
          ...asset,
          ...rules,
          commitments: {
            side: { ...asset.commitments.side, ...plan },
            'full-time': { ...asset.commitments['full-time'], ...plan },
          },
        }
      : asset,
  ),
});

/** Résultat d'une action qui doit réussir. */
export function unwrap<T extends { ok: true }>(result: T | ActionFailure): T {
  if (!result.ok) {
    throw new Error(`Unexpected failure: ${result.error}`);
  }
  return result as T;
}

export const pick = <T>(items: readonly T[], random: RandomGenerator): T =>
  items[Math.floor(random.next() * items.length)];
export const chance = (probability: number, random: RandomGenerator): boolean =>
  random.next() < probability;

export const refusal = (error: ActionFailure['error']): ActionFailure => ({ ok: false, error });

/** Vérifie qu'aucun nombre n'est NaN, infini ou -0. */
export function expectCleanNumbers(value: unknown, path = 'state'): void {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Object.is(value, -0)) {
      throw new Error(`${path} = ${Object.is(value, -0) ? '-0' : value}`);
    }
  } else if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      expectCleanNumbers(child, `${path}.${key}`);
    }
  }
}

/** Trois étoiles ordinaire à Lyon ; chaque test ne précise que ce qui l'intéresse. */
export const createTestHotel = (overrides: Partial<Hotel> = {}): Hotel => ({
  id: 'hotel-1',
  name: 'Hôtel Canut',
  destinationId: 'lyon',
  stars: 3,
  rooms: 20,
  maxRooms: 30,
  styleId: 'classic',
  amenityIds: [],
  condition: 0.8,
  rating: 7.8,
  laurels: 0,
  policies: GAME_DATA.hotels.rules.standardPolicies,
  project: null,
  demandBoosts: [],
  openingMonth: 0,
  costBasis: 1_000_000,
  bookValue: 1_000_000,
  loan: null,
  recentMonths: [],
  ...overrides,
});

/** Crédit à 4,5 % une année ordinaire : 3 % de taux du marché et 1,5 % de marge. */
export const createTestLoan = (balance: number, monthsLeft = 240): HotelLoan => ({
  balance,
  monthsLeft,
  margin: 0.015,
});

/** Le même hôtel, à vendre au prix juste par un vendeur honnête. */
export const createTestListing = (overrides: Partial<HotelListing> = {}): HotelListing => ({
  id: 'hotel-7',
  name: 'Le Quai Rambert',
  destinationId: 'lyon',
  stars: 3,
  rooms: 20,
  maxRooms: 30,
  styleId: 'design',
  amenityIds: ['bar'],
  condition: 0.6,
  rating: 7.5,
  sellerId: 'retirement',
  price: 700_000,
  claimedCondition: 0.6,
  isAudited: false,
  negotiation: null,
  listedMonth: 0,
  lastMonth: 200,
  ...overrides,
});

export const createTestGroup = (overrides: Partial<HotelGroup> = {}): HotelGroup => ({
  name: 'Maison Camille',
  foundedMonth: 0,
  cash: 200_000,
  shareholderLoan: 100_000,
  hotels: [createTestHotel()],
  listings: [],
  nextHotelNumber: 10,
  talentIds: [],
  tourismIndex: 1,
  marketRate: GAME_DATA.hotels.rules.loan.marketRate,
  trends: {},
  bestRank: 12,
  currentYear: { revenue: 0, operatingProfit: 0, taxableProfit: 0 },
  carriedLoss: 0,
  monthsOverLimit: 0,
  lastReport: null,
  history: [],
  years: [],
  ...overrides,
});

/** Joueur au niveau 7, à la tête du groupe donné. */
export const createOwner = (
  group: Partial<HotelGroup> = {},
  overrides: Partial<GameState> = {},
): GameState => ({
  ...createInitialState(123, PLAYER, quietData),
  cash: 50_000,
  unlockedLevel: 7,
  journal: [],
  hotelGroup: createTestGroup(group),
  ...overrides,
});
