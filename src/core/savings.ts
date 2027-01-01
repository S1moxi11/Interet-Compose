import type { ActionResult, GameData, GameState } from '../types';
import { fail, isPositiveAmount, succeed } from './common';
import { findAsset, GAME_DATA } from './gameData';
import { recordFlow } from './ledger';
import { getPurchaseError } from './unlocks';

// Livrets : versements, sous un plafond, et retraits à tout moment.

export function depositToSavings(
  state: GameState,
  assetId: string,
  amount: number,
  data: GameData = GAME_DATA,
): ActionResult {
  const asset = findAsset(data, assetId, 'savings');
  const error = getPurchaseError(state, asset, amount);
  if (error || !asset) {
    return fail(error ?? 'unknown-asset');
  }
  const balance = (state.savings[assetId] ?? 0) + amount;
  if (balance > asset.depositCap) {
    return fail('deposit-cap-exceeded');
  }
  const next = {
    ...state,
    cash: state.cash - amount,
    savings: { ...state.savings, [assetId]: balance },
  };
  return succeed(recordFlow(next, assetId, -amount));
}

export function withdrawFromSavings(
  state: GameState,
  assetId: string,
  amount: number,
): ActionResult {
  if (state.status === 'bankrupt') {
    return fail('game-over');
  }
  if (!isPositiveAmount(amount)) {
    return fail('invalid-amount');
  }
  const balance = state.savings[assetId] ?? 0;
  if (amount > balance) {
    return fail('insufficient-holdings');
  }
  const next = {
    ...state,
    cash: state.cash + amount,
    savings: { ...state.savings, [assetId]: balance - amount },
  };
  return succeed(recordFlow(next, assetId, amount));
}
