import { create } from 'zustand';
import {
  createJSONStorage,
  persist,
  type PersistStorage,
  type StorageValue,
} from 'zustand/middleware';
import { makeCareerMove } from '../core/career';
import { nameHotel, requireById } from '../core/common';
import {
  advanceMonth,
  advanceToNextNews,
  buyProperty,
  createInitialState,
  sellBusiness,
  sellProperty,
  startBusiness,
} from '../core/engine';
import {
  chooseEventOption,
  getEventHotels,
  getEventScene,
  tellEvent,
} from '../core/events';
import { GAME_DATA } from '../core/gameData';
import { makePrivateMove } from '../core/lifeActions';
import { depositToSavings, withdrawFromSavings } from '../core/savings';
import { buySecurity, sellSecurity } from '../core/securities';
import type {
  ActionError,
  ActionResult,
  BusinessCommitment,
  EventChoiceResult,
  EventOutcome,
  GameState,
  NewPlayer,
  Scene,
} from '../types';
import { isUsableSave, SAVE_VERSION, upgradeSave } from './saves';

export const SAVE_KEY = 'interet-compose-save';

/** Une avance rapide ne dépasse jamais un an. */
const FAST_FORWARD_MONTHS = 12;

/** Résultat du dernier choix ou de la dernière démarche, à raconter au joueur. */
export interface ResolvedEvent {
  title: string;
  scene: Scene;
  outcome: EventOutcome;
  /** Partie juste avant le choix, pour afficher les montants réellement appliqués. */
  before: GameState;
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
  startGame: (player: NewPlayer) => void;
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
  /** Tente une démarche de la vie privée, comme parler mariage. */
  pursuePrivateMove: Command<[moveId: string]>;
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

type SavedGame = Pick<GameStore, 'game'>;

/**
 * Stockage du navigateur. Une partie d'une autre version y est écrasée dès sa lecture, qu'elle ait
 * pu être convertie ou non : l'original est donc d'abord copié tel quel, à côté.
 */
function createSaveStorage(): PersistStorage<SavedGame> | undefined {
  const storage = createJSONStorage<SavedGame>(() => localStorage);
  return (
    storage && {
      ...storage,
      getItem: (name) => {
        const text = localStorage.getItem(name);
        const saved: StorageValue<SavedGame> | null = text === null ? null : JSON.parse(text);
        if (text !== null && saved?.state?.game && saved.version !== SAVE_VERSION) {
          localStorage.setItem(`${name}-v${saved.version}`, text);
        }
        return saved;
      },
    }
  );
}

/** Titre et visuel de ce que le joueur vient de décider. */
type Story = Pick<ResolvedEvent, 'title' | 'scene'>;

const tellMove = (moves: { id: string; name: string; scene: Scene }[], moveId: string): Story => {
  const { name, scene } = requireById(moves, moveId);
  return { title: name, scene };
};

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
      /** Joue un choix au résultat incertain, et garde son issue pour la raconter au joueur. */
      const resolve = (
        action: (game: GameState) => EventChoiceResult,
        getStory: (game: GameState) => Story,
      ): ActionError | null => {
        const { game } = get();
        if (!game) {
          return 'game-over';
        }
        const result = action(game);
        if (!result.ok) {
          return result.error;
        }
        const hotels = getEventHotels(game, game.pendingEventHotelIds);
        const { outcome } = result;
        set({
          game: result.state,
          resolvedEvent: {
            ...getStory(game),
            outcome: { ...outcome, text: nameHotel(outcome.text, hotels) },
            before: game,
          },
        });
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
        chooseOption: (choiceId) =>
          resolve(
            (game) => chooseEventOption(game, choiceId),
            (game) => {
              const event = requireById(GAME_DATA.events, game.pendingEventId ?? '');
              return { title: tellEvent(event.title, game), scene: getEventScene(event) };
            },
          ),
        pursueCareer: (moveId) =>
          resolve(
            (game) => makeCareerMove(game, moveId),
            () => tellMove(GAME_DATA.careers.moves, moveId),
          ),
        pursuePrivateMove: (moveId) =>
          resolve(
            (game) => makePrivateMove(game, moveId),
            () => tellMove(GAME_DATA.privateLife.moves, moveId),
          ),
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
      storage: createSaveStorage(),
      partialize: ({ game }) => ({ game }),
      migrate: (saved, version) => {
        const { game } = (saved ?? {}) as Partial<SavedGame>;
        return { game: (game?.market && upgradeSave(game, version)) ?? null };
      },
      merge: (saved, current) => {
        const game = (saved as { game?: Partial<GameState> | null } | undefined)?.game;
        return isUsableSave(game) ? { ...current, game } : current;
      },
    },
  ),
);
