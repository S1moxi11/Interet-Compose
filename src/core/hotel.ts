import type {
  ActionError,
  Destination,
  Hotel,
  HotelBuilding,
  HotelCategory,
  HotelData,
  HotelMonth,
  HotelPlan,
  HotelPolicies,
  HotelStars,
  HotelTalent,
  HotelWork,
  SeasonBand,
  TalentEffects,
  UnlockLevel,
} from '../types';
import { clamp, normalizeName, requireById, sum } from './common';
import { nextGaussian, type RandomGenerator } from './market';

// Exploitation d'un seul hôtel. La vie du groupe (banque, impôt, annonces) est dans hotelGroup.ts.

const DAYS_PER_MONTH = 365 / 12;

/** Il reste toujours une chambre en nettoyage ou en panne. */
const MAX_OCCUPANCY = 0.97;
/** Demande d'un hôtel moyen, un mois moyen, au prix de référence : environ 65 % des chambres. */
const BASE_DEMAND = 1.1;
/** Note qui ne donne ni avantage ni handicap. */
const RATING_REFERENCE = 7.8;
const LAUREL_DEMAND_RATE = 0.03;
const BRAND_DEMAND_RATE = 0.1;
/** Deux hôtels du groupe dans la même ville se partagent une partie des clients. */
const SHARED_CLIENTELE_RATE = 0.07;
/** Bons et mauvais mois, sans raison particulière. */
const DEMAND_VOLATILITY = 0.06;

/** En dessous et au-dessus de ces niveaux de fréquentation, un mois change de saison. */
const LOW_SEASON_BELOW = 0.8;
const HIGH_SEASON_FROM = 1.2;
/** Mois morts : certains hôtels ont intérêt à fermer. */
const DEAD_SEASON_BELOW = 0.55;

/** Une partie de l'équipe suit l'activité (extras, saisonniers), le reste est permanent. */
const FLEXIBLE_STAFF_SHARE = 0.3;
const USUAL_OCCUPANCY = 0.65;
/** Hôtel fermé : il reste un gardien, les assurances et le chauffage. */
const CLOSED_STAFF_SHARE = 0.12;
const CLOSED_FIXED_SHARE = 0.5;

const BASE_RATING = 4.7;
const CONDITION_RATING = 2.2;
/** Un prix 10 % au-dessus de la référence coûte 0,2 point de note : les clients en attendent plus. */
const PRICE_RATING = 2;
const PRICE_RATING_RANGE = { min: -1, max: 0.4 };
const WORKS_NOISE_RATING = -0.35;
export const MAX_RATING = 9.9;
/** Part de l'écart à la note visée rattrapée chaque mois : une réputation met du temps à changer. */
const RATING_SPEED = 0.1;
const RATING_NOISE = 0.04;

/** Usure mensuelle d'un hôtel occupé normalement : environ 8 % par an. */
const BASE_WEAR = 0.007;

/** Longueur maximale du nom d'un hôtel ou du groupe. */
export const MAX_NAME_LENGTH = 32;

/** Bornes utiles pour chercher un prix. */
export const PRICE_RANGE = { min: 0.5, max: 2 };

const RECENT_MONTHS = 36;

/** Ce qui entoure un hôtel : niveau des prix, conjoncture et moyens du groupe. */
export interface HotelContext {
  data: HotelData;
  priceLevel: number;
  tourismIndex: number;
  /** Taux du marché, avant la marge de la banque. */
  marketRate: number;
  trends: Record<string, number>;
  /** Notoriété du groupe, de 0 à 1. */
  brand: number;
  talents: HotelTalent[];
  /** Nombre d'hôtels du groupe dans chaque destination. */
  hotelCounts: Record<string, number>;
}

/** Résultat d'un mois, constaté ou prévu. */
export interface HotelResult {
  isClosed: boolean;
  occupancy: number;
  /** Prix d'une nuit ; 0 si l'hôtel est fermé. */
  price: number;
  roomRevenue: number;
  /** Restaurant, bar, spa et séminaires. */
  extraRevenue: number;
  payroll: number;
  commissions: number;
  /** Linge, énergie, équipements, assurances et entretien. */
  otherCosts: number;
  operatingProfit: number;
}

// ---------------------------------------------------------------------------
// Lecture des données
// ---------------------------------------------------------------------------

export function getCategory(data: HotelData, stars: HotelStars): HotelCategory {
  const category = data.categories.find((candidate) => candidate.stars === stars);
  if (!category) {
    throw new Error(`Unknown hotel category: ${stars}`);
  }
  return category;
}

export const getDestination = (data: HotelData, hotel: HotelBuilding): Destination =>
  requireById(data.destinations, hotel.destinationId);

/** Demande d'une destination pour une catégorie ; 0 = aucune clientèle. */
export const getAppeal = (destination: Destination, stars: HotelStars): number =>
  destination.appeal[stars - 2];

const getAmenities = (hotel: HotelBuilding, data: HotelData) =>
  hotel.amenityIds.map((id) => requireById(data.amenities, id));

/** Total d'un avantage chiffré apporté par le siège. */
export const sumTalentEffect = (
  talents: HotelTalent[],
  effect: Exclude<keyof TalentEffects, 'hasDynamicPricing'>,
): number => sum(talents.map(({ effects }) => effects[effect] ?? 0));

/** Vrai si le siège fixe les prix à la place du joueur. */
export const hasDynamicPricing = ({ talents }: HotelContext): boolean =>
  talents.some(({ effects }) => effects.hasDynamicPricing);

/** Regard d'un acheteur ou d'une banque : l'hôtel seul, sans le groupe, en conjoncture normale. */
const withoutGroup = (context: HotelContext): HotelContext => ({
  ...context,
  tourismIndex: 1,
  brand: 0,
  talents: [],
  hotelCounts: {},
});

// ---------------------------------------------------------------------------
// Demande et prix
// ---------------------------------------------------------------------------

/** `calendarMonth` va de 0 (janvier) à 11 (décembre). */
export function getSeasonBand(destination: Destination, calendarMonth: number): SeasonBand {
  const level = destination.season[calendarMonth];
  if (level < LOW_SEASON_BELOW) return 'low';
  return level >= HIGH_SEASON_FROM ? 'high' : 'mid';
}

/** Mois de l'année (0 à 11) d'une saison. */
export const getSeasonMonths = (destination: Destination, band: SeasonBand): number[] =>
  destination.season.flatMap((_, month) =>
    getSeasonBand(destination, month) === band ? [month] : [],
  );

/** Mois de l'année assez calmes pour envisager de fermer l'hôtel. */
export const getDeadMonths = (destination: Destination): number[] =>
  destination.season.flatMap((level, month) => (level < DEAD_SEASON_BELOW ? [month] : []));

/** Prix de référence d'une nuit : ce que les clients s'attendent à payer dans cette ville. */
export function getReferencePrice(
  { destinationId, stars }: Pick<HotelBuilding, 'destinationId' | 'stars'>,
  { data, priceLevel }: HotelContext,
): number {
  const { priceFactor } = requireById(data.destinations, destinationId);
  return getCategory(data, stars).nightPrice * priceFactor * priceLevel;
}

/** Fréquentation du mois pour cet hôtel : style et équipements remplissent les mois calmes. */
function getSeasonLevel(hotel: HotelBuilding, calendarMonth: number, data: HotelData): number {
  const base = getDestination(data, hotel).season[calendarMonth];
  const style = requireById(data.styles, hotel.styleId);
  if (base >= 1) {
    return Math.max(1, base * (1 - style.highSeasonLoss));
  }
  const lift =
    style.lowSeasonLift + sum(getAmenities(hotel, data).map(({ lowSeasonLift }) => lowSeasonLift));
  return Math.min(1, base * (1 + lift));
}

/** Clients intéressés au prix de référence, pour une chambre. À 1,1, l'hôtel se remplit à 65 %. */
export function getDemand(
  hotel: Hotel,
  calendarMonth: number,
  context: HotelContext,
): number {
  const { data, brand, talents } = context;
  const destination = getDestination(data, hotel);
  const channel = requireById(data.channels, hotel.policies.channelId);
  const affinities = [hotel.styleId, ...hotel.amenityIds].map(
    (id) => destination.affinities[id] ?? 0,
  );
  const siblings = Math.max(0, (context.hotelCounts[destination.id] ?? 1) - 1);

  return (
    BASE_DEMAND *
    getSeasonLevel(hotel, calendarMonth, data) *
    getAppeal(destination, hotel.stars) *
    context.tourismIndex ** destination.cycleSensitivity *
    (1 + (context.trends[destination.id] ?? 0)) *
    Math.exp(getCategory(data, hotel.stars).ratingWeight * (hotel.rating - RATING_REFERENCE)) *
    (1 + requireById(data.styles, hotel.styleId).demandRate + sum(affinities)) *
    (1 + channel.demandRate + channel.brandDemandRate * brand) *
    (1 + LAUREL_DEMAND_RATE * hotel.laurels) *
    (1 + BRAND_DEMAND_RATE * brand) *
    (1 + sumTalentEffect(talents, 'demandRate')) *
    hotel.demandBoosts.reduce((total, { rate }) => total * (1 + rate), 1) /
    (1 + SHARED_CLIENTELE_RATE * siblings)
  );
}

/**
 * Part des chambres occupées pour un prix donné (en part du prix de référence).
 * Chaque hausse fait fuir des clients, et de plus en plus ; mais un hôtel plein n'en gagne plus.
 */
export const getOccupancy = (demand: number, priceRatio: number, priceSensitivity: number): number =>
  MAX_OCCUPANCY * -Math.expm1(-demand * Math.exp(-priceSensitivity * (priceRatio - 1)));

/**
 * Prix qui rapporte le plus, en part du prix de référence. `unitCost` est ce que coûte
 * une nuit vendue, dans la même unité. Au bon prix, (e^x − 1) / x = s × (prix − coût),
 * où x est la demande restante : le premier terme baisse avec le prix, le second monte.
 */
export function getBestPriceRatio(
  demand: number,
  priceSensitivity: number,
  unitCost: number,
): number {
  let { min, max } = PRICE_RANGE;
  for (let step = 0; step < 24; step++) {
    const ratio = (min + max) / 2;
    const remaining = demand * Math.exp(-priceSensitivity * (ratio - 1));
    const isTooCheap =
      remaining > 0 && Math.expm1(remaining) / remaining > priceSensitivity * (ratio - unitCost);
    if (isTooCheap) {
      min = ratio;
    } else {
      max = ratio;
    }
  }
  return (min + max) / 2;
}

// ---------------------------------------------------------------------------
// Résultat d'un mois
// ---------------------------------------------------------------------------

/** Réglages effectifs d'un mois, tirés des choix du joueur ou d'une gestion standard. */
interface Operation {
  demand: number;
  /** Absent : le meilleur prix est calculé. */
  priceRatio?: number;
  staffFactor: number;
  upkeepFactor: number;
  commissionRate: number;
  openShare: number;
}

function operate(
  hotel: HotelBuilding,
  { demand, priceRatio, staffFactor, upkeepFactor, commissionRate, openShare }: Operation,
  context: HotelContext,
): HotelResult {
  const { data, priceLevel, talents } = context;
  const category = getCategory(data, hotel.stars);
  const style = requireById(data.styles, hotel.styleId);
  const amenities = getAmenities(hotel, data);
  const costLevel = getDestination(data, hotel).costFactor * priceLevel;
  const referencePrice = getReferencePrice(hotel, context);
  const isClosed = openShare === 0;

  const fullPayroll =
    hotel.rooms * category.staffPerRoom * staffFactor * category.monthlySalary * costLevel;
  const fixedCosts =
    hotel.rooms * category.monthlyFixedCost * (1 + style.fixedCostRate) * costLevel +
    hotel.rooms * sum(amenities.map(({ monthlyCost }) => monthlyCost)) * costLevel;
  const upkeep = hotel.rooms * category.monthlyUpkeep * upkeepFactor * costLevel;

  if (isClosed) {
    const payroll = fullPayroll * CLOSED_STAFF_SHARE;
    const otherCosts = (fixedCosts + upkeep) * CLOSED_FIXED_SHARE;
    return {
      isClosed,
      occupancy: 0,
      price: 0,
      roomRevenue: 0,
      extraRevenue: 0,
      payroll,
      commissions: 0,
      otherCosts,
      operatingProfit: -payroll - otherCosts,
    };
  }

  // Ce qu'un client dépense en plus de sa chambre, et ce qu'il en reste.
  const restaurantMargin = sumTalentEffect(talents, 'restaurantMargin');
  const extraPerNight = referencePrice * sum(amenities.map(({ revenueShare }) => revenueShare));
  const extraMarginPerNight =
    referencePrice *
    sum(
      amenities.map(
        ({ id, revenueShare, margin }) =>
          revenueShare * (margin + (id === 'restaurant' ? restaurantMargin : 0)),
      ),
    );
  const nightCost = category.costPerNight * costLevel;
  const flexibleStaffPerNight =
    (fullPayroll * FLEXIBLE_STAFF_SHARE) / (hotel.rooms * DAYS_PER_MONTH * USUAL_OCCUPANCY);

  const ratio =
    priceRatio ??
    getBestPriceRatio(
      demand,
      getLongTermSensitivity(category),
      (nightCost + flexibleStaffPerNight - extraMarginPerNight) /
        (referencePrice * (1 - commissionRate)),
    );
  const occupancy = getOccupancy(demand, ratio, category.priceSensitivity);
  const nights = hotel.rooms * openShare * DAYS_PER_MONTH * occupancy;
  const price = referencePrice * ratio;

  const roomRevenue = nights * price;
  const extraRevenue = nights * extraPerNight;
  const payroll = fullPayroll * (1 - FLEXIBLE_STAFF_SHARE) + nights * flexibleStaffPerNight;
  const commissions = roomRevenue * commissionRate;
  const otherCosts =
    nights * (nightCost + extraPerNight - extraMarginPerNight) + fixedCosts + upkeep;

  return {
    isClosed,
    occupancy,
    price,
    roomRevenue,
    extraRevenue,
    payroll,
    commissions,
    otherCosts,
    operatingProfit: roomRevenue + extraRevenue - payroll - commissions - otherCosts,
  };
}

/** À long terme, un prix élevé abîme aussi la note, donc la demande : les clients y sont plus sensibles. */
const getLongTermSensitivity = ({ priceSensitivity, ratingWeight }: HotelCategory): number =>
  priceSensitivity + PRICE_RATING * ratingWeight;

export const getRevenue = ({ roomRevenue, extraRevenue }: HotelResult): number =>
  roomRevenue + extraRevenue;

/** Prix du mois en part du prix de référence, selon la grille ; undefined si le siège s'en charge. */
const getPlannedPrice = (
  hotel: Hotel,
  calendarMonth: number,
  context: HotelContext,
): number | undefined =>
  hasDynamicPricing(context)
    ? undefined
    : hotel.policies.prices[getSeasonBand(getDestination(context.data, hotel), calendarMonth)];

/** Résultat à attendre d'un mois avec les réglages du joueur. `luck` : 1 = un mois ordinaire. */
export function forecastMonth(
  hotel: Hotel,
  calendarMonth: number,
  context: HotelContext,
  luck = 1,
): HotelResult {
  const { data } = context;
  const { policies, project } = hotel;
  const isSeasonalBreak =
    policies.isClosedOffSeason &&
    getDeadMonths(getDestination(data, hotel)).includes(calendarMonth);
  return operate(
    hotel,
    {
      demand: getDemand(hotel, calendarMonth, context) * luck,
      priceRatio: getPlannedPrice(hotel, calendarMonth, context),
      staffFactor: requireById(data.services, policies.serviceId).staffFactor,
      upkeepFactor: requireById(data.upkeeps, policies.upkeepId).costFactor,
      commissionRate: requireById(data.channels, policies.channelId).commissionRate,
      openShare: isSeasonalBreak ? 0 : 1 - (project?.closedShare ?? 0),
    },
    context,
  );
}

/** Total de plusieurs mois ordinaires, par exemple une saison ou une année. */
export function forecastMonths(
  hotel: Hotel,
  calendarMonths: number[],
  context: HotelContext,
): { revenue: number; operatingProfit: number; occupancy: number; averagePrice: number } {
  const results = calendarMonths.map((month) => forecastMonth(hotel, month, context));
  const totalOccupancy = sum(results.map(({ occupancy }) => occupancy));
  return {
    revenue: sum(results.map(getRevenue)),
    operatingProfit: sum(results.map(({ operatingProfit }) => operatingProfit)),
    occupancy: totalOccupancy / Math.max(1, results.length),
    // Moyenne des nuits vendues : un mois complet compte plus qu'un mois creux.
    averagePrice:
      totalOccupancy > 0
        ? sum(results.map(({ price, occupancy }) => price * occupancy)) / totalOccupancy
        : 0,
  };
}

export const ALL_YEAR = Array.from({ length: 12 }, (_, month) => month);

// ---------------------------------------------------------------------------
// Valeur
// ---------------------------------------------------------------------------

/** Hôtel tel qu'un acheteur l'imagine : sans travaux en cours, avec une gestion standard. */
export const withStandardPolicies = (building: HotelBuilding, data: HotelData): Hotel => ({
  ...building,
  laurels: 0,
  policies: data.rules.standardPolicies,
  project: null,
  demandBoosts: [],
  openingMonth: 0,
  costBasis: 0,
  bookValue: 0,
  loan: null,
  recentMonths: [],
});

/** Bénéfice d'exploitation d'une année, avec la note actuelle et des réglages standards. */
export const forecastStandardYear = (building: HotelBuilding, context: HotelContext): number =>
  forecastMonths(withStandardPolicies(building, context.data), ALL_YEAR, context).operatingProfit;

/**
 * Un acheteur sait qu'une note peut changer : il ne compte qu'une part de l'écart à la moyenne,
 * et le personnel qu'il faudra pour la garder.
 */
const STANDARD_RATING = 7.8;
const TRUSTED_RATING_SHARE = 0.25;
const STAFF_PER_RATING_POINT = 0.16;

/**
 * Bénéfice d'exploitation annuel d'un gérant compétent. Il ne dépend pas des réglages du joueur :
 * sacrifier le service avant de vendre ne rapporte rien.
 */
export function getNormalAnnualProfit(building: HotelBuilding, context: HotelContext): number {
  const { data } = context;
  const rating = STANDARD_RATING + TRUSTED_RATING_SHARE * (building.rating - STANDARD_RATING);
  const hotel = withStandardPolicies({ ...building, rating }, data);
  const neutral = withoutGroup(context);
  const { commissionRate } = requireById(data.channels, hotel.policies.channelId);
  return sum(
    ALL_YEAR.map(
      (month) =>
        operate(
          hotel,
          {
            demand: getDemand(hotel, month, neutral),
            staffFactor: 1 + STAFF_PER_RATING_POINT * (rating - STANDARD_RATING),
            upkeepFactor: 1,
            commissionRate,
            openShare: 1,
          },
          neutral,
        ).operatingProfit,
    ),
  );
}

/** Coût pour remettre l'hôtel à neuf, sans talents ni frais fixes de chantier. */
export const getRenovationBacklog = (building: HotelBuilding, context: HotelContext): number =>
  building.rooms *
  getCategory(context.data, building.stars).renovationCost *
  (1 - building.condition) *
  getDestination(context.data, building).costFactor *
  context.priceLevel;

/** Même vide ou en perte, un hôtel vaut une part de ses murs. */
const WALLS_SHARE = 0.4;
/** Les petits hôtels trouvent peu d'acheteurs : ils se vendent moins cher, à bénéfice égal. */
const STANDARD_ROOMS = 32;
const SIZE_PREMIUM = 0.1;
/** Un acheteur ne déduit pas toute la rénovation : il l'étalera sur plusieurs années. */
const BACKLOG_SHARE = 0.75;
/** Les prix des hôtels exagèrent les hauts et les bas du tourisme : 20 % de clients en moins, 36 % de valeur. */
const CYCLE_AMPLIFICATION = 2;
/** Un point de taux en plus fait baisser les prix de 5 % : les acheteurs empruntent moins. */
const RATE_SENSITIVITY = 5;

/** Un hôtel se vend ce nombre d'années de bénéfice : chaque doublement de taille le fait monter. */
export const getValuationMultiple = (building: HotelBuilding, { data }: HotelContext): number =>
  getDestination(data, building).valuationMultiple *
  (1 + SIZE_PREMIUM * Math.log2(building.rooms / STANDARD_ROOMS));

/** Prix payés par les acheteurs, 1 = une année ordinaire : ils baissent en récession et avec des taux élevés. */
const getPriceClimate = ({ data, tourismIndex, marketRate }: HotelContext): number =>
  tourismIndex ** CYCLE_AMPLIFICATION *
  (1 - RATE_SENSITIVITY * (marketRate - data.rules.loan.marketRate));

/** Prix de marché : un multiple du bénéfice normal, moins une part des travaux à prévoir. */
export function getHotelValue(building: HotelBuilding, context: HotelContext): number {
  const { data, priceLevel } = context;
  const destination = getDestination(data, building);
  const category = getCategory(data, building.stars);
  const climate = getPriceClimate(context);
  const walls =
    building.rooms *
    category.constructionCost *
    destination.wallsFactor *
    WALLS_SHARE *
    climate *
    priceLevel;
  const goingConcern =
    getNormalAnnualProfit(building, context) * getValuationMultiple(building, context) * climate;
  return Math.max(
    walls * 0.5,
    Math.max(walls, goingConcern) - BACKLOG_SHARE * getRenovationBacklog(building, context),
  );
}

// ---------------------------------------------------------------------------
// Note et usure
// ---------------------------------------------------------------------------

/** Note vers laquelle l'hôtel se dirige avec ses réglages, au prix donné. */
export function getTargetRating(hotel: Hotel, priceRatio: number, context: HotelContext): number {
  const { data, talents } = context;
  const hasRestaurant = hotel.amenityIds.includes('restaurant');
  const isNoisy = hotel.project !== null && hotel.project.closedShare < 1;
  const price = clamp(
    -PRICE_RATING * (priceRatio - 1),
    PRICE_RATING_RANGE.min,
    PRICE_RATING_RANGE.max,
  );
  return clamp(
    BASE_RATING +
      getCategory(data, hotel.stars).ratingOffset +
      CONDITION_RATING * hotel.condition +
      requireById(data.services, hotel.policies.serviceId).rating +
      sum(getAmenities(hotel, data).map(({ rating }) => rating)) +
      sumTalentEffect(talents, 'rating') +
      (hasRestaurant ? sumTalentEffect(talents, 'restaurantRating') : 0) +
      price +
      (isNoisy ? WORKS_NOISE_RATING : 0),
    1,
    MAX_RATING,
  );
}

/** Note vers laquelle l'hôtel tend avec ses réglages, en moyenne sur une année d'ouverture. */
export function getExpectedRating(hotel: Hotel, context: HotelContext): number {
  const referencePrice = getReferencePrice(hotel, context);
  const targets = ALL_YEAR.map((month) => forecastMonth(hotel, month, context))
    .filter(({ isClosed }) => !isClosed)
    .map(({ price }) => getTargetRating(hotel, price / referencePrice, context));
  return targets.length > 0 ? sum(targets) / targets.length : hotel.rating;
}

/** Année ordinaire une fois la note stabilisée : ce que valent vraiment les réglages actuels. */
export const forecastSettledYear = (hotel: Hotel, context: HotelContext) =>
  forecastMonths({ ...hotel, rating: getExpectedRating(hotel, context) }, ALL_YEAR, context);

/** Usure d'un mois : les clients fatiguent les murs, l'entretien les préserve. */
export function getMonthlyWear(hotel: Hotel, occupancy: number, context: HotelContext): number {
  const { data, talents } = context;
  return (
    BASE_WEAR *
    (0.5 + (0.5 * occupancy) / USUAL_OCCUPANCY) *
    requireById(data.upkeeps, hotel.policies.upkeepId).wearFactor *
    (1 + requireById(data.styles, hotel.styleId).wearRate) *
    (1 + sumTalentEffect(talents, 'wearRate'))
  );
}

// ---------------------------------------------------------------------------
// Travaux
// ---------------------------------------------------------------------------

/** Part d'une rénovation payée même si presque rien n'est usé : décoration, études, échafaudages. */
const RENOVATION_FIXED_SHARE = 0.15;
const RENOVATION_MONTHS = { min: 2, whenWornOut: 3 };
const EXTENSION_MONTHS = 8;
/** Au-delà, l'hôtel est comme neuf. */
const RENOVATED_CONDITION = 0.97;

export interface ProjectQuote {
  cost: number;
  months: number;
  closedShare: number;
}

/** Catégorie au-dessus de celle de l'hôtel ; undefined pour un Palace. */
export const getNextCategory = (
  { stars }: Pick<HotelBuilding, 'stars'>,
  data: HotelData,
): HotelCategory | undefined => data.categories.find((category) => category.stars === stars + 1);

/** Prix de l'installation d'un équipement, selon la taille et la catégorie de l'hôtel. */
function getAmenityCost(
  { stars, rooms, destinationId }: Pick<HotelBuilding, 'stars' | 'rooms' | 'destinationId'>,
  amenityId: string,
  { data, priceLevel }: HotelContext,
): number {
  const { baseCost, costPerRoom } = requireById(data.amenities, amenityId);
  return (
    (baseCost + rooms * costPerRoom) *
    getCategory(data, stars).equipmentFactor *
    requireById(data.destinations, destinationId).wallsFactor *
    priceLevel
  );
}

/** Prix de `rooms` chambres neuves, terrain compris. */
const getRoomsCost = (
  { stars, destinationId }: Pick<HotelBuilding, 'stars' | 'destinationId'>,
  rooms: number,
  { data, priceLevel }: HotelContext,
): number =>
  rooms *
  getCategory(data, stars).constructionCost *
  requireById(data.destinations, destinationId).wallsFactor *
  priceLevel;

/** Devis d'un chantier : prix, durée et chambres fermées. */
export function getProjectQuote(
  hotel: HotelBuilding,
  work: HotelWork,
  context: HotelContext,
): ProjectQuote {
  const { data, talents, priceLevel } = context;
  const { costFactor, wallsFactor } = getDestination(data, hotel);
  const withTalents = (cost: number, months: number, closedShare: number): ProjectQuote => ({
    cost: cost * (1 + sumTalentEffect(talents, 'projectCostRate')),
    months: Math.max(1, Math.round(months * (1 + sumTalentEffect(talents, 'projectDurationRate')))),
    closedShare,
  });

  switch (work.kind) {
    case 'renovation': {
      const wear = 1 - hotel.condition;
      const cost =
        hotel.rooms *
        getCategory(data, hotel.stars).renovationCost *
        (RENOVATION_FIXED_SHARE + (1 - RENOVATION_FIXED_SHARE) * wear) *
        costFactor *
        priceLevel;
      const months = RENOVATION_MONTHS.min + RENOVATION_MONTHS.whenWornOut * wear;
      return work.isPhased ? withTalents(cost, months * 2, 0.5) : withTalents(cost, months, 1);
    }
    case 'upgrade': {
      const next = getNextCategory(hotel, data);
      return withTalents(
        hotel.rooms * (next?.upgradeCost ?? 0) * wallsFactor * priceLevel,
        next?.upgradeMonths ?? 0,
        1,
      );
    }
    case 'extension':
      return withTalents(getRoomsCost(hotel, work.rooms, context), EXTENSION_MONTHS, 0);
    case 'amenity':
      return withTalents(
        getAmenityCost(hotel, work.amenityId, context),
        requireById(data.amenities, work.amenityId).months,
        0,
      );
    case 'construction':
      return withTalents(
        getRoomsCost(hotel, hotel.rooms, context) +
          sum(hotel.amenityIds.map((id) => getAmenityCost(hotel, id, context))),
        data.rules.construction.months,
        1,
      );
  }
}

/** Raison pour laquelle un hôtel ne peut pas être construit ; null si tout est en ordre. */
export function getPlanError(
  { name, destinationId, stars, rooms, styleId, amenityIds }: HotelPlan,
  level: UnlockLevel,
  data: HotelData,
): ActionError | null {
  const { unlockLevel, roomRange } = data.rules.construction;
  const destination = data.destinations.find(({ id }) => id === destinationId);
  const category = data.categories.find((candidate) => candidate.stars === stars);
  const hasUnknownAmenity = amenityIds.some(
    (id, index) => !data.amenities.some((amenity) => amenity.id === id) || amenityIds.indexOf(id) !== index,
  );
  if (
    !destination ||
    !category ||
    hasUnknownAmenity ||
    !data.styles.some(({ id }) => id === styleId)
  ) {
    return 'unknown-option';
  }
  if (level < Math.max(unlockLevel, destination.unlockLevel, category.unlockLevel)) {
    return 'locked-asset';
  }
  if (!normalizeName(name, MAX_NAME_LENGTH)) return 'invalid-name';
  if (!Number.isInteger(rooms) || rooms < roomRange[0] || rooms > roomRange[1]) {
    return 'invalid-amount';
  }
  if (getAppeal(destination, stars) === 0) return 'no-clientele';
  return amenityIds.length < category.minAmenities ? 'missing-amenities' : null;
}

/** Raison pour laquelle un chantier est impossible ; null si tout est en ordre. */
export function getWorkError(
  hotel: Hotel,
  work: HotelWork,
  level: UnlockLevel,
  data: HotelData,
): ActionError | null {
  if (hotel.project) {
    return 'project-in-progress';
  }
  const hasUnknownStyle =
    'styleId' in work && !data.styles.some(({ id }) => id === work.styleId);
  if (hasUnknownStyle) {
    return 'unknown-option';
  }
  switch (work.kind) {
    case 'renovation':
      return hotel.condition > RENOVATED_CONDITION && work.styleId === hotel.styleId
        ? 'nothing-to-renovate'
        : null;
    case 'upgrade': {
      const next = getNextCategory(hotel, data);
      if (!next) return 'unknown-option';
      if (next.unlockLevel > level) return 'locked-asset';
      if (getAppeal(getDestination(data, hotel), next.stars) === 0) return 'no-clientele';
      if (hotel.amenityIds.length < next.minAmenities) return 'missing-amenities';
      return hotel.rating < next.minRating ? 'rating-too-low' : null;
    }
    case 'extension':
      if (!Number.isInteger(work.rooms) || work.rooms < 1) return 'invalid-amount';
      return hotel.rooms + work.rooms > hotel.maxRooms ? 'no-room-to-extend' : null;
    case 'amenity':
      return !data.amenities.some(({ id }) => id === work.amenityId) ||
        hotel.amenityIds.includes(work.amenityId)
        ? 'unknown-option'
        : null;
    case 'construction':
      return 'unknown-option';
  }
}

/** L'hôtel une fois le chantier terminé. */
export function applyWork<H extends HotelBuilding>(hotel: H, work: HotelWork): H {
  switch (work.kind) {
    case 'renovation':
      return { ...hotel, condition: 1, styleId: work.styleId };
    case 'upgrade':
      return {
        ...hotel,
        condition: 1,
        styleId: work.styleId,
        stars: (hotel.stars + 1) as HotelStars,
      };
    case 'extension':
      return { ...hotel, rooms: hotel.rooms + work.rooms };
    case 'amenity':
      return { ...hotel, amenityIds: [...hotel.amenityIds, work.amenityId] };
    case 'construction':
      return hotel;
  }
}

/** Bénéfice annuel en plus, une fois les travaux finis et la note stabilisée. */
export function getWorkGain(hotel: Hotel, work: HotelWork, context: HotelContext): number {
  const idle: Hotel = { ...hotel, project: null };
  return (
    forecastSettledYear(applyWork(idle, work), context).operatingProfit -
    forecastSettledYear(idle, context).operatingProfit
  );
}

// ---------------------------------------------------------------------------
// Tour de jeu
// ---------------------------------------------------------------------------

/** Un hôtel en construction n'a encore ni équipe ni clients. */
const NO_ACTIVITY: HotelResult = {
  isClosed: true,
  occupancy: 0,
  price: 0,
  roomRevenue: 0,
  extraRevenue: 0,
  payroll: 0,
  commissions: 0,
  otherCosts: 0,
  operatingProfit: 0,
};

export const isUnderConstruction = ({ project }: Pick<Hotel, 'project'>): boolean =>
  project?.work.kind === 'construction';

/** Un mois de chantier de plus ; au dernier, l'hôtel profite des travaux. */
function advanceProject(hotel: Hotel): { hotel: Hotel; finishedWork: HotelWork | null } {
  const { project } = hotel;
  if (!project) {
    return { hotel, finishedWork: null };
  }
  if (project.monthsLeft > 1) {
    const monthsLeft = project.monthsLeft - 1;
    return { hotel: { ...hotel, project: { ...project, monthsLeft } }, finishedWork: null };
  }
  return {
    hotel: { ...applyWork(hotel, project.work), project: null },
    finishedWork: project.work,
  };
}

/** Fait vivre un hôtel pendant le mois `month` : clients, note, usure et chantier. */
export function advanceHotel(
  hotel: Hotel,
  month: number,
  context: HotelContext,
  random: RandomGenerator,
): { hotel: Hotel; result: HotelResult; finishedWork: HotelWork | null } {
  // Tirage log-normal recentré : la demande moyenne reste celle annoncée.
  const luck = Math.exp(DEMAND_VOLATILITY * nextGaussian(random) - DEMAND_VOLATILITY ** 2 / 2);
  const ratingNoise = RATING_NOISE * nextGaussian(random);
  if (isUnderConstruction(hotel)) {
    return { ...advanceProject(hotel), result: NO_ACTIVITY };
  }
  const result = forecastMonth(hotel, month % 12, context, luck);

  // Sans client, la note ne bouge pas.
  const priceRatio = result.price / getReferencePrice(hotel, context);
  const rating = result.isClosed
    ? hotel.rating
    : hotel.rating +
      (getTargetRating(hotel, priceRatio, context) - hotel.rating) * RATING_SPEED +
      ratingNoise;

  const entry: HotelMonth = {
    month,
    occupancy: result.occupancy,
    averagePrice: result.price,
    revenue: getRevenue(result),
    operatingProfit: result.operatingProfit,
  };
  const next: Hotel = {
    ...hotel,
    rating: clamp(rating, 1, MAX_RATING),
    condition: Math.max(0, hotel.condition - getMonthlyWear(hotel, result.occupancy, context)),
    bookValue: hotel.bookValue * (1 - context.data.rules.annualDepreciationRate / 12),
    demandBoosts: hotel.demandBoosts.filter(({ lastMonth }) => lastMonth > month),
    recentMonths: [...hotel.recentMonths, entry].slice(-RECENT_MONTHS),
  };

  return { ...advanceProject(next), result };
}

/** Réglages valides : identifiants connus et prix dans les bornes. */
export const areValidPolicies = (policies: HotelPolicies, data: HotelData): boolean =>
  data.services.some(({ id }) => id === policies.serviceId) &&
  data.upkeeps.some(({ id }) => id === policies.upkeepId) &&
  data.channels.some(({ id }) => id === policies.channelId) &&
  Object.values(policies.prices).every(
    (ratio) => ratio >= PRICE_RANGE.min && ratio <= PRICE_RANGE.max,
  );
