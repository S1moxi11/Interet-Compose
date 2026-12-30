import type {
  ActionError,
  Business,
  CareerMove,
  EventChoiceResult,
  EventOutcome,
  GameData,
  GameState,
} from '../types';
import { getPlan, isLaunching } from './business';
import { clamp, fail, getAge, getMarketGap, getMarketSalary, pickWeighted } from './common';
import { triggerEffects } from './events';
import { annualToMonthlyRate } from './finance';
import { GAME_DATA, requireAsset } from './gameData';
import { recordLifeCash } from './ledger';
import { createRandom } from './market';

// Revenus du travail. Un salaire ne suit pas les prix tout seul : le joueur le compare
// à ce que paie le marché, puis tente une démarche pour combler l'écart.

/** Sans événement, le moral revient lentement vers ce niveau. */
const MORALE_BASELINE = 60;
/** Au-delà de cet écart avec le marché, les chances ne varient plus. */
const MAX_CHANCE_GAP = 0.3;

/** Part de son travail que le joueur assure en ce moment : une maladie ou un congé la réduisent. */
export const getWorkCapacity = ({ modifiers }: GameState): number =>
  modifiers.reduce((capacity, { salaryRate }) => capacity * (1 + salaryRate), 1);

/** Ce que l'entreprise du joueur lui laisse de son salaire, et le moral qu'elle lui donne. */
function getBusinessLife(
  { businesses }: GameState,
  data: GameData,
): { salaryShare: number; moraleBaseline: number } {
  const [business] = businesses;
  if (!business) {
    return { salaryShare: 1, moraleBaseline: MORALE_BASELINE };
  }
  const asset = requireAsset(data, business.assetId, 'business');
  const { launchSalaryShare, salaryShare, launchMorale, morale } = getPlan(business, asset);
  return isLaunching(business, asset)
    ? { salaryShare: launchSalaryShare, moraleBaseline: launchMorale }
    : { salaryShare, moraleBaseline: morale };
}

export const getMoraleBaseline = (state: GameState, data: GameData): number =>
  getBusinessLife(state, data).moraleBaseline;

/** Part de son salaire que le joueur touche : son entreprise peut lui prendre du temps de travail. */
export const getSalaryShare = (state: GameState, data: GameData = GAME_DATA): number =>
  getBusinessLife(state, data).salaryShare;

/**
 * Revenus du travail attendus le mois prochain, avant impôt et variations temporaires comprises.
 * Pour un indépendant, c'est une moyenne : le montant réel est tiré au sort chaque mois.
 */
export const getMonthlySalary = (state: GameState, data: GameData = GAME_DATA): number =>
  state.baseSalary * getWorkCapacity(state) * getSalaryShare(state, data);

// ---------------------------------------------------------------------------
// Marché du travail
// ---------------------------------------------------------------------------

/** Un mois d'expérience de plus. Les études n'en donnent pas. */
export function gainExperience(state: GameState, data: GameData): number {
  const { annualGrowth, untilAge } = data.careers.experience;
  const isLearning =
    state.workStatus !== 'student' && getAge(state.month, state.startAge) < untilAge;
  return isLearning
    ? state.marketSalary * (1 + annualToMonthlyRate(annualGrowth))
    : state.marketSalary;
}

/** Salaire que retrouverait le joueur en fermant son entreprise : un peu sous le prix du marché. */
export const getComebackSalary = (state: GameState, data: GameData): number =>
  getMarketSalary(state) * data.careers.comeback.salaryShare;

/** Fin d'une entreprise à plein temps : quelques mois de recherche, puis l'ancien métier. */
export function returnToWork(
  state: GameState,
  { formerWorkStatus }: Business,
  data: GameData,
): GameState {
  if (!formerWorkStatus) {
    return state;
  }
  const { searchMonths, searchIncomeShare } = data.careers.comeback;
  return {
    ...state,
    workStatus: formerWorkStatus,
    baseSalary: getComebackSalary(state, data),
    modifiers: [
      ...state.modifiers,
      {
        lastMonth: state.month + searchMonths,
        salaryRate: searchIncomeShare - 1,
        monthlyExpenses: 0,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Démarches
// ---------------------------------------------------------------------------

/** Démarche ouverte au joueur, avec tout ce qu'il doit savoir avant de se décider. */
export interface CareerOption {
  move: CareerMove;
  /** Mois d'attente avant la prochaine tentative ; 0 = possible maintenant. */
  monthsLeft: number;
  cost: number;
  chance: number;
  /** Hausse de revenus en cas de réussite ; 0 si la démarche n'en donne pas tout de suite. */
  raise: number;
}

function getChance(move: CareerMove, state: GameState, data: GameData): number {
  if (!move.raise) {
    return move.chance;
  }
  const { perGapPoint, perMoralePoint, phases, min, max } = data.careers.chances;
  const gapPoints = 100 * clamp(getMarketGap(state), -MAX_CHANCE_GAP, MAX_CHANCE_GAP);
  return clamp(
    move.chance +
      gapPoints * perGapPoint +
      (state.morale - MORALE_BASELINE) * perMoralePoint +
      phases[state.market.phase],
    min,
    max,
  );
}

const describeOption = (move: CareerMove, state: GameState, data: GameData): CareerOption => {
  const lastTry = state.careerHistory[move.id];
  const firstMonth =
    lastTry === undefined ? move.firstMonth : Math.max(move.firstMonth, lastTry + move.cooldownMonths);
  const { raise } = move;
  return {
    move,
    monthsLeft: Math.max(0, firstMonth - state.month),
    cost: (move.cost ?? 0) * state.market.priceLevel,
    chance: getChance(move, state, data),
    raise: raise
      ? clamp(getMarketGap(state) * raise.catchUp + raise.bonus, raise.min, raise.max)
      : 0,
  };
};

/** Démarches qui correspondent au métier actuel du joueur. */
export const getCareerOptions = (state: GameState, data: GameData = GAME_DATA): CareerOption[] =>
  data.careers.moves
    .filter(({ workStatuses }) => workStatuses.includes(state.workStatus))
    .map((move) => describeOption(move, state, data));

function getMoveError(state: GameState, option: CareerOption | undefined): ActionError | null {
  if (state.status === 'bankrupt') return 'game-over';
  if (!option) return 'unknown-option';
  if (option.monthsLeft > 0) return 'too-soon';
  if (option.cost > Math.max(0, state.cash)) return 'insufficient-funds';
  return null;
}

/** Tente une démarche. L'issue se raconte comme celle d'un événement. */
export function makeCareerMove(
  state: GameState,
  moveId: string,
  data: GameData = GAME_DATA,
): EventChoiceResult {
  const option = getCareerOptions(state, data).find(({ move }) => move.id === moveId);
  const error = getMoveError(state, option);
  if (error || !option) {
    return fail(error ?? 'unknown-option');
  }
  const { move, cost, chance, raise } = option;
  const random = createRandom(state.randomStates.life);
  const isSuccess = random.next() < chance;
  const drawn = pickWeighted(
    isSuccess ? move.successes : move.failures,
    ({ probability }) => probability,
    random,
  );
  const outcome: EventOutcome = {
    ...drawn,
    effects: [
      ...(move.cost ? [{ cash: -move.cost }] : []),
      ...(isSuccess && raise > 0 ? [{ salaryRate: raise }] : []),
      ...drawn.effects,
    ],
  };
  const tried = [move.id, ...(isSuccess ? (move.postpones ?? []) : [])];
  const next = triggerEffects(
    {
      ...state,
      randomStates: { ...state.randomStates, life: random.getState() },
      careerHistory: {
        ...state.careerHistory,
        ...Object.fromEntries(tried.map((id) => [id, state.month])),
      },
      ledger: recordLifeCash(state.ledger, -cost),
    },
    outcome.effects,
    [],
    data,
  );
  return { ok: true, state: next, outcome };
}
