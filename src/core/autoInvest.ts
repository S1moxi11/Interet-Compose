import type {
  ActionResult,
  AutoInvestPlan,
  AutoInvestTarget,
  GameData,
  GameState,
  MonthlyReport,
} from '../types';
import { clamp, fail, succeed } from './common';
import { findAsset, GAME_DATA, requireOnlyAsset } from './gameData';
import { depositToSavings } from './savings';
import { buyInPea, buySecurity } from './securities';
import { isAssetUnlocked } from './unlocks';
import { getLivingCost, getPlayerMetrics } from './wealth';

// Placement automatique : chaque mois, l'argent au-delà d'une réserve part sur un seul placement.

const isSameTarget = (a: AutoInvestTarget, b: AutoInvestTarget): boolean =>
  a.assetId === b.assetId && a.isInPea === b.isInPea;

/** Placements que le joueur peut alimenter sans y penser, à son niveau. */
export const getAutoInvestTargets = (
  { unlockedLevel, pea }: GameState,
  data: GameData = GAME_DATA,
): AutoInvestTarget[] =>
  data.assets.flatMap((asset) => {
    if (
      (asset.kind !== 'savings' && asset.kind !== 'security') ||
      !isAssetUnlocked(asset, unlockedLevel)
    ) {
      return [];
    }
    const target = { assetId: asset.id, isInPea: false };
    return pea && asset.kind === 'security' && asset.isListed
      ? [{ ...target, isInPea: true }, target]
      : [target];
  });

/**
 * Le choix d'un joueur prudent, comme celui du portefeuille témoin : d'abord quelques mois de
 * dépenses sur le livret, puis un placement diversifié, dans le PEA s'il est ouvert.
 */
export function suggestAutoInvestTarget(
  state: GameState,
  data: GameData = GAME_DATA,
): AutoInvestTarget {
  const { savingsAssetId, securityAssetId, reserveMonths } = data.retirement.passive;
  const security = getAutoInvestTargets(state, data).find(
    ({ assetId }) => assetId === securityAssetId,
  );
  return security && getPlayerMetrics(state, data).emergencyFundMonths >= reserveMonths
    ? security
    : { assetId: savingsAssetId, isInPea: false };
}

/** Ce que le placement accepte encore : le livret et le PEA ont un plafond de versement. */
function getRoom(
  { savings, pea }: GameState,
  { assetId, isInPea }: AutoInvestTarget,
  data: GameData,
): number {
  if (isInPea) {
    return pea ? requireOnlyAsset(data, 'pea').depositCap - pea.deposits : 0;
  }
  const account = findAsset(data, assetId, 'savings');
  return account ? account.depositCap - (savings[assetId] ?? 0) : Infinity;
}

export interface AutoInvestQuote {
  /** Argent qui reste sur le compte courant. */
  reserve: number;
  /** Versements que le placement accepte encore ; Infinity s'il n'a pas de plafond. */
  room: number;
  /** Ce qui partira quand le mois passera. */
  amount: number;
  /** Vrai si ce placement n'accepte plus rien : plafond atteint, ou PEA fermé. */
  isBlocked: boolean;
}

/** Ce que ferait ce placement automatique aujourd'hui. Les virements se font en euros entiers. */
export function getAutoInvestQuote(
  state: GameState,
  plan: AutoInvestPlan,
  data: GameData = GAME_DATA,
): AutoInvestQuote {
  const reserve = plan.reserveMonths * getLivingCost(state, data);
  const room = Math.max(0, getRoom(state, plan, data));
  return {
    reserve,
    room,
    amount: Math.floor(clamp(state.cash - reserve, 0, room)),
    isBlocked: room < 1,
  };
}

/** Vrai si le placement automatique attend que le joueur lui trouve une autre destination. */
export const isAutoInvestBlocked = (state: GameState, data: GameData = GAME_DATA): boolean =>
  state.autoInvest !== null && getAutoInvestQuote(state, state.autoInvest, data).isBlocked;

/** Met en place le placement automatique, le change, ou l'arrête avec `null`. */
export function setAutoInvest(
  state: GameState,
  plan: AutoInvestPlan | null,
  data: GameData = GAME_DATA,
): ActionResult {
  if (state.status === 'bankrupt') {
    return fail('game-over');
  }
  if (!plan) {
    return succeed({ ...state, autoInvest: null });
  }
  if (!getAutoInvestTargets(state, data).some((target) => isSameTarget(target, plan))) {
    return fail('locked-asset');
  }
  if (!data.wealth.autoInvest.reserveChoices.includes(plan.reserveMonths)) {
    return fail('unknown-option');
  }
  return succeed({ ...state, autoInvest: plan });
}

/** Achète dans le PEA avec l'argent du compte. Celui qui attendait dans le plan part d'abord. */
function investInPea(
  state: GameState,
  assetId: string,
  amount: number,
  data: GameData,
): ActionResult {
  const waiting = state.pea?.cash ?? 0;
  const reinvested = waiting > 0 ? buyInPea(state, assetId, waiting, data) : succeed(state);
  return reinvested.ok ? buyInPea(reinvested.state, assetId, amount, data) : reinvested;
}

/** Place l'argent en trop, juste avant que le mois passe. Sans rien à placer, rien ne change. */
export function runAutoInvest(
  state: GameState,
  data: GameData,
): { state: GameState; transfer: MonthlyReport['autoInvested'] } {
  const plan = state.autoInvest;
  const amount = plan ? getAutoInvestQuote(state, plan, data).amount : 0;
  if (!plan || amount === 0) {
    return { state, transfer: null };
  }
  const { assetId, isInPea } = plan;
  const invest = isInPea
    ? investInPea
    : findAsset(data, assetId, 'savings')
      ? depositToSavings
      : buySecurity;
  const result = invest(state, assetId, amount, data);
  return result.ok
    ? { state: result.state, transfer: { assetId, isInPea, amount } }
    : { state, transfer: null };
}
