import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { nameHotel } from '../core/common';
import { getRemainingBalance } from '../core/finance';
import {
  advanceMonth,
  advanceToNextNews,
  buyProperty,
  buySecurity,
  chooseEventOption,
  createInitialState,
  depositToSavings,
  GAME_DATA,
  getEventHotels,
  getEventNightValue,
  sellBusiness,
  sellProperty,
  sellSecurity,
  startBusiness,
  withdrawFromSavings,
} from '../core/engine';
import { createRandom } from '../core/market';
import type {
  ActionError,
  ActionResult,
  ActiveLoan,
  EventOutcome,
  GameState,
  HotelBuilding,
  HotelLoan,
  Player,
} from '../types';

export const SAVE_KEY = 'interet-compose-save';

/** Une avance rapide ne dépasse jamais un an. */
const FAST_FORWARD_MONTHS = 12;

/** Résultat du dernier choix, à raconter au joueur. */
export interface ResolvedEvent {
  title: string;
  outcome: EventOutcome;
  /** Prix au moment du choix, pour afficher les montants réellement appliqués. */
  priceLevel: number;
  nightValue: number;
}

/** Chaque action renvoie null si elle a réussi, sinon la raison du refus. */
type Command<Args extends unknown[] = []> = (...args: Args) => ActionError | null;

interface GameStore {
  /** null tant que le joueur n'a pas créé son personnage. */
  game: GameState | null;
  resolvedEvent: ResolvedEvent | null;
  /** Commence une partie, qui remplace celle en cours. */
  startGame: (player: Player) => void;
  dismissResolvedEvent: () => void;
  /** Joue n'importe quelle décision du moteur, par exemple celles du groupe hôtelier. */
  act: Command<[action: (game: GameState) => ActionResult]>;
  nextMonth: Command;
  /** Avance jusqu'à la prochaine nouvelle. */
  skipMonths: Command;
  chooseOption: Command<[choiceId: string]>;
  deposit: Command<[assetId: string, amount: number]>;
  withdraw: Command<[assetId: string, amount: number]>;
  buyUnits: Command<[assetId: string, amount: number]>;
  sellUnits: Command<[assetId: string, units: number]>;
  purchaseProperty: Command<
    [assetId: string, plan: { downPayment: number; durationMonths: number }]
  >;
  resellProperty: Command<[propertyId: string]>;
  createBusiness: Command<[assetId: string]>;
  resellBusiness: Command<[businessId: string]>;
}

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

/** Conversions à enchaîner : la première s'applique aux sauvegardes de version 1. */
const UPGRADES = [addLevelFour, addHistory, addCharacter, addHotels, addVariableRates];

/** À augmenter quand GameState change de forme, en ajoutant une étape à UPGRADES. */
const SAVE_VERSION = 6;

/** Convertit une ancienne sauvegarde ; renvoie undefined si sa version est inconnue. */
function upgradeSave(game: GameState, version: number): GameState | undefined {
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

/** Une sauvegarde abîmée, ou faite avec d'autres actifs, bloquerait le moteur. */
function isUsableSave(game: Partial<GameState> | null | undefined): game is GameState {
  return (
    Number.isInteger(game?.month) &&
    Number.isFinite(game?.cash) &&
    Array.isArray(game?.businesses) &&
    Array.isArray(game?.history) &&
    Array.isArray(game?.journal) &&
    Array.isArray(game?.pendingEventHotelIds) &&
    isUsablePlayer(game?.player) &&
    isUsableGroup(game?.hotelGroup) &&
    GAME_DATA.assets.every(
      (asset) =>
        !('initialPrice' in asset) || Number.isFinite(game?.market?.prices?.[asset.id]),
    )
  );
}

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => {
      const run = (action: (game: GameState) => ActionResult): ActionError | null => {
        const { game } = get();
        if (!game) {
          return 'game-over';
        }
        const result = action(game);
        if (!result.ok) {
          return result.error;
        }
        set({ game: result.state });
        return null;
      };

      return {
        game: null,
        resolvedEvent: null,

        startGame: (player) => {
          // Le hasard non contrôlé s'arrête ici : le moteur ne reçoit que la graine.
          const seed = Math.floor(Math.random() * 2 ** 32);
          set({ game: createInitialState(seed, player), resolvedEvent: null });
        },
        dismissResolvedEvent: () => set({ resolvedEvent: null }),

        act: run,
        nextMonth: () => run(advanceMonth),
        skipMonths: () => run((game) => advanceToNextNews(game, FAST_FORWARD_MONTHS)),
        chooseOption: (choiceId) => {
          const { game } = get();
          if (!game) {
            return 'game-over';
          }
          const result = chooseEventOption(game, choiceId);
          if (!result.ok) {
            return result.error;
          }
          const event = GAME_DATA.events.find(({ id }) => id === game.pendingEventId);
          const hotels = getEventHotels(game, game.pendingEventHotelIds);
          const { outcome } = result;
          set({
            game: result.state,
            resolvedEvent: {
              title: event?.title ?? '',
              outcome: { ...outcome, text: nameHotel(outcome.text, hotels) },
              priceLevel: game.market.priceLevel,
              nightValue: getEventNightValue(game),
            },
          });
          return null;
        },
        deposit: (assetId, amount) => run((game) => depositToSavings(game, assetId, amount)),
        withdraw: (assetId, amount) => run((game) => withdrawFromSavings(game, assetId, amount)),
        buyUnits: (assetId, amount) => run((game) => buySecurity(game, assetId, amount)),
        sellUnits: (assetId, units) => run((game) => sellSecurity(game, assetId, units)),
        purchaseProperty: (assetId, plan) => run((game) => buyProperty(game, assetId, plan)),
        resellProperty: (propertyId) => run((game) => sellProperty(game, propertyId)),
        createBusiness: (assetId) => run((game) => startBusiness(game, assetId)),
        resellBusiness: (businessId) => run((game) => sellBusiness(game, businessId)),
      };
    },
    {
      // persist écrit dans localStorage à chaque changement d'état.
      name: SAVE_KEY,
      version: SAVE_VERSION,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ game }) => ({ game }),
      migrate: (saved, version) => {
        const { game } = (saved ?? {}) as { game?: GameState };
        return { game: game?.market && upgradeSave(game, version) };
      },
      merge: (saved, current) => {
        const game = (saved as { game?: Partial<GameState> | null } | undefined)?.game;
        return isUsableSave(game) ? { ...current, game } : current;
      },
    },
  ),
);
