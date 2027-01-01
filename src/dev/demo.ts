import { getCareerOptions, makeCareerMove } from '../core/career';
import { getDefaultAppearance } from '../core/character';
import { advanceMonth, createInitialState } from '../core/engine';
import { chooseEventOption, getAvailableChoices } from '../core/events';
import { GAME_DATA } from '../core/gameData';
import { getStarterBudget } from '../core/hotelActions';
import { depositToSavings } from '../core/savings';
import { buySecurity, sellSecurity } from '../core/securities';
import { getMonthlyExpenses } from '../core/wealth';
import { useGameStore } from '../store/gameStore';
import type { ActionResult, GameState, UnlockLevel } from '../types';

// Partie d'essai, réservée au développement : http://localhost:5173/?demo reprend la partie
// d'essai, ?demo=new en recommence une. Elle a sa propre sauvegarde : la vraie n'est jamais touchée.

const DEMO_SAVE_KEY = 'interet-compose-demo';
/** Graine choisie pour avoir de quoi fonder un groupe en une dizaine d'années. */
const SEED = 211;
const HOTEL_LEVEL: UnlockLevel = 5;
const ETF_ID = 'world-etf';
const SAVINGS_ID = 'regulated-savings';
/** En dessous, le joueur d'essai se repose : il ne tente plus rien pour sa carrière. */
const TIRED_MORALE = 50;

/** Garde l'état précédent si une décision est refusée. */
const apply = (state: GameState, result: ActionResult): GameState =>
  result.ok ? result.state : state;

/** Vend les ETF pour fonder le groupe ; le livret reste en réserve. */
const sellAllEtf = (state: GameState): GameState =>
  apply(state, sellSecurity(state, ETF_ID, state.holdings[ETF_ID]?.units ?? 0));

/** Vrai quand les hôtels sont ouverts et que le joueur peut payer l'apport conseillé. */
const isReady = (state: GameState): boolean =>
  state.unlockedLevel >= HOTEL_LEVEL && sellAllEtf(state).cash >= getStarterBudget(state);

/** Demande une augmentation, change d'employeur ou se forme, dès que c'est possible. */
function boostCareer(state: GameState): GameState {
  if (state.morale < TIRED_MORALE) return state;
  return getCareerOptions(state)
    .filter(({ monthsLeft }) => monthsLeft === 0)
    .reduce((next, { move }) => apply(next, makeCareerMove(next, move.id)), state);
}

/** Une vie prudente, jouée d'avance jusqu'au premier hôtel : du livret, puis des ETF. */
function createDemoGame(): GameState {
  let state = createInitialState(SEED, {
    firstName: 'Camille',
    profileId: GAME_DATA.profiles[1].id,
    goalId: 'hotel-empire',
    appearance: getDefaultAppearance(),
  });
  while (!isReady(state) && state.status === 'playing') {
    if (state.pendingEventId) {
      const choices = getAvailableChoices(state);
      state = apply(state, chooseEventOption(state, choices[choices.length - 1].id));
    }
    state = boostCareer(state);
    const spare = state.cash - getMonthlyExpenses(state);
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
