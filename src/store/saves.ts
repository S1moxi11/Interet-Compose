import { advanceMonth } from '../core/engine';
import { getRemainingBalance } from '../core/finance';
import { GAME_DATA, requireOnlyAsset } from '../core/gameData';
import { isValidAppearance } from '../core/character';
import { sum } from '../core/common';
import { createLedger } from '../core/ledger';
import { createRandom } from '../core/market';
import { createPrivateLife } from '../core/privateLife';
import { getAssetValues, getNetWorth } from '../core/wealth';
import type {
  ActiveLoan,
  AutoInvestPlan,
  Character,
  GameState,
  HotelBuilding,
  HotelLoan,
  Player,
  PrivateLife,
} from '../types';
import { addPrivateLife } from './privateLifeUpgrade';

// Forme des sauvegardes : conversion des anciennes, contrôles, export et import en fichier.

/** Version 1 → 2 : ajoute les entreprises et le prix des actifs apparus depuis. */
function addLevelFour(game: GameState): GameState {
  const initialPrices = Object.fromEntries(
    GAME_DATA.assets.flatMap((asset) =>
      'initialPrice' in asset ? [[asset.id, asset.initialPrice]] : [],
    ),
  );
  return {
    ...game,
    market: { ...game.market, prices: { ...initialPrices, ...game.market.prices } },
    businesses: [],
    nextBusinessNumber: 1,
    lastReport: game.lastReport && {
      ...game.lastReport,
      businessProfit: 0,
      failedBusinesses: [],
    },
  };
}

/** Version 2 → 3 : les mois passés sont perdus, les courbes partent d'aujourd'hui. */
const addHistory = (game: GameState): GameState => ({ ...game, history: [] });

/** Version 3 → 4 : ces parties n'ont pas de personnage. Toutes avaient commencé salariées, à 22 ans. */
const addCharacter = (game: GameState): GameState => ({
  ...game,
  player: null,
  startAge: 22,
  workStatus: 'employee',
  journal: [],
});

/** Version 4 → 5 : ajoute les hôtels et leur propre suite de hasard, sans toucher aux autres. */
const addHotels = (game: GameState): GameState => ({
  ...game,
  randomStates: {
    ...game.randomStates,
    hotels: Math.floor(createRandom(game.randomStates.life).next() * 2 ** 32),
  },
  hotelGroup: null,
  pendingEventHotelIds: [],
});

/** Version 5 → 6 : les crédits des hôtels suivent le taux du marché. La mensualité, elle, ne change pas. */
const addVariableRates = (game: GameState): GameState => {
  const { hotelGroup } = game;
  const { marketRate } = GAME_DATA.hotels.rules.loan;
  const convert = (loan: unknown): HotelLoan | null => {
    if (!loan) {
      return null;
    }
    const { terms, monthsPaid } = loan as ActiveLoan;
    return {
      balance: getRemainingBalance(terms, monthsPaid),
      monthsLeft: terms.durationMonths - monthsPaid,
      margin: terms.annualRate - marketRate,
    };
  };
  return {
    ...game,
    hotelGroup: hotelGroup && {
      ...hotelGroup,
      marketRate,
      hotels: hotelGroup.hotels.map((hotel) => ({ ...hotel, loan: convert(hotel.loan) })),
    },
  };
};

/**
 * Version 6 → 7 : suites d'événements, marché du travail, PEA, temps consacré à l'entreprise,
 * et comptes du bilan de retraite, qui commencent aujourd'hui.
 */
function addLongGame(game: GameState): GameState {
  const { month, baseSalary } = game;
  const { priceLevel } = game.market;
  const next: Omit<GameState, 'ledger'> = {
    ...game,
    scheduledEvents: [],
    // Une hausse durable encore attendue compte aussi pour le marché du travail.
    scheduledEffects: game.scheduledEffects.map((scheduled) => {
      const { salaryRate, durationMonths } = scheduled.effect;
      return salaryRate && durationMonths === undefined
        ? { ...scheduled, effect: { ...scheduled.effect, skillRate: salaryRate } }
        : scheduled;
    }),
    marketSalary: baseSalary / priceLevel,
    careerHistory: {},
    pea: null,
    capitalLosses: [],
    businesses: game.businesses.map((business) => ({ ...business, commitment: 'side' })),
    retirementReport: null,
  };
  // Personne ne possédait encore son logement : n'importe quelle vie de locataire donne ce patrimoine.
  const tenant = { ...next, privateLife: createPrivateLife({ homeId: 'studio', carId: null }) };
  return {
    ...next,
    ledger: createLedger({ month, priceLevel }, getNetWorth(tenant), getAssetValues(tenant)),
  };
}

/**
 * Version 8 → 9 : placement automatique, et épargne du joueur séparée de ses gains. Les anciens
 * comptes ne connaissaient les versements qu'en euros du premier mois : on part de leur valeur
 * d'aujourd'hui. Ce que l'inflation a pris au compte courant n'en est pas un.
 */
function addAutoInvest(game: GameState): GameState {
  const { ledger, lastReport, market } = game;
  const checking = requireOnlyAsset(GAME_DATA, 'checking');
  const flows = Object.entries(ledger.flows)
    .filter(([assetId]) => assetId !== checking.id)
    .map(([, amount]) => amount);
  return {
    ...game,
    autoInvest: null,
    lastReport: lastReport && { ...lastReport, autoInvested: null },
    ledger: { ...ledger, invested: 0 - sum(flows) * market.priceLevel },
  };
}

/** Conversions à enchaîner : la première s'applique aux sauvegardes de version 1. */
const UPGRADES = [
  addLevelFour,
  addHistory,
  addCharacter,
  addHotels,
  addVariableRates,
  addLongGame,
  addPrivateLife,
  addAutoInvest,
];

/** À augmenter quand GameState change de forme, en ajoutant une étape à UPGRADES. */
export const SAVE_VERSION = 9;

/** Convertit une ancienne sauvegarde ; renvoie undefined si sa version est inconnue. */
export function upgradeSave(game: GameState, version: number): GameState | undefined {
  if (!Number.isInteger(version) || version < 1 || version > UPGRADES.length) {
    return undefined;
  }
  return UPGRADES.slice(version - 1).reduce((current, upgrade) => upgrade(current), game);
}

/** Un personnage doit correspondre à un profil et à un objectif existants. */
const isUsablePlayer = (player: Player | null | undefined): boolean =>
  player === null ||
  (typeof player?.firstName === 'string' &&
    GAME_DATA.profiles.some(({ id }) => id === player.profileId) &&
    GAME_DATA.goals.some(({ id }) => id === player.goalId));

/** Un hôtel dont la ville, le style ou un équipement a disparu du jeu serait injouable. */
const isUsableHotel = ({ destinationId, stars, styleId, amenityIds }: HotelBuilding): boolean => {
  const { destinations, categories, styles, amenities } = GAME_DATA.hotels;
  return (
    destinations.some(({ id }) => id === destinationId) &&
    categories.some((category) => category.stars === stars) &&
    styles.some(({ id }) => id === styleId) &&
    amenityIds.every((amenityId) => amenities.some(({ id }) => id === amenityId))
  );
};

const isUsableGroup = (group: GameState['hotelGroup'] | undefined): boolean =>
  group === null ||
  (Array.isArray(group?.hotels) &&
    Array.isArray(group.listings) &&
    [...group.hotels, ...group.listings].every(isUsableHotel));

/** Un logement, une voiture ou un train de vie disparu du jeu rendrait les dépenses incalculables. */
const isUsableLife = (life: PrivateLife | undefined): boolean => {
  const { homes, cars, lifestyles, couple } = GAME_DATA.privateLife;
  return (
    life !== undefined &&
    life.love in couple.morale &&
    Array.isArray(life.children) &&
    life.children.every(({ birthMonth }) => Number.isInteger(birthMonth)) &&
    homes.some(({ id }) => id === life.home?.homeId) &&
    (life.car === null || cars.some(({ id }) => id === life.car?.carId)) &&
    lifestyles.some(({ id }) => id === life.lifestyleId)
  );
};

/** Un placement automatique vers un actif disparu du jeu bloquerait le mois suivant. */
const isUsablePlan = (plan: AutoInvestPlan | null | undefined): boolean =>
  plan === null ||
  (Number.isFinite(plan?.reserveMonths) &&
    GAME_DATA.assets.some(({ id }) => id === plan?.assetId));

const isUsableCharacter = (character: Character | undefined): boolean => {
  const { appearance, ownedItemIds, worn } = character ?? {};
  const isKnown = (itemId: string) => GAME_DATA.wardrobe.items.some(({ id }) => id === itemId);
  return (
    (appearance === null || (appearance !== undefined && isValidAppearance(appearance))) &&
    Array.isArray(ownedItemIds) &&
    ownedItemIds.every(isKnown) &&
    Boolean(worn?.outfit) &&
    Object.values(worn ?? {}).every((itemId) => itemId === null || isKnown(itemId))
  );
};

/** Une sauvegarde abîmée, ou faite avec d'autres actifs, bloquerait le moteur. */
export function isUsableSave(game: Partial<GameState> | null | undefined): game is GameState {
  return (
    Number.isInteger(game?.month) &&
    Number.isFinite(game?.cash) &&
    Array.isArray(game?.businesses) &&
    Array.isArray(game?.history) &&
    Array.isArray(game?.journal) &&
    Array.isArray(game?.pendingEventHotelIds) &&
    Array.isArray(game?.scheduledEvents) &&
    Number.isFinite(game?.marketSalary) &&
    Number.isFinite(game?.ledger?.passive.savings) &&
    Number.isFinite(game?.ledger?.invested) &&
    isUsablePlan(game?.autoInvest) &&
    isUsablePlayer(game?.player) &&
    isUsableLife(game?.privateLife) &&
    isUsableCharacter(game?.character) &&
    isUsableGroup(game?.hotelGroup) &&
    GAME_DATA.assets.every(
      (asset) =>
        !('initialPrice' in asset) || Number.isFinite(game?.market?.prices?.[asset.id]),
    )
  );
}

// ---------------------------------------------------------------------------
// Export et import
// ---------------------------------------------------------------------------

/** Pourquoi un fichier est refusé. */
export type ImportError = 'not-a-save' | 'newer-version' | 'damaged-save';

export type ImportResult = { ok: true; game: GameState } | { ok: false; error: ImportError };

/** Contenu du fichier d'export : le même que dans le navigateur. */
export const serializeSave = (game: GameState): string =>
  JSON.stringify({ state: { game }, version: SAVE_VERSION });

/** Essai à blanc : un mois de plus doit passer, avec des comptes justes. */
function isPlayable(game: GameState): boolean {
  const { pendingEventId } = game;
  if (pendingEventId !== null && !GAME_DATA.events.some(({ id }) => id === pendingEventId)) {
    return false;
  }
  const next = advanceMonth({ ...game, pendingEventId: null, status: 'playing' });
  return next.ok && Number.isFinite(getNetWorth(game)) && Number.isFinite(getNetWorth(next.state));
}

/** Lit un fichier d'export, d'une version récente ou ancienne du jeu, sans rien remplacer. */
export function parseSave(text: string): ImportResult {
  let saved: { state?: { game?: GameState }; version?: number } | null;
  try {
    saved = JSON.parse(text);
  } catch {
    return { ok: false, error: 'not-a-save' };
  }
  const { version } = saved ?? {};
  const game = saved?.state?.game;
  if (typeof version !== 'number' || !game?.market) {
    return { ok: false, error: 'not-a-save' };
  }
  if (version > SAVE_VERSION) {
    return { ok: false, error: 'newer-version' };
  }
  try {
    const current = version === SAVE_VERSION ? game : upgradeSave(game, version);
    if (isUsableSave(current) && isPlayable(current)) {
      return { ok: true, game: current };
    }
  } catch {
    // Un fichier incomplet peut faire échouer une conversion ou l'essai : il est abîmé.
  }
  return { ok: false, error: 'damaged-save' };
}
