import type { GameData, GameState, RetirementReport } from '../types';
import { remember, sum } from './common';
import { GAME_DATA } from './gameData';
import { getPassiveNetWorth } from './ledger';
import { getHomeEquity } from './privateLife';
import { getAssetValues, getMonthlyExpenses, getNetWorth } from './wealth';

// Bilan de retraite : une photo de toute la partie, que le joueur garde en continuant à jouer.

/** En dessous d'un euro, un actif n'a rien rapporté ni coûté : inutile d'en parler. */
const MIN_GAIN = 1;

/** Fait le bilan de la partie, en euros d'aujourd'hui. */
export function buildRetirementReport(
  state: GameState,
  data: GameData = GAME_DATA,
): RetirementReport {
  const { ledger, market } = state;
  const { priceLevel } = market;
  const values = getAssetValues(state, data);
  const assetIds = [...new Set([...Object.keys(values), ...Object.keys(ledger.flows)])];
  return {
    month: state.month,
    startMonth: ledger.startMonth,
    netWorth: getNetWorth(state, data),
    homeEquity: getHomeEquity(state, data),
    monthlyExpenses: getMonthlyExpenses(state, data),
    gains: assetIds
      .map((assetId) => ({
        assetId,
        amount: (values[assetId] ?? 0) + (ledger.flows[assetId] ?? 0) * priceLevel,
      }))
      .filter(({ amount }) => Math.abs(amount) >= MIN_GAIN)
      .sort((a, b) => b.amount - a.amount),
    workIncome: ledger.workIncome * priceLevel,
    taxes: ledger.taxes * priceLevel,
    fees: ledger.fees * priceLevel,
    loanInterest: ledger.loanInterest * priceLevel,
    passiveNetWorth: getPassiveNetWorth(
      ledger.passive,
      market.prices[data.retirement.passive.securityAssetId],
    ),
  };
}

/** Ce que le joueur a mis de côté lui-même : son patrimoine moins ce que ses placements ont gagné. */
export const getOwnSavings = ({ netWorth, gains }: RetirementReport): number =>
  netWorth - sum(gains.map(({ amount }) => amount));

/** Ce que les placements peuvent verser chaque mois sans s'épuiser, selon la « règle des 4 % ». */
export const getSustainableIncome = (
  { netWorth, homeEquity }: Pick<RetirementReport, 'netWorth' | 'homeEquity'>,
  data: GameData = GAME_DATA,
): number => (Math.max(0, netWorth - homeEquity) * data.retirement.withdrawalRate) / 12;

/** Fige le bilan le mois des 65 ans. La partie continue ensuite comme avant. */
export function celebrateRetirement(state: GameState, data: GameData): GameState {
  const { startAge, month, ledger, retirementReport } = state;
  const { age, minMonths } = data.retirement;
  const isTooEarly = startAge * 12 + month < age * 12 || month - ledger.startMonth < minMonths;
  if (retirementReport || isTooEarly) {
    return state;
  }
  const report = buildRetirementReport(state, data);
  return remember(
    { ...state, retirementReport: report },
    { kind: 'retirement', netWorth: report.netWorth, passiveNetWorth: report.passiveNetWorth },
  );
}
