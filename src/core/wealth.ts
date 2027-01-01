import type {
  ActiveLoan,
  Business,
  CapitalLoss,
  GameData,
  GameState,
  Holding,
  MonthlySnapshot,
  Pea,
  PlayerMetrics,
  Property,
  SecurityAsset,
} from '../types';
import { getBusinessValue, getExpectedProfit } from './business';
import { sum } from './common';
import {
  calculateCapitalGainsTax,
  calculateDividendTax,
  calculateMonthlyTax,
  getRemainingBalance,
  offsetCapitalGain,
} from './finance';
import { GAME_DATA, requireAsset, requireOnlyAsset } from './gameData';
import { isUnderConstruction } from './hotel';
import {
  countRooms,
  getAverageRating,
  getGroupValue,
  getHotelContext,
  getHotelDebt,
  getOpenedHotels,
  getSaleProceeds,
  getTaxProvision,
  splitWithdrawal,
} from './hotelGroup';
import { getLoanPayments } from './mortgage';
import {
  getChildCost,
  getExpenseBreakdown,
  getHomeEquity,
  getHomeLoanPayment,
  getHomePrice,
} from './privateLife';
import { getMonthlySalary, getWorkCapacity } from './work';

// Ce que possède le joueur : valeurs du moment, sommes à recevoir en cas de vente, chiffres clés.

// ---------------------------------------------------------------------------
// Valeurs
// ---------------------------------------------------------------------------

export const getRemainingDebt = (loan: ActiveLoan | null): number =>
  loan ? getRemainingBalance(loan.terms, loan.monthsPaid) : 0;

const getHoldingsValue = (
  holdings: Record<string, Holding>,
  prices: Record<string, number>,
): number => sum(Object.entries(holdings).map(([assetId, { units }]) => units * prices[assetId]));

/** Valeur d'un PEA : ses titres et l'argent qui y attend. */
export const getPeaValue = (pea: Pea, prices: Record<string, number>): number =>
  pea.cash + getHoldingsValue(pea.holdings, prices);

/** Valeur nette de chaque actif du joueur, crédits déduits, avant frais et impôt de vente. */
export function getAssetValues(
  state: Omit<GameState, 'ledger'>,
  data: GameData = GAME_DATA,
): Record<string, number> {
  const { prices, priceLevel } = state.market;
  const values: Record<string, number> = {};
  const add = (assetId: string, value: number) => {
    values[assetId] = (values[assetId] ?? 0) + value;
  };
  for (const [assetId, balance] of Object.entries(state.savings)) {
    add(assetId, balance);
  }
  for (const [assetId, { units }] of Object.entries(state.holdings)) {
    add(assetId, units * prices[assetId]);
  }
  for (const { assetId, loan } of state.properties) {
    add(assetId, prices[assetId] - getRemainingDebt(loan));
  }
  for (const business of state.businesses) {
    const asset = requireAsset(data, business.assetId, 'business');
    add(business.assetId, getBusinessValue(business, asset));
  }
  if (state.pea) {
    add(requireOnlyAsset(data, 'pea').id, getPeaValue(state.pea, prices));
  }
  if (state.privateLife.home.purchase) {
    add(requireOnlyAsset(data, 'home').id, getHomeEquity(state, data));
  }
  if (state.hotelGroup) {
    const { id } = requireOnlyAsset(data, 'hotelGroup');
    add(id, getGroupValue(state.hotelGroup, priceLevel, data.hotels));
  }
  return values;
}

/** Patrimoine net : tout ce que le joueur possède moins ce qu'il doit, avant impôt de vente. */
export const getNetWorth = (
  state: Omit<GameState, 'ledger'>,
  data: GameData = GAME_DATA,
): number => state.cash + sum(Object.values(getAssetValues(state, data)));

/** Ce que le joueur a mis de côté lui-même : le reste de son patrimoine, ses placements l'ont gagné. */
export const getSavedMoney = ({ cash, ledger }: GameState): number => cash + ledger.invested;

const takeSnapshot = (state: GameState, data: GameData): MonthlySnapshot => ({
  month: state.month,
  netWorth: getNetWorth(state, data),
  saved: getSavedMoney(state),
  prices: state.market.prices,
});

/** Tous les mois connus, suivis de la situation actuelle : le dernier point est toujours à jour. */
export function getHistory(state: GameState, data: GameData = GAME_DATA): MonthlySnapshot[] {
  return [...state.history, takeSnapshot(state, data)];
}

/**
 * Dépenses de vie du mois à venir, variations temporaires comprises. `isRenting` compte un loyer
 * même si le joueur a acheté son logement : c'est la vie que mène le portefeuille témoin.
 */
export function getMonthlyExpenses(
  state: GameState,
  data: GameData = GAME_DATA,
  isRenting?: boolean,
): number {
  return Math.max(0, sum(Object.values(getExpenseBreakdown(state, data, isRenting))));
}

/** Ce que coûte un mois de vie, mensualité du logement comprise : un propriétaire n'a plus de loyer. */
export const getLivingCost = (state: GameState, data: GameData = GAME_DATA): number =>
  getMonthlyExpenses(state, data) + getHomeLoanPayment(state);

/**
 * Ce que laisse un mois ordinaire, sans événement ni surprise : revenus moyens, moins les dépenses,
 * les crédits et l'impôt. Un enfant attendu compte déjà : c'est avant sa naissance qu'on y pense.
 */
export function getMonthlyBalance(state: GameState, data: GameData = GAME_DATA): number {
  const { market, properties, businesses, privateLife } = state;
  const salary = getMonthlySalary(state, data);
  const estates = properties.map(({ assetId }) => requireAsset(data, assetId, 'realEstate'));
  const rent = sum(estates.map((asset) => asset.monthlyRent * (1 - asset.vacancyRate)));
  const charges = sum(estates.map(({ monthlyCharges }) => monthlyCharges));
  const profit = sum(
    businesses.map(
      (business) =>
        getExpectedProfit(business, requireAsset(data, business.assetId, 'business')) *
        (business.commitment === 'full-time' ? getWorkCapacity(state) : 1),
    ),
  );
  return (
    salary +
    (rent - charges) * market.priceLevel +
    profit -
    calculateMonthlyTax(salary, rent * market.priceLevel, market.priceLevel) -
    calculateDividendTax(profit) -
    getLoanPayments(state) -
    getMonthlyExpenses(state, data) -
    (privateLife.expectedBirth === null ? 0 : getChildCost(0, state, data))
  );
}

export function getPlayerMetrics(state: GameState, data: GameData = GAME_DATA): PlayerMetrics {
  const netWorth = getNetWorth(state, data);
  // Au moins 1 €, pour ne jamais diviser par zéro.
  const expenses = Math.max(1, getLivingCost(state, data));
  const hotels = state.hotelGroup ? getOpenedHotels(state.hotelGroup) : [];
  return {
    month: state.month,
    netWorth,
    emergencyFundMonths: sum(Object.values(state.savings)) / expenses,
    // Le logement du joueur l'abrite, mais ne lui verse rien.
    yearsOfExpenses: (netWorth - getHomeEquity(state, data)) / (12 * expenses),
    propertyCount: state.properties.length,
    hotelCount: hotels.length,
    hotelRoomCount: countRooms(hotels),
    hotelRating: getAverageRating(hotels),
  };
}

/** Un achat de titres entre au journal s'il pèse lourd dans le patrimoine (ou si c'est le premier). */
export const MAJOR_PURCHASE = { shareOfNetWorth: 0.25, minAmount: 5_000 };
/** Une vente de titres, si elle fait gagner ou perdre beaucoup. */
export const MAJOR_SALE = { shareOfNetWorth: 0.1, minAmount: 1_000 };

/** Vrai si un montant compte vraiment pour le joueur. */
export function isMajor(
  amount: number,
  state: GameState,
  data: GameData,
  { shareOfNetWorth, minAmount }: { shareOfNetWorth: number; minAmount: number },
): boolean {
  return Math.abs(amount) >= Math.max(minAmount, shareOfNetWorth * getNetWorth(state, data));
}

// ---------------------------------------------------------------------------
// Ventes
// ---------------------------------------------------------------------------

/** Total payé pour tout ce que le joueur possède, et dettes restantes. */
function getCostAndDebt(state: GameState): { cost: number; debt: number } {
  const { purchase } = state.privateLife.home;
  const homes = purchase ? [purchase] : [];
  const owned = [
    ...Object.values(state.holdings),
    ...state.properties,
    ...state.businesses,
    ...homes,
  ];
  return {
    cost: sum(owned.map(({ costBasis }) => costBasis)) + (state.pea?.costBasis ?? 0),
    debt: sum([...state.properties, ...homes].map(({ loan }) => getRemainingDebt(loan))),
  };
}

/**
 * Ce qu'a donné une vente : prix payé à l'époque pour ce qui est vendu, et plus-value
 * (ou perte) après frais et impôt. Renvoie null si rien n'a été vendu entre les deux états.
 */
export function getSaleResult(
  beforeSale: GameState,
  afterSale: GameState,
): { cost: number; gain: number } | null {
  const before = getCostAndDebt(beforeSale);
  const after = getCostAndDebt(afterSale);
  const cost = before.cost - after.cost;
  if (cost <= 0) {
    return null;
  }
  const received = afterSale.cash - beforeSale.cash + (before.debt - after.debt);
  return { cost, gain: received - cost };
}

/** Ce que donne une vente : somme reçue sur le compte, frais et impôt déjà déduits. */
export interface SaleProceeds {
  net: number;
  fees: number;
  tax: number;
}

/**
 * Vente de `units` parts d'un compte-titres. Pour un titre coté, les pertes reportées
 * réduisent le gain imposable, et une perte s'ajoute à celles qui attendent.
 */
export function getSecurityProceeds(
  asset: SecurityAsset,
  holding: Holding,
  units: number,
  price: number,
  capitalLosses: CapitalLoss[],
  month: number,
): SaleProceeds & { soldCostBasis: number; taxableGain: number; capitalLosses: CapitalLoss[] } {
  const fees = units * price * asset.transactionFeeRate;
  const received = units * price - fees;
  const soldCostBasis = holding.costBasis * (units / holding.units);
  const gain = received - soldCostBasis;
  const { taxableGain, losses } = asset.isListed
    ? offsetCapitalGain(gain, capitalLosses, month)
    : { taxableGain: Math.max(0, gain), losses: capitalLosses };
  const tax = calculateCapitalGainsTax(taxableGain, 'security');
  return { net: received - tax, fees, tax, soldCostBasis, taxableGain, capitalLosses: losses };
}

/** Pertes en bourse encore déductibles des prochains gains. */
export const getDeductibleLosses = ({
  capitalLosses,
  month,
}: Pick<GameState, 'capitalLosses' | 'month'>): number =>
  sum(offsetCapitalGain(0, capitalLosses, month).losses.map(({ amount }) => amount));

/** Mois à attendre avant que les retraits du PEA soient permis, et presque pas imposés. */
export const getMonthsToPeaMaturity = (
  pea: Pea,
  month: number,
  data: GameData = GAME_DATA,
): number =>
  Math.max(0, pea.openedMonth + requireOnlyAsset(data, 'pea').maturityMonths - month);

/**
 * Sortie de `amount` euros du PEA, titres vendus à proportion si son argent disponible ne suffit
 * pas. Seule la part de gain est imposée. Avant cinq ans, elle l'est comme sur un compte-titres.
 */
export function getPeaProceeds(
  pea: Pea,
  amount: number,
  state: Pick<GameState, 'market' | 'capitalLosses' | 'month'>,
  data: GameData = GAME_DATA,
): SaleProceeds & { pea: Pea; capitalLosses: CapitalLoss[] } {
  const { prices } = state.market;
  const isMature = getMonthsToPeaMaturity(pea, state.month, data) === 0;
  const value = getPeaValue(pea, prices);
  const fromCash = Math.min(pea.cash, amount);
  const securities = value - pea.cash;
  const soldShare = securities > 0 ? Math.min(1, (amount - fromCash) / securities) : 0;
  const fees =
    soldShare *
    sum(
      Object.entries(pea.holdings).map(
        ([assetId, { units }]) =>
          units * prices[assetId] * requireAsset(data, assetId, 'security').transactionFeeRate,
      ),
    );
  const received = amount - fees;
  const soldCostBasis = value > 0 ? pea.costBasis * Math.min(1, amount / value) : pea.costBasis;
  const gain = received - soldCostBasis;
  const { taxableGain, losses } = isMature
    ? { taxableGain: Math.max(0, gain), losses: state.capitalLosses }
    : offsetCapitalGain(gain, state.capitalLosses, state.month);
  const tax = calculateCapitalGainsTax(taxableGain, isMature ? 'maturePea' : 'security');
  const holdings = Object.fromEntries(
    Object.entries(pea.holdings).flatMap(([assetId, { units, costBasis }]) =>
      soldShare < 1
        ? [[assetId, { units: units * (1 - soldShare), costBasis: costBasis * (1 - soldShare) }]]
        : [],
    ),
  );
  return {
    net: received - tax,
    fees,
    tax,
    pea: {
      ...pea,
      cash: pea.cash - fromCash,
      costBasis: pea.costBasis - soldCostBasis,
      holdings,
    },
    capitalLosses: losses,
  };
}

/** Vente d'un bien, après agence, impôt et remboursement du crédit. */
export function getPropertyProceeds(
  property: Property,
  state: GameState,
  data: GameData,
): SaleProceeds {
  const asset = requireAsset(data, property.assetId, 'realEstate');
  const price = state.market.prices[property.assetId];
  const fees = price * asset.resaleFeeRate;
  const received = price - fees;
  const tax = calculateCapitalGainsTax(received - property.costBasis, 'realEstate');
  return { net: received - tax - getRemainingDebt(property.loan), fees, tax };
}

/** Vente de la résidence principale, pour la part du joueur. Sa plus-value n'est jamais imposée. */
export function getHomeProceeds(
  { privateLife, market }: Pick<GameState, 'privateLife' | 'market'>,
  data: GameData = GAME_DATA,
): SaleProceeds {
  const { homeId, purchase } = privateLife.home;
  if (!purchase) {
    return { net: 0, fees: 0, tax: 0 };
  }
  const price = getHomePrice(homeId, market, data) * purchase.share;
  const fees = price * requireOnlyAsset(data, 'home').resaleFeeRate;
  return { net: price - fees - getRemainingDebt(purchase.loan), fees, tax: 0 };
}

/** Vente d'une entreprise, après frais et impôt sur la plus-value. */
export function getBusinessProceeds(business: Business, data: GameData): SaleProceeds {
  const asset = requireAsset(data, business.assetId, 'business');
  const value = getBusinessValue(business, asset);
  const fees = value * asset.saleFeeRate;
  const received = value - fees;
  const tax = calculateCapitalGainsTax(received - business.costBasis, 'business');
  return { net: received - tax, fees, tax };
}

/** Ce que le joueur retirerait de son groupe hôtelier après avoir vendu tous les hôtels. */
function getGroupLiquidationValue({ hotelGroup, market }: GameState, data: GameData): number {
  if (!hotelGroup) {
    return 0;
  }
  const context = getHotelContext(hotelGroup, market.priceLevel, data.hotels);
  const sales = getOpenedHotels(hotelGroup).map((hotel) => getSaleProceeds(hotel, context));
  // Un hôtel en construction ne se vend pas, mais son crédit reste dû.
  const unsoldDebt = sum(hotelGroup.hotels.filter(isUnderConstruction).map(getHotelDebt));
  const { currentYear } = hotelGroup;
  const taxableProfit =
    currentYear.taxableProfit + sum(sales.map(({ taxableGain }) => taxableGain));
  const available =
    hotelGroup.cash +
    sum(sales.map(({ net }) => net)) -
    unsoldDebt -
    getTaxProvision(
      { ...hotelGroup, currentYear: { ...currentYear, taxableProfit } },
      market.priceLevel,
    );
  if (available <= 0) {
    return 0;
  }
  return available - calculateDividendTax(splitWithdrawal(hotelGroup, available).dividend);
}

/** Ce que le joueur pourrait récupérer sur son compte courant en vendant tout. */
export function getLiquidationValue(state: GameState, data: GameData): number {
  const { market, month, pea } = state;
  let { capitalLosses } = state;
  let securities = 0;
  for (const [assetId, holding] of Object.entries(state.holdings)) {
    const sale = getSecurityProceeds(
      requireAsset(data, assetId, 'security'),
      holding,
      holding.units,
      market.prices[assetId],
      capitalLosses,
      month,
    );
    securities += sale.net;
    capitalLosses = sale.capitalLosses;
  }
  const peaProceeds = pea
    ? getPeaProceeds(
        pea,
        getPeaValue(pea, market.prices),
        { market, month, capitalLosses },
        data,
      ).net
    : 0;
  const properties = state.properties.map((property) =>
    Math.max(0, getPropertyProceeds(property, state, data).net),
  );
  const businesses = state.businesses.map((business) => getBusinessProceeds(business, data).net);
  return (
    sum(Object.values(state.savings)) +
    securities +
    peaProceeds +
    sum(properties) +
    Math.max(0, getHomeProceeds(state, data).net) +
    sum(businesses) +
    getGroupLiquidationValue(state, data)
  );
}
