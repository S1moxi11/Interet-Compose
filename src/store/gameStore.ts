import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  advanceMonth,
  buyProperty,
  buySecurity,
  chooseEventOption,
  createInitialState,
  depositToSavings,
  GAME_DATA,
  sellProperty,
  sellSecurity,
  withdrawFromSavings,
} from '../core/engine';
import type { ActionError, ActionResult, EventOutcome, GameState } from '../types';

export const SAVE_KEY = 'interet-compose-save';

/** À augmenter quand GameState change de forme : les anciennes sauvegardes sont alors ignorées. */
const SAVE_VERSION = 1;

/** Résultat du dernier choix, à raconter au joueur. */
export interface ResolvedEvent {
  title: string;
  outcome: EventOutcome;
  /** Niveau des prix au moment du choix, pour afficher les montants réellement appliqués. */
  priceLevel: number;
}

/** Chaque action renvoie null si elle a réussi, sinon la raison du refus. */
type Command<Args extends unknown[] = []> = (...args: Args) => ActionError | null;

interface GameStore {
  game: GameState;
  resolvedEvent: ResolvedEvent | null;
  restart: () => void;
  dismissResolvedEvent: () => void;
  nextMonth: Command;
  chooseOption: Command<[choiceId: string]>;
  deposit: Command<[assetId: string, amount: number]>;
  withdraw: Command<[assetId: string, amount: number]>;
  buyUnits: Command<[assetId: string, amount: number]>;
  sellUnits: Command<[assetId: string, units: number]>;
  purchaseProperty: Command<
    [assetId: string, plan: { downPayment: number; durationMonths: number }]
  >;
  resellProperty: Command<[propertyId: string]>;
}

// Le hasard non contrôlé s'arrête ici : le moteur ne reçoit que la graine.
const createNewGame = (): GameState => createInitialState(Math.floor(Math.random() * 2 ** 32));

/** Une sauvegarde abîmée, ou faite avec d'autres actifs, bloquerait le moteur. */
function isUsableSave(game: Partial<GameState> | undefined): game is GameState {
  return (
    Number.isInteger(game?.month) &&
    Number.isFinite(game?.cash) &&
    GAME_DATA.assets.every(
      (asset) =>
        asset.kind === 'checking' ||
        asset.kind === 'savings' ||
        Number.isFinite(game?.market?.prices?.[asset.id]),
    )
  );
}

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => {
      const run = (action: (game: GameState) => ActionResult): ActionError | null => {
        const result = action(get().game);
        if (!result.ok) {
          return result.error;
        }
        set({ game: result.state });
        return null;
      };

      return {
        game: createNewGame(),
        resolvedEvent: null,

        restart: () => set({ game: createNewGame(), resolvedEvent: null }),
        dismissResolvedEvent: () => set({ resolvedEvent: null }),

        nextMonth: () => run(advanceMonth),
        chooseOption: (choiceId) => {
          const { game } = get();
          const result = chooseEventOption(game, choiceId);
          if (!result.ok) {
            return result.error;
          }
          const event = GAME_DATA.events.find(({ id }) => id === game.pendingEventId);
          set({
            game: result.state,
            resolvedEvent: {
              title: event?.title ?? '',
              outcome: result.outcome,
              priceLevel: game.market.priceLevel,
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
      };
    },
    {
      // persist écrit dans localStorage à chaque changement d'état.
      name: SAVE_KEY,
      version: SAVE_VERSION,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ game }) => ({ game }),
      merge: (saved, current) => {
        const game = (saved as { game?: Partial<GameState> } | undefined)?.game;
        return isUsableSave(game) ? { ...current, game } : current;
      },
    },
  ),
);
