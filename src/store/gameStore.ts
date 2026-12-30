import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { makeCareerMove } from '../core/career';
import { nameHotel } from '../core/common';
import {
  advanceMonth,
  advanceToNextNews,
  buyProperty,
  createInitialState,
  depositToSavings,
  sellBusiness,
  sellProperty,
  startBusiness,
  withdrawFromSavings,
} from '../core/engine';
import { chooseEventOption, getEventHotels, getEventNightValue } from '../core/events';
import { GAME_DATA } from '../core/gameData';
import { buySecurity, sellSecurity } from '../core/securities';
import type {
  ActionError,
  ActionResult,
  BusinessCommitment,
  EventOutcome,
  GameState,
  Player,
} from '../types';
import { isUsableSave, SAVE_VERSION, upgradeSave } from './saves';

export const SAVE_KEY = 'interet-compose-save';

/** Une avance rapide ne dépasse jamais un an. */
const FAST_FORWARD_MONTHS = 12;

/** Résultat du dernier choix ou de la dernière démarche, à raconter au joueur. */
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
  /** Change dès qu'une autre partie s'ouvre, neuve ou importée : l'écran repart alors de zéro. */
  sessionNumber: number;
  resolvedEvent: ResolvedEvent | null;
  /** Commence une partie, qui remplace celle en cours. */
  startGame: (player: Player) => void;
  /** Remplace la partie en cours par une partie déjà vérifiée. */
  importGame: (game: GameState) => void;
  dismissResolvedEvent: () => void;
  /** Joue n'importe quelle décision du moteur, par exemple celles du groupe hôtelier. */
  act: Command<[action: (game: GameState) => ActionResult]>;
  nextMonth: Command;
  /** Avance jusqu'à la prochaine nouvelle. */
  skipMonths: Command;
  chooseOption: Command<[choiceId: string]>;
  /** Tente une démarche professionnelle, comme demander une augmentation. */
  pursueCareer: Command<[moveId: string]>;
  deposit: Command<[assetId: string, amount: number]>;
  withdraw: Command<[assetId: string, amount: number]>;
  buyUnits: Command<[assetId: string, amount: number]>;
  sellUnits: Command<[assetId: string, units: number]>;
  purchaseProperty: Command<
    [assetId: string, plan: { downPayment: number; durationMonths: number }]
  >;
  resellProperty: Command<[propertyId: string]>;
  createBusiness: Command<[assetId: string, commitment: BusinessCommitment]>;
  resellBusiness: Command<[businessId: string]>;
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
      const open = (game: GameState) =>
        set({ game, resolvedEvent: null, sessionNumber: get().sessionNumber + 1 });

      return {
        game: null,
        sessionNumber: 0,
        resolvedEvent: null,

        startGame: (player) => {
          // Le hasard non contrôlé s'arrête ici : le moteur ne reçoit que la graine.
          const seed = Math.floor(Math.random() * 2 ** 32);
          open(createInitialState(seed, player));
        },
        importGame: open,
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
        pursueCareer: (moveId) => {
          const { game } = get();
          if (!game) {
            return 'game-over';
          }
          const result = makeCareerMove(game, moveId);
          if (!result.ok) {
            return result.error;
          }
          const move = GAME_DATA.careers.moves.find(({ id }) => id === moveId);
          set({
            game: result.state,
            resolvedEvent: {
              title: move?.name ?? '',
              outcome: result.outcome,
              priceLevel: game.market.priceLevel,
              nightValue: 0,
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
        createBusiness: (assetId, commitment) =>
          run((game) => startBusiness(game, assetId, commitment)),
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
