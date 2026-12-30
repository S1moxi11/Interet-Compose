import type {
  ActionError,
  ActionResult,
  GameData,
  GameState,
  Holding,
  Pea,
  SecurityAsset,
} from '../types';
import { fail, isPositiveAmount, remember, succeed } from './common';
import { offsetCapitalGain } from './finance';
import { findAsset, GAME_DATA, requireOnlyAsset } from './gameData';
import { recordFlow } from './ledger';
import { getPurchaseError, isAssetUnlocked } from './unlocks';
import {
  getMonthsToPeaMaturity,
  getPeaProceeds,
  getPeaValue,
  getSecurityProceeds,
  isMajor,
  MAJOR_PURCHASE,
  MAJOR_SALE,
} from './wealth';

// Titres du joueur : achats et ventes sur un compte-titres ou dans un PEA.

const NO_HOLDING: Holding = { units: 0, costBasis: 0 };

/** Ajoute les parts achetées pour `amount` euros, frais de courtage compris. */
function addUnits(
  holding: Holding = NO_HOLDING,
  asset: SecurityAsset,
  amount: number,
  price: number,
): Holding {
  const boughtUnits = (amount * (1 - asset.transactionFeeRate)) / price;
  return { units: holding.units + boughtUnits, costBasis: holding.costBasis + amount };
}

/** Retire `units` parts et leur prix d'achat ; la ligne disparaît avec la dernière part. */
function removeUnits(
  holdings: Record<string, Holding>,
  assetId: string,
  units: number,
): Record<string, Holding> {
  const { [assetId]: holding, ...others } = holdings;
  const unitsLeft = holding.units - units;
  return unitsLeft > 0
    ? {
        ...others,
        [assetId]: {
          units: unitsLeft,
          costBasis: holding.costBasis - holding.costBasis * (units / holding.units),
        },
      }
    : others;
}

/** Note au journal un premier achat, ou un achat qui pèse lourd. */
function rememberPurchase(
  before: GameState,
  after: GameState,
  assetId: string,
  amount: number,
  data: GameData,
): GameState {
  const isFirst = !before.journal.some(
    (entry) => entry.kind === 'purchase' && entry.assetId === assetId,
  );
  const owned = before.holdings[assetId] ?? before.pea?.holdings[assetId];
  return (isFirst && !owned) || isMajor(amount, before, data, MAJOR_PURCHASE)
    ? remember(after, { kind: 'purchase', assetId, amount, borrowed: 0 })
    : after;
}

// ---------------------------------------------------------------------------
// Compte-titres
// ---------------------------------------------------------------------------

/** Achète pour `amount` euros de titres, frais de courtage compris. */
export function buySecurity(
  state: GameState,
  assetId: string,
  amount: number,
  data: GameData = GAME_DATA,
): ActionResult {
  const asset = findAsset(data, assetId, 'security');
  const error = getPurchaseError(state, asset, amount);
  if (error || !asset) {
    return fail(error ?? 'unknown-asset');
  }
  const holding = addUnits(state.holdings[assetId], asset, amount, state.market.prices[assetId]);
  const next = recordFlow(
    { ...state, cash: state.cash - amount, holdings: { ...state.holdings, [assetId]: holding } },
    assetId,
    -amount,
    { fees: amount * asset.transactionFeeRate },
  );
  return succeed(rememberPurchase(state, next, assetId, amount, data));
}

/** Vérifications communes à toute vente de titres. */
function getSaleError(
  state: GameState,
  asset: SecurityAsset | undefined,
  units: number,
  holding: Holding | undefined,
): ActionError | null {
  if (state.status === 'bankrupt') return 'game-over';
  if (!asset) return 'unknown-asset';
  if (!isPositiveAmount(units)) return 'invalid-amount';
  if (!holding || units > holding.units) return 'insufficient-holdings';
  return null;
}

/** Vend `units` parts ; l'impôt sur la plus-value est prélevé à ce moment-là. */
export function sellSecurity(
  state: GameState,
  assetId: string,
  units: number,
  data: GameData = GAME_DATA,
): ActionResult {
  const asset = findAsset(data, assetId, 'security');
  const holding = state.holdings[assetId];
  const error = getSaleError(state, asset, units, holding);
  if (error || !asset) {
    return fail(error ?? 'unknown-asset');
  }
  const price = state.market.prices[assetId];
  const { net, fees, tax, soldCostBasis, capitalLosses } = getSecurityProceeds(
    asset,
    holding,
    units,
    price,
    state.capitalLosses,
    state.month,
  );
  const next = recordFlow(
    {
      ...state,
      cash: state.cash + net,
      holdings: removeUnits(state.holdings, assetId, units),
      capitalLosses,
    },
    assetId,
    net,
    { fees, taxes: tax },
  );
  const gain = net - soldCostBasis;
  return succeed(
    isMajor(gain, state, data, MAJOR_SALE) ? remember(next, { kind: 'sale', assetId, gain }) : next,
  );
}

// ---------------------------------------------------------------------------
// PEA
// ---------------------------------------------------------------------------

/** Ouvre un PEA, vide : ses cinq ans se comptent à partir d'aujourd'hui. */
export function openPea(state: GameState, data: GameData = GAME_DATA): ActionResult {
  if (state.status === 'bankrupt') return fail('game-over');
  if (!isAssetUnlocked(requireOnlyAsset(data, 'pea'), state.unlockedLevel)) {
    return fail('locked-asset');
  }
  if (state.pea) return fail('pea-exists');
  const pea: Pea = {
    openedMonth: state.month,
    deposits: 0,
    costBasis: 0,
    cash: 0,
    holdings: {},
  };
  return succeed(remember({ ...state, pea }, { kind: 'pea-opened' }));
}

/**
 * Achète des titres cotés dans le PEA. L'argent qui y attend sert d'abord ;
 * le reste est un versement depuis le compte courant, limité par le plafond du plan.
 */
export function buyInPea(
  state: GameState,
  assetId: string,
  amount: number,
  data: GameData = GAME_DATA,
): ActionResult {
  const { pea } = state;
  if (state.status === 'bankrupt') return fail('game-over');
  if (!pea) return fail('no-pea');
  const asset = findAsset(data, assetId, 'security');
  if (!asset) return fail('unknown-asset');
  if (!isAssetUnlocked(asset, state.unlockedLevel)) return fail('locked-asset');
  if (!asset.isListed) return fail('not-listed');
  if (!isPositiveAmount(amount)) return fail('invalid-amount');
  const deposit = Math.max(0, amount - pea.cash);
  if (deposit > state.cash) return fail('insufficient-funds');
  const plan = requireOnlyAsset(data, 'pea');
  if (pea.deposits + deposit > plan.depositCap) return fail('deposit-cap-exceeded');

  const holding = addUnits(pea.holdings[assetId], asset, amount, state.market.prices[assetId]);
  const next = recordFlow(
    {
      ...state,
      cash: state.cash - deposit,
      pea: {
        ...pea,
        deposits: pea.deposits + deposit,
        costBasis: pea.costBasis + deposit,
        cash: pea.cash + deposit - amount,
        holdings: { ...pea.holdings, [assetId]: holding },
      },
    },
    plan.id,
    -deposit,
    { fees: amount * asset.transactionFeeRate },
  );
  return succeed(rememberPurchase(state, next, assetId, amount, data));
}

/** Vend des titres du PEA sans impôt : l'argent reste dans le plan, prêt à être réinvesti. */
export function sellInPea(
  state: GameState,
  assetId: string,
  units: number,
  data: GameData = GAME_DATA,
): ActionResult {
  const { pea } = state;
  if (!pea) return fail('no-pea');
  const asset = findAsset(data, assetId, 'security');
  const error = getSaleError(state, asset, units, pea.holdings[assetId]);
  if (error || !asset) {
    return fail(error ?? 'unknown-asset');
  }
  const value = units * state.market.prices[assetId];
  const fees = value * asset.transactionFeeRate;
  return succeed(
    recordFlow(
      {
        ...state,
        pea: {
          ...pea,
          cash: pea.cash + value - fees,
          holdings: removeUnits(pea.holdings, assetId, units),
        },
      },
      requireOnlyAsset(data, 'pea').id,
      0,
      { fees },
    ),
  );
}

/** Fait sortir `amount` euros du plan ; `closes` le ferme pour de bon. */
function takeOutOfPea(
  state: GameState,
  pea: Pea,
  amount: number,
  closes: boolean,
  data: GameData,
): GameState {
  const { net, fees, tax, pea: remaining, capitalLosses } = getPeaProceeds(pea, amount, state, data);
  const { id: assetId } = requireOnlyAsset(data, 'pea');
  const gain = net - (pea.costBasis - remaining.costBasis);
  const next = recordFlow(
    {
      ...state,
      cash: state.cash + net,
      pea: closes ? null : remaining,
      // Fermé à perte, tout plan donne une moins-value à déduire, même après cinq ans.
      capitalLosses:
        closes && gain < 0
          ? offsetCapitalGain(gain, state.capitalLosses, state.month).losses
          : capitalLosses,
    },
    assetId,
    net,
    { fees, taxes: tax },
  );
  return isMajor(gain, state, data, MAJOR_SALE)
    ? remember(next, { kind: 'sale', assetId, gain })
    : next;
}

/** Retire de l'argent d'un PEA de plus de cinq ans, qui reste ouvert. */
export function withdrawFromPea(
  state: GameState,
  amount: number,
  data: GameData = GAME_DATA,
): ActionResult {
  const { pea } = state;
  if (state.status === 'bankrupt') return fail('game-over');
  if (!pea) return fail('no-pea');
  if (getMonthsToPeaMaturity(pea, state.month, data) > 0) return fail('pea-too-young');
  if (!isPositiveAmount(amount)) return fail('invalid-amount');
  if (amount > getPeaValue(pea, state.market.prices)) return fail('insufficient-holdings');
  return succeed(takeOutOfPea(state, pea, amount, false, data));
}

/** Ferme le PEA : tout est vendu. Avant cinq ans, le gain est imposé comme sur un compte-titres. */
export function closePea(state: GameState, data: GameData = GAME_DATA): ActionResult {
  const { pea } = state;
  if (state.status === 'bankrupt') return fail('game-over');
  if (!pea) return fail('no-pea');
  return succeed(takeOutOfPea(state, pea, getPeaValue(pea, state.market.prices), true, data));
}
