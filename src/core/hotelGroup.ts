import type {
  Hotel,
  HotelBuilding,
  HotelData,
  HotelEffect,
  HotelGroup,
  HotelGroupReport,
  HotelLoan,
  HotelTalent,
  JournalEvent,
  LoanTerms,
  MarketPhase,
  UnlockLevel,
} from '../types';
import { clamp, requireById, sum } from './common';
import {
  calculateCorporateTax,
  calculateMonthlyPayment,
  compoundFutureValue,
  getNextInstallment,
} from './finance';
import {
  advanceHotel,
  ALL_YEAR,
  forecastMonths,
  forecastSettledYear,
  getHotelValue,
  getNormalAnnualProfit,
  getReferencePrice,
  getRevenue,
  isUnderConstruction,
  MAX_RATING,
  sumTalentEffect,
  withStandardPolicies,
  type HotelContext,
} from './hotel';
import { advanceListings, createListings } from './hotelMarket';
import { nextGaussian, type RandomGenerator } from './market';

// Le groupe : une société séparée du joueur, avec sa trésorerie, sa banque et ses impôts.

/**
 * Fréquentation touristique vers laquelle chaque phase de l'économie entraîne le secteur.
 * Un krach est brutal mais court, une récession plus douce mais longue.
 */
const TOURISM_TARGETS: Record<MarketPhase, number> = {
  expansion: 1.02,
  crash: 0.6,
  recession: 0.8,
  recovery: 0.97,
};
/** Part de l'écart comblée chaque mois : les voyages suivent l'économie avec un peu de retard. */
const TOURISM_SPEED = 0.18;
/** Fréquentation le jour de la fondation : en moyenne, la phase en cours est à mi-chemin. */
const FOUNDING_TOURISM: Record<MarketPhase, number> = {
  expansion: 1.02,
  crash: 0.92,
  recession: 0.9,
  recovery: 0.92,
};

/**
 * Taux du marché, par rapport à une année ordinaire : la banque centrale freine une économie
 * qui s'emballe et soutient celle qui souffre.
 */
const RATE_SHIFTS: Record<MarketPhase, number> = {
  expansion: 0.003,
  crash: -0.005,
  recession: -0.005,
  recovery: -0.005,
};
/** Une hausse ou une baisse s'étale sur plusieurs années : écart type d'environ 1,6 point. */
const RATE_SPEED = 0.03;
const RATE_VOLATILITY = 0.004;
const RATE_RANGE = { min: 0.005, max: 0.12 };

/** Une destination passe de mode, puis revient : écart type d'environ 11 % sur la durée. */
const TREND_MEMORY = 0.985;
const TREND_VOLATILITY = 0.019;
const TREND_DEVIATION = TREND_VOLATILITY / Math.sqrt(1 - TREND_MEMORY ** 2);

/** Notoriété : elle demande de bonnes notes et assez de chambres pour être connu. */
const BRAND_RATING = { from: 7.2, to: 9.4 };
const BRAND_HALFWAY_ROOMS = 160;

/** Notes à atteindre en fin d'année pour 1, 2 et 3 lauriers du guide. */
const LAUREL_RATINGS = [8.7, 9.1, 9.5];
/** Un laurier déjà obtenu n'est retiré que si la note baisse nettement. */
const LAUREL_TOLERANCE = 0.15;
/** Le guide ne juge que les hôtels ouverts depuis assez longtemps. */
const LAUREL_MIN_MONTHS = 12;

const DECEMBER = 11;

// ---------------------------------------------------------------------------
// Lecture du groupe
// ---------------------------------------------------------------------------

/** Hôtels qui ont déjà ouvert leurs portes, même s'ils sont fermés pour travaux. */
export const getOpenedHotels = ({ hotels }: HotelGroup): Hotel[] =>
  hotels.filter((hotel) => !isUnderConstruction(hotel));

export const countRooms = (hotels: HotelBuilding[]): number =>
  sum(hotels.map(({ rooms }) => rooms));

/** Note moyenne sur 10, pondérée par les chambres ; 0 sans hôtel. */
export function getAverageRating(hotels: HotelBuilding[]): number {
  const rooms = countRooms(hotels);
  return rooms === 0 ? 0 : sum(hotels.map((hotel) => hotel.rating * hotel.rooms)) / rooms;
}

const getTalents = ({ talentIds }: HotelGroup, data: HotelData) =>
  talentIds.map((id) => requireById(data.talents, id));

/** Notoriété du groupe, de 0 (inconnu) à 1. */
export function getBrand(group: HotelGroup, data: HotelData): number {
  const hotels = getOpenedHotels(group);
  const rooms = countRooms(hotels);
  if (rooms === 0) {
    return 0;
  }
  const { from, to } = BRAND_RATING;
  const quality = clamp((getAverageRating(hotels) - from) / (to - from), 0, 1);
  const size = rooms / (rooms + BRAND_HALFWAY_ROOMS);
  return clamp(quality * size + sumTalentEffect(getTalents(group, data), 'brand'), 0, 1);
}

/** Conditions d'un hôtel sans groupe, dans une conjoncture normale. */
export const createNeutralContext = (priceLevel: number, data: HotelData): HotelContext => ({
  data,
  priceLevel,
  tourismIndex: 1,
  marketRate: data.rules.loan.marketRate,
  trends: {},
  brand: 0,
  talents: [],
  hotelCounts: {},
});

/** Tout ce qui influence les hôtels du groupe, aux prix du jour. */
export function getHotelContext(
  group: HotelGroup,
  priceLevel: number,
  data: HotelData,
): HotelContext {
  const hotelCounts: Record<string, number> = {};
  for (const { destinationId } of getOpenedHotels(group)) {
    hotelCounts[destinationId] = (hotelCounts[destinationId] ?? 0) + 1;
  }
  return {
    data,
    priceLevel,
    tourismIndex: group.tourismIndex,
    marketRate: group.marketRate,
    trends: group.trends,
    brand: getBrand(group, data),
    talents: getTalents(group, data),
    hotelCounts,
  };
}

export const getHotelDebt = ({ loan }: Hotel): number => loan?.balance ?? 0;

export const getGroupDebt = ({ hotels }: HotelGroup): number => sum(hotels.map(getHotelDebt));

/** Valeur d'un hôtel du groupe : un chantier compte pour ce qu'il a coûté, jusqu'à sa fin. */
export const getMarketValue = (hotel: Hotel, context: HotelContext): number =>
  (isUnderConstruction(hotel) ? 0 : getHotelValue(hotel, context)) + (hotel.project?.cost ?? 0);

/** Impôt à prévoir sur le bénéfice de l'année en cours. */
export const getTaxProvision = (
  { currentYear, carriedLoss }: HotelGroup,
  priceLevel: number,
): number => calculateCorporateTax(currentYear.taxableProfit - carriedLoss, priceLevel);

/** Ce que vaut le groupe pour le joueur : trésorerie et hôtels, moins les dettes et l'impôt dû. */
export function getGroupValue(group: HotelGroup, priceLevel: number, data: HotelData): number {
  const context = getHotelContext(group, priceLevel, data);
  return (
    group.cash +
    sum(group.hotels.map((hotel) => getMarketValue(hotel, context))) -
    getGroupDebt(group) -
    getTaxProvision(group, priceLevel)
  );
}

/** Valeur du groupe à la fin de chaque mois, suivie de sa valeur actuelle. */
export const getGroupHistory = (
  group: HotelGroup,
  month: number,
  priceLevel: number,
  data: HotelData,
): HotelGroup['history'] => [
  ...group.history,
  { month, value: getGroupValue(group, priceLevel, data) },
];

/** Découvert accordé au groupe, selon son chiffre d'affaires habituel (hors fermetures pour travaux). */
export function getGroupOverdraftLimit(group: HotelGroup, context: HotelContext): number {
  const annualRevenue = sum(
    getOpenedHotels(group).map(
      (hotel) => forecastMonths({ ...hotel, project: null }, ALL_YEAR, context).revenue,
    ),
  );
  return (annualRevenue / 12) * context.data.rules.overdraftRevenueMonths;
}

/** Place du groupe parmi ses concurrents, qui grandissent eux aussi, et le prochain à dépasser. */
export function getRanking(
  rooms: number,
  month: number,
  data: HotelData,
): { rank: number; groups: { name: string; rooms: number }[] } {
  const groups = data.rivals
    .map(({ name, rooms: initialRooms, annualGrowth }) => ({
      name,
      rooms: Math.round(initialRooms * (1 + annualGrowth) ** (month / 12)),
    }))
    .sort((a, b) => b.rooms - a.rooms);
  return { rank: groups.filter((rival) => rival.rooms >= rooms).length + 1, groups };
}

// ---------------------------------------------------------------------------
// Banque
// ---------------------------------------------------------------------------

/** Marge de la banque pour financer cette part de la valeur : elle fait payer le risque qu'elle prend. */
export function getLoanMargin(share: number, { data, talents }: HotelContext): number {
  const { margin, safeShare, riskMargin } = data.rules.loan;
  return (
    margin + riskMargin * Math.max(0, share - safeShare) + sumTalentEffect(talents, 'loanRate')
  );
}

const getLoanTerms = (
  { balance, monthsLeft, margin }: HotelLoan,
  { marketRate }: HotelContext,
): LoanTerms => ({
  principal: balance,
  annualRate: marketRate + margin,
  durationMonths: monthsLeft,
});

/** Mensualité d'un crédit au taux du moment. */
export const getLoanPayment = (loan: HotelLoan, context: HotelContext): number =>
  calculateMonthlyPayment(getLoanTerms(loan, context));

/** Total des mensualités du groupe au taux du moment. */
export const getGroupPayments = ({ hotels }: HotelGroup, context: HotelContext): number =>
  sum(hotels.map(({ loan }) => (loan ? getLoanPayment(loan, context) : 0)));

/**
 * Montant maximal que la banque prête sur un hôtel : une part de sa valeur, tant que son bénéfice
 * d'exploitation couvre largement les mensualités.
 */
export function getLoanCapacity(
  building: HotelBuilding,
  value: number,
  durationMonths: number,
  context: HotelContext,
): number {
  const { maxShare, minCoverage } = context.data.rules.loan;
  const share = maxShare + sumTalentEffect(context.talents, 'loanShare');
  // Mensualité d'un prêt de 1 € : elle sert à passer du bénéfice au montant finançable.
  const margin = getLoanMargin(share, context);
  const paymentPerEuro = getLoanPayment({ balance: 1, monthsLeft: durationMonths, margin }, context);
  const byIncome = getNormalAnnualProfit(building, context) / 12 / minCoverage / paymentPerEuro;
  return Math.max(0, Math.min(value * share, byIncome));
}

/** Nouveau crédit garanti par un hôtel qui vaut `value`. */
export const createLoan = (
  borrowed: number,
  value: number,
  durationMonths: number,
  context: HotelContext,
): HotelLoan | null =>
  borrowed > 0
    ? {
        balance: borrowed,
        monthsLeft: durationMonths,
        margin: getLoanMargin(borrowed / value, context),
      }
    : null;

/** Dette nette, trésorerie déduite, que la banque accepte en part de la valeur des hôtels. */
export const getMaxDebtShare = ({ data, talents }: HotelContext): number =>
  data.rules.loan.maxDebtShare + sumTalentEffect(talents, 'loanShare');

const getHotelsValue = ({ hotels }: HotelGroup, context: HotelContext): number =>
  sum(hotels.map((hotel) => getMarketValue(hotel, context)));

/** Dette nette du groupe, en part de la valeur de ses hôtels ; 0 sans hôtel. */
export function getDebtShare(group: HotelGroup, context: HotelContext): number {
  const netDebt = getGroupDebt(group) - group.cash;
  return group.hotels.length > 0 && netDebt > 0 ? netDebt / getHotelsValue(group, context) : 0;
}

/** Conjoncture au creux d'une récession : l'épreuve qu'une dette raisonnable doit supporter. */
export const getRecessionContext = (context: HotelContext): HotelContext => ({
  ...context,
  tourismIndex: Math.min(context.tourismIndex, TOURISM_TARGETS.recession),
});

/** Ce que la banque reproche au groupe ; null si elle a confiance. */
export function getBankConcern(
  group: HotelGroup,
  context: HotelContext,
): 'overdraft' | 'debt' | null {
  if (group.cash < 0 && group.cash < -getGroupOverdraftLimit(group, context)) {
    return 'overdraft';
  }
  return getDebtShare(group, context) > getMaxDebtShare(context) ? 'debt' : null;
}

/** Somme à apporter pour que le découvert et la dette reviennent sous les limites de la banque. */
export const getRequiredContribution = (group: HotelGroup, context: HotelContext): number =>
  Math.max(
    0,
    getGroupDebt(group) - getMaxDebtShare(context) * getHotelsValue(group, context) - group.cash,
    -getGroupOverdraftLimit(group, context) - group.cash,
  );

export interface HotelSale {
  /** Somme reçue après les frais et le remboursement du crédit. */
  net: number;
  /** Gain par rapport à tout l'argent investi, avant impôt. */
  gain: number;
  /** Gain par rapport à la valeur comptable, ajouté au bénéfice de l'année. */
  taxableGain: number;
}

export function getSaleProceeds(hotel: Hotel, context: HotelContext, discount = 0): HotelSale {
  const received =
    getMarketValue(hotel, context) * (1 - discount) * (1 - context.data.rules.saleFeeRate);
  return {
    net: received - getHotelDebt(hotel),
    gain: received - hotel.costBasis,
    taxableGain: received - hotel.bookValue,
  };
}

/** Retire un hôtel vendu et encaisse son prix. L'impôt sur le gain sera payé en décembre. */
export function removeHotel(
  group: HotelGroup,
  hotel: Hotel,
  { net, taxableGain }: HotelSale,
): HotelGroup {
  return {
    ...group,
    cash: group.cash + net,
    hotels: group.hotels.filter(({ id }) => id !== hotel.id),
    currentYear: {
      ...group.currentYear,
      taxableProfit: group.currentYear.taxableProfit + taxableGain,
    },
  };
}

export const replaceHotel = (group: HotelGroup, hotel: Hotel): HotelGroup => ({
  ...group,
  hotels: group.hotels.map((current) => (current.id === hotel.id ? hotel : current)),
});

/** Partage un retrait : d'abord les apports du joueur, sans impôt, puis des dividendes. */
export function splitWithdrawal(
  { shareholderLoan }: HotelGroup,
  amount: number,
): { repaid: number; dividend: number } {
  const repaid = Math.min(amount, shareholderLoan);
  return { repaid, dividend: amount - repaid };
}

// ---------------------------------------------------------------------------
// Événements
// ---------------------------------------------------------------------------

/** Prix d'une nuit dans toutes les chambres de ces hôtels : l'unité des montants d'événements. */
export const getNightValue = (hotels: HotelBuilding[], context: HotelContext): number =>
  sum(hotels.map((hotel) => hotel.rooms * getReferencePrice(hotel, context)));

/** Applique un événement aux hôtels concernés et aux comptes du groupe. */
export function applyHotelEffect(
  group: HotelGroup,
  hotels: Hotel[],
  { nights = 0, rating = 0, condition = 0, demandRate, demandMonths = 1 }: HotelEffect,
  month: number,
  context: HotelContext,
): HotelGroup {
  const cash = nights * getNightValue(hotels, context);
  const change = (hotel: Hotel): Hotel => ({
    ...hotel,
    rating: clamp(hotel.rating + rating, 1, MAX_RATING),
    condition: clamp(hotel.condition + condition, 0, 1),
    demandBoosts: demandRate
      ? [...hotel.demandBoosts, { lastMonth: month + demandMonths, rate: demandRate }]
      : hotel.demandBoosts,
  });
  return {
    ...group,
    hotels: group.hotels.map((hotel) => (hotels.includes(hotel) ? change(hotel) : hotel)),
    cash: group.cash + cash,
    currentYear: {
      ...group.currentYear,
      taxableProfit: group.currentYear.taxableProfit + cash,
    },
    lastReport: group.lastReport && {
      ...group.lastReport,
      eventCash: group.lastReport.eventCash + cash,
      netCashFlow: group.lastReport.netCashFlow + cash,
    },
  };
}

// ---------------------------------------------------------------------------
// Création
// ---------------------------------------------------------------------------

/** Conditions économiques du moment, communes à tous les hôtels. */
export interface GroupConditions {
  month: number;
  level: UnlockLevel;
  phase: MarketPhase;
  priceLevel: number;
}

/** Nouveau groupe : une trésorerie, et de premières annonces à étudier. */
export function createHotelGroup(
  name: string,
  contribution: number,
  { month, level, phase, priceLevel }: GroupConditions,
  data: HotelData,
  random: RandomGenerator,
): HotelGroup {
  const group: HotelGroup = {
    name,
    foundedMonth: month,
    cash: contribution,
    shareholderLoan: contribution,
    hotels: [],
    listings: [],
    nextHotelNumber: 1,
    talentIds: [],
    tourismIndex: FOUNDING_TOURISM[phase],
    marketRate: data.rules.loan.marketRate + RATE_SHIFTS[phase],
    trends: Object.fromEntries(
      data.destinations.map(({ id }) => [id, TREND_DEVIATION * nextGaussian(random)]),
    ),
    bestRank: data.rivals.length + 1,
    currentYear: { revenue: 0, operatingProfit: 0, taxableProfit: 0 },
    carriedLoss: 0,
    monthsOverLimit: 0,
    lastReport: null,
    history: [],
    years: [],
  };
  const context = getHotelContext(group, priceLevel, data);
  const { listings, nextNumber } = createListings(month, level, context, random);
  return { ...group, listings, nextHotelNumber: nextNumber };
}

/** Hôtel qui rejoint le groupe, avec les réglages de base. */
export const createHotel = (
  building: HotelBuilding,
  { openingMonth, cost, loan }: { openingMonth: number; cost: number; loan: HotelLoan | null },
  data: HotelData,
): Hotel => ({
  ...withStandardPolicies(building, data),
  openingMonth,
  costBasis: cost,
  bookValue: cost,
  loan,
});

// ---------------------------------------------------------------------------
// Tour de jeu
// ---------------------------------------------------------------------------

/** Lauriers mérités à la fin de l'année. */
export function getYearEndLaurels({ rating, laurels, openingMonth }: Hotel, month: number): number {
  if (month - openingMonth < LAUREL_MIN_MONTHS) {
    return laurels;
  }
  return LAUREL_RATINGS.filter(
    (required, index) => rating >= required - (index < laurels ? LAUREL_TOLERANCE : 0),
  ).length;
}

/** Encaisse la mensualité du crédit d'un hôtel, au taux du mois. */
function payLoan(
  hotel: Hotel,
  context: HotelContext,
): { hotel: Hotel; payment: number; interest: number } {
  const { loan } = hotel;
  if (!loan) {
    return { hotel, payment: 0, interest: 0 };
  }
  const { payment, interestPart } = getNextInstallment(getLoanTerms(loan, context), 0);
  const monthsLeft = loan.monthsLeft - 1;
  const balance = loan.balance - (payment - interestPart);
  return {
    hotel: { ...hotel, loan: monthsLeft > 0 ? { ...loan, balance, monthsLeft } : null },
    payment,
    interest: interestPart,
  };
}

/** Une opération qui remplit la trésorerie reste possible à découvert ; une dépense, non. */
export const isAffordable = ({ cash }: HotelGroup, cashChange: number): boolean =>
  cash + cashChange >= 0 || cashChange >= 0;

/** Vrai si le joueur peut calmer la banque, au moins en partie, en vendant lui-même un hôtel. */
export function canSellToReassure(group: HotelGroup, context: HotelContext): boolean {
  const required = getRequiredContribution(group, context);
  return group.hotels.some((hotel) => {
    const sale = getSaleProceeds(hotel, context);
    return (
      !hotel.project &&
      isAffordable(group, sale.net) &&
      getRequiredContribution(removeHotel(group, hotel, sale), context) < required
    );
  });
}

/** Vrai si la banque n'a plus rien à réclamer : ni découvert, ni dette excessive. */
const isBankReassured = (group: HotelGroup, context: HotelContext): boolean =>
  group.cash >= 0 && !getBankConcern(group, context);

/** Vrai si le groupe n'a plus d'hôtel et doit encore de l'argent. */
export const hasFailed = ({ hotels, cash }: HotelGroup): boolean => hotels.length === 0 && cash < 0;

/**
 * Ce que la banque vendrait aujourd'hui à prix cassé, et le groupe après ces ventes. Elle choisit
 * le plus petit hôtel qui suffit à la rassurer, sinon celui qui rapporte le plus. Quand plus aucun
 * ne vaut son crédit, elle les vend tous.
 */
export function getForcedSales(
  group: HotelGroup,
  context: HotelContext,
): { sales: { hotel: Hotel; proceeds: HotelSale }[]; after: HotelGroup } {
  const offers = group.hotels
    .map((hotel) => ({
      hotel,
      proceeds: getSaleProceeds(hotel, context, context.data.rules.forcedSaleDiscount),
    }))
    .sort((a, b) => a.proceeds.net - b.proceeds.net);
  const sell = (sales: typeof offers) => ({
    sales,
    after: sales.reduce(
      (current, { hotel, proceeds }) => removeHotel(current, hotel, proceeds),
      group,
    ),
  });
  const best = offers.at(-1);
  if (!best || best.proceeds.net <= 0) {
    return sell(offers);
  }
  return (
    offers.map((offer) => sell([offer])).find(({ after }) => isBankReassured(after, context)) ??
    sell([best])
  );
}

/**
 * Découvert ou dette au-delà de ses limites : la banque patiente quelques mois, puis vend un hôtel
 * par mois jusqu'à ce que tout rentre dans l'ordre.
 */
function applyBankPressure(
  group: HotelGroup,
  context: HotelContext,
): { group: HotelGroup; events: JournalEvent[] } {
  if (!getBankConcern(group, context)) {
    return { group: { ...group, monthsOverLimit: 0 }, events: [] };
  }
  const monthsOverLimit = group.monthsOverLimit + 1;
  if (monthsOverLimit < context.data.rules.bankPatienceMonths) {
    return { group: { ...group, monthsOverLimit }, events: [] };
  }
  const { sales, after } = getForcedSales(group, context);
  return {
    group: { ...after, monthsOverLimit: isBankReassured(after, context) ? 0 : monthsOverLimit },
    // Une dette restante est une faillite : le journal la raconte à la place des ventes.
    events: hasFailed(after)
      ? []
      : sales.map(({ hotel, proceeds }) => ({
          kind: 'hotel-sold',
          hotelName: hotel.name,
          gain: proceeds.gain,
          isForced: true,
        })),
  };
}

/** Clôture de l'année en décembre : impôt sur les sociétés, bilan et lauriers. */
function closeYear(
  group: HotelGroup,
  month: number,
  priceLevel: number,
): { group: HotelGroup; tax: number; events: JournalEvent[] } {
  const { currentYear, carriedLoss } = group;
  const tax = getTaxProvision(group, priceLevel);
  const openedHotels = getOpenedHotels(group);
  const hotels = group.hotels.map((hotel) => ({
    ...hotel,
    laurels: getYearEndLaurels(hotel, month),
  }));
  const events = [true, false].flatMap((isGain): JournalEvent[] => {
    const changed = hotels.filter(({ laurels }, index) => {
      const change = laurels - group.hotels[index].laurels;
      return isGain ? change > 0 : change < 0;
    });
    return changed.length > 0
      ? [
          {
            kind: 'laurels',
            isGain,
            hotels: changed.map(({ name, laurels }) => ({ name, laurels })),
          },
        ]
      : [];
  });
  return {
    group: {
      ...group,
      cash: group.cash - tax,
      hotels,
      carriedLoss: Math.max(0, carriedLoss - currentYear.taxableProfit),
      currentYear: { revenue: 0, operatingProfit: 0, taxableProfit: 0 },
      years: [
        ...group.years,
        {
          month,
          revenue: currentYear.revenue,
          operatingProfit: currentYear.operatingProfit,
          tax,
          rooms: countRooms(openedHotels),
          rating: getAverageRating(openedHotels),
        },
      ],
    },
    tax,
    events,
  };
}

/** Coût mensuel d'un membre du siège et de son équipe, pour un mois à ce chiffre d'affaires. */
export const getTalentCost = (
  { annualCost, revenueShare }: HotelTalent,
  monthlyRevenue: number,
  priceLevel: number,
): number => (annualCost / 12) * priceLevel + revenueShare * monthlyRevenue;

/** Bénéfice d'exploitation annuel que ce membre du siège apporte aux hôtels, sans compter son coût. */
export function getTalentGain(
  group: HotelGroup,
  talentId: string,
  priceLevel: number,
  data: HotelData,
): number {
  const getProfit = (talentIds: string[]): number => {
    const context = getHotelContext({ ...group, talentIds }, priceLevel, data);
    return sum(
      getOpenedHotels(group).map(
        (hotel) => forecastSettledYear({ ...hotel, project: null }, context).operatingProfit,
      ),
    );
  };
  const others = group.talentIds.filter((id) => id !== talentId);
  return getProfit([...others, talentId]) - getProfit(others);
}

/** Le taux du marché suit l'économie, avec des hausses et des baisses que personne ne prévoit. */
const advanceMarketRate = (
  rate: number,
  phase: MarketPhase,
  data: HotelData,
  random: RandomGenerator,
): number =>
  clamp(
    rate +
      (data.rules.loan.marketRate + RATE_SHIFTS[phase] - rate) * RATE_SPEED +
      RATE_VOLATILITY * nextGaussian(random),
    RATE_RANGE.min,
    RATE_RANGE.max,
  );

/** Mode des destinations : chacune évolue de son côté et revient lentement vers la normale. */
const advanceTrends = (
  trends: Record<string, number>,
  data: HotelData,
  random: RandomGenerator,
): Record<string, number> =>
  Object.fromEntries(
    data.destinations.map(({ id }) => [
      id,
      (trends[id] ?? 0) * TREND_MEMORY + TREND_VOLATILITY * nextGaussian(random),
    ]),
  );

/** Joue le mois `month` pour tout le groupe. `group` vaut null s'il est liquidé. */
export function advanceHotelGroup(
  group: HotelGroup,
  { month, level, phase, priceLevel }: GroupConditions,
  data: HotelData,
  random: RandomGenerator,
): { group: HotelGroup | null; events: JournalEvent[] } {
  const context = getHotelContext(group, priceLevel, data);
  const events: JournalEvent[] = [];

  // 1. Exploitation et mensualités de chaque hôtel.
  let revenue = 0;
  let operatingProfit = 0;
  let loanPayments = 0;
  let interest = 0;
  let depreciation = 0;
  const finishedProjects: HotelGroupReport['finishedProjects'] = [];
  const hotels = group.hotels.map((current) => {
    const { hotel, result, finishedWork } = advanceHotel(current, month, context, random);
    const paid = payLoan(hotel, context);
    revenue += getRevenue(result);
    operatingProfit += result.operatingProfit;
    loanPayments += paid.payment;
    interest += paid.interest;
    depreciation += current.bookValue - hotel.bookValue;
    if (finishedWork) {
      finishedProjects.push({ hotelId: hotel.id, work: finishedWork });
    }
    if (finishedWork?.kind === 'upgrade') {
      events.push({ kind: 'hotel-upgraded', hotelName: hotel.name, stars: hotel.stars });
    }
    if (finishedWork?.kind === 'construction') {
      const { name: hotelName, destinationId, stars, rooms, costBasis: amount } = hotel;
      events.push({
        kind: 'hotel-opened',
        isNew: true,
        hotelName,
        destinationId,
        stars,
        rooms,
        amount,
      });
    }
    return paid.hotel;
  });

  // 2. Comptes du groupe.
  const headquartersCost = sum(
    context.talents.map((talent) => getTalentCost(talent, revenue, priceLevel)),
  );
  const overdraftFees =
    group.cash < 0
      ? group.cash - compoundFutureValue(group.cash, data.rules.overdraftAnnualRate, 1)
      : 0;
  const cashFlow = operatingProfit - headquartersCost - loanPayments - overdraftFees;
  let next: HotelGroup = {
    ...group,
    hotels,
    history: getGroupHistory(group, month - 1, priceLevel, data),
    cash: group.cash + cashFlow,
    currentYear: {
      revenue: group.currentYear.revenue + revenue,
      operatingProfit: group.currentYear.operatingProfit + operatingProfit,
      // Le capital remboursé n'est pas une charge ; l'usure comptable des murs, si.
      taxableProfit:
        group.currentYear.taxableProfit +
        operatingProfit -
        headquartersCost -
        interest -
        overdraftFees -
        depreciation,
    },
  };

  // 3. Bilan annuel.
  let tax = 0;
  if (month % 12 === DECEMBER) {
    const closed = closeYear(next, month, priceLevel);
    next = closed.group;
    tax = closed.tax;
    events.push(...closed.events);
  }
  next.lastReport = {
    revenue,
    operatingProfit,
    headquartersCost,
    loanPayments,
    overdraftFees,
    tax,
    eventCash: 0,
    netCashFlow: cashFlow - tax,
    finishedProjects,
  };

  // 4. Banque.
  const pressure = applyBankPressure(next, getHotelContext(next, priceLevel, data));
  next = pressure.group;
  events.push(...pressure.events);
  if (hasFailed(next)) {
    events.push({ kind: 'group-failed', name: group.name, loss: group.shareholderLoan });
    return { group: null, events };
  }

  // 5. Conjoncture, mode et annonces du mois suivant.
  next.tourismIndex += (TOURISM_TARGETS[phase] - next.tourismIndex) * TOURISM_SPEED;
  next.marketRate = advanceMarketRate(next.marketRate, phase, data, random);
  next.trends = advanceTrends(next.trends, data, random);
  const market = advanceListings(
    {
      listings: next.listings,
      nextNumber: next.nextHotelNumber,
      month,
      level,
      hotelNames: next.hotels.map(({ name }) => name),
    },
    getHotelContext(next, priceLevel, data),
    random,
  );
  next.listings = market.listings;
  next.nextHotelNumber = market.nextNumber;

  // 6. Classement.
  const { rank } = getRanking(countRooms(getOpenedHotels(next)), month, data);
  if (rank < next.bestRank) {
    next.bestRank = rank;
    events.push({ kind: 'group-rank', rank });
  }
  return { group: next, events };
}
