import type { GameData, GameState, Ledger, PassivePortfolio } from '../types';
import { sum } from './common';
import { calculateMonthlyTax, compoundFutureValue } from './finance';
import { requireAsset, requireOnlyAsset } from './gameData';
import { getMonthlyExpenses, getSecurityProceeds } from './wealth';

// Comptes de toute la partie : ils nourrissent la courbe du patrimoine et le bilan de retraite.

/**
 * Ouvre les comptes. Dans une partie déjà commencée, tout ce que possède le joueur (`assetValues`)
 * compte comme acheté aujourd'hui : on ne mesure que la suite.
 */
export const createLedger = (
  { month, priceLevel }: { month: number; priceLevel: number },
  netWorth: number,
  assetValues: Record<string, number> = {},
): Ledger => ({
  startMonth: month,
  flows: Object.fromEntries(
    Object.entries(assetValues).map(([assetId, value]) => [assetId, 0 - value / priceLevel]),
  ),
  invested: sum(Object.values(assetValues)),
  workIncome: 0,
  taxes: 0,
  fees: 0,
  loanInterest: 0,
  passive: { savings: netWorth, security: { units: 0, costBasis: 0 } },
});

/** Note l'argent reçu d'un actif, ou versé s'il est négatif, avec les frais et l'impôt déjà déduits. */
export function recordFlow(
  state: GameState,
  assetId: string,
  received: number,
  { fees = 0, taxes = 0 }: { fees?: number; taxes?: number } = {},
): GameState {
  const { ledger, market } = state;
  return {
    ...state,
    ledger: {
      ...ledger,
      flows: {
        ...ledger.flows,
        [assetId]: (ledger.flows[assetId] ?? 0) + received / market.priceLevel,
      },
      invested: ledger.invested - received,
      fees: ledger.fees + fees / market.priceLevel,
      taxes: ledger.taxes + taxes / market.priceLevel,
    },
  };
}

/** Le portefeuille témoin vit les mêmes événements que le joueur : mêmes gains, mêmes dépenses. */
export const recordLifeCash = (ledger: Ledger, amount: number): Ledger => ({
  ...ledger,
  passive: { ...ledger.passive, savings: ledger.passive.savings + amount },
});

/**
 * Un mois du portefeuille témoin : l'argent du mois va sur le livret jusqu'à la réserve prévue,
 * puis sur l'ETF. Il n'en vend que si le livret est vide.
 */
export function advancePassive(
  { savings, security }: PassivePortfolio,
  { income, expenses, month, price }: PassiveMonth,
  data: GameData,
): PassivePortfolio {
  const { savingsAssetId, securityAssetId, reserveMonths } = data.retirement.passive;
  const { annualRate, depositCap } = requireAsset(data, savingsAssetId, 'savings');
  const asset = requireAsset(data, securityAssetId, 'security');
  const interest = savings > 0 ? compoundFutureValue(savings, annualRate, 1) - savings : 0;
  const balance = savings + interest + income;
  const reserve = Math.min(depositCap, reserveMonths * expenses);

  if (balance > reserve) {
    const amount = balance - reserve;
    return {
      savings: reserve,
      security: {
        units: security.units + (amount * (1 - asset.transactionFeeRate)) / price,
        costBasis: security.costBasis + amount,
      },
    };
  }
  if (balance >= 0 || security.units === 0) {
    return { savings: balance, security };
  }
  // Livret vide : on vend juste assez de parts pour combler le manque, impôt compris.
  const { net } = getSecurityProceeds(asset, security, security.units, price, [], month);
  const soldShare = Math.min(1, -balance / net);
  return {
    savings: balance + net * soldShare,
    security: {
      units: security.units * (1 - soldShare),
      costBasis: security.costBasis * (1 - soldShare),
    },
  };
}

interface PassiveMonth {
  income: number;
  expenses: number;
  month: number;
  price: number;
}

/** Ce que le mois a changé, à noter dans les comptes. */
export interface MonthlyMovements {
  /** Revenus du travail reçus. */
  salary: number;
  /** Les mêmes, si le joueur n'avait pas réduit ou quitté son travail pour une entreprise. */
  jobIncome: number;
  /** Argent des événements du mois. */
  eventCash: number;
  /** Par actif : loyers, bénéfices, charges, mensualités et impôts du mois. */
  assetFlows: Record<string, number>;
  taxes: number;
  overdraftFees: number;
  loanInterest: number;
}

/**
 * Ajoute aux comptes le mois qui vient de se terminer. `after` porte les prix du nouveau mois
 * et l'argent resté sur le compte courant, que l'inflation vient de grignoter.
 */
export function recordMonth(
  before: GameState,
  after: GameState,
  {
    salary,
    jobIncome,
    eventCash,
    assetFlows,
    taxes,
    overdraftFees,
    loanInterest,
  }: MonthlyMovements,
  data: GameData,
): Ledger {
  const { ledger, market } = before;
  // Le témoin mène la même vie, mais il loue toujours son logement.
  const expenses = getMonthlyExpenses(before, data, true);
  const erosion = after.cash * (market.priceLevel / after.market.priceLevel - 1);
  const flows = { ...ledger.flows };
  for (const [assetId, amount] of [
    [requireOnlyAsset(data, 'checking').id, erosion - overdraftFees] as const,
    ...Object.entries(assetFlows),
  ]) {
    flows[assetId] = (flows[assetId] ?? 0) + amount / market.priceLevel;
  }
  return {
    ...ledger,
    flows,
    invested: ledger.invested + overdraftFees - sum(Object.values(assetFlows)),
    workIncome: ledger.workIncome + salary / market.priceLevel,
    taxes: ledger.taxes + taxes / market.priceLevel,
    fees: ledger.fees + overdraftFees / market.priceLevel,
    loanInterest: ledger.loanInterest + loanInterest / market.priceLevel,
    passive: advancePassive(
      ledger.passive,
      {
        income:
          jobIncome - calculateMonthlyTax(jobIncome, 0, market.priceLevel) - expenses + eventCash,
        expenses,
        month: after.month,
        price: after.market.prices[data.retirement.passive.securityAssetId],
      },
      data,
    ),
  };
}

export const getPassiveNetWorth = (
  { savings, security }: PassivePortfolio,
  price: number,
): number => savings + security.units * price;
