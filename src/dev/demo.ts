import {
  advanceMonth,
  buySecurity,
  chooseEventOption,
  createInitialState,
  depositToSavings,
  GAME_DATA,
  getAvailableChoices,
  sellSecurity,
} from '../core/engine';
import { getStarterBudget } from '../core/hotelActions';
import { useGameStore } from '../store/gameStore';
import type { ActionResult, GameState, UnlockLevel } from '../types';

// Partie d'essai, réservée au développement : http://localhost:5173/?demo reprend la partie
// d'essai, ?demo=new en recommence une. Elle a sa propre sauvegarde : la vraie n'est jamais touchée.

const DEMO_SAVE_KEY = 'interet-compose-demo';
/** Graine choisie pour avoir de quoi fonder un groupe en une dizaine d'années. */
const SEED = 202;
const HOTEL_LEVEL: UnlockLevel = 5;
const ETF_ID = 'world-etf';
const SAVINGS_ID = 'regulated-savings';

/** Garde l'état précédent si une décision est refusée. */
const apply = (state: GameState, result: ActionResult): GameState =>
  result.ok ? result.state : state;

/** Vend les ETF pour fonder le groupe ; le livret reste en réserve. */
const sellAllEtf = (state: GameState): GameState =>
  apply(state, sellSecurity(state, ETF_ID, state.holdings[ETF_ID]?.units ?? 0));

/** Vrai quand les hôtels sont ouverts et que le joueur peut payer l'apport conseillé. */
const isReady = (state: GameState): boolean =>
  state.unlockedLevel >= HOTEL_LEVEL && sellAllEtf(state).cash >= getStarterBudget(state);

/** Une vie prudente, jouée d'avance jusqu'au premier hôtel : du livret, puis des ETF. */
function createDemoGame(): GameState {
  let state = createInitialState(SEED, {
    firstName: 'Camille',
    avatarId: 'compass',
    profileId: GAME_DATA.profiles[1].id,
    goalId: 'hotel-empire',
  });
  while (!isReady(state) && state.status === 'playing') {
    if (state.pendingEventId) {
      const choices = getAvailableChoices(state);
      state = apply(state, chooseEventOption(state, choices[choices.length - 1].id));
    }
    const spare = state.cash - state.baseExpenses;
    if (spare > 0) {
      const saved = depositToSavings(state, SAVINGS_ID, spare);
      state = apply(state, saved.ok ? saved : buySecurity(state, ETF_ID, spare));
    }
    state = apply(state, advanceMonth(state));
  }
  return sellAllEtf(state);
}

/** Remplace la partie affichée par la partie d'essai. */
export function openDemo(mode: string): void {
  useGameStore.persist.setOptions({ name: DEMO_SAVE_KEY });
  if (mode === 'new' || !localStorage.getItem(DEMO_SAVE_KEY)) {
    useGameStore.setState({ game: createDemoGame() });
  } else {
    void useGameStore.persist.rehydrate();
  }
}
