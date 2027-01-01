import type {
  ActionError,
  Car,
  CarModel,
  Child,
  EventConditions,
  GameData,
  GameState,
  HomeModel,
  HomeTenure,
  PrivateLife,
  StartingProfile,
} from '../types';
import { getStyleTier } from './character';
import { clamp, getAge, requireById, sum } from './common';
import { calculateMonthlyPayment, getRemainingBalance } from './finance';
import { GAME_DATA, requireOnlyAsset } from './gameData';

// Vie privée : qui vit avec le joueur, où, ce que cela coûte et ce que cela permet.
// Ce fichier ne fait que lire l'état ; `lifeEffects.ts` le change.

type Situation = Omit<GameState, 'ledger'>;

/** Train de vie de départ : il ne change ni les dépenses ni le moral. */
const DEFAULT_LIFESTYLE = 'balanced';
/** Au-delà, un moral n'est plus porté ni plombé davantage par la vie privée. */
const MAX_PRIVATE_MORALE = 15;
/** Les deux premiers enfants comptent pour le moral ; les suivants, surtout pour le budget. */
const MAX_JOYFUL_CHILDREN = 2;

// ---------------------------------------------------------------------------
// Foyer
// ---------------------------------------------------------------------------

/** Vrai si le joueur partage son toit, son loyer et ses courses avec la personne qu'il aime. */
export const livesTogether = ({ love }: Pick<PrivateLife, 'love'>): boolean =>
  love === 'cohabiting' || love === 'married';

export const getChildAge = ({ birthMonth }: Child, month: number): number =>
  Math.floor((month - birthMonth) / 12);

export const getChildrenAtHome = (
  { privateLife, month }: Pick<GameState, 'privateLife' | 'month'>,
  data: GameData = GAME_DATA,
): Child[] =>
  privateLife.children.filter(
    (child) => getChildAge(child, month) < data.privateLife.family.adultAge,
  );

/** Personnes sous le toit du joueur, lui compris. Un enfant attendu a déjà sa chambre. */
export function countHousehold(
  state: Pick<GameState, 'privateLife' | 'month'>,
  data: GameData = GAME_DATA,
): number {
  const { privateLife } = state;
  return (
    1 +
    (livesTogether(privateLife) ? 1 : 0) +
    getChildrenAtHome(state, data).length +
    (privateLife.expectedBirth === null ? 0 : 1) +
    (privateLife.father === 'hosted' ? 1 : 0)
  );
}

// ---------------------------------------------------------------------------
// Logement
// ---------------------------------------------------------------------------

export const getHomeModel = (homeId: string, data: GameData = GAME_DATA): HomeModel =>
  requireById(data.privateLife.homes, homeId);

export const getTenure = (
  { privateLife: { home } }: Pick<GameState, 'privateLife'>,
  data: GameData = GAME_DATA,
): HomeTenure => (home.purchase ? 'owner' : getHomeModel(home.homeId, data).tenure);

/** Vrai s'il reste une place à la maison, dans un logement que l'on peut partager. */
export function hasRoom(state: GameState, data: GameData = GAME_DATA): boolean {
  const { capacity } = getHomeModel(state.privateLife.home.homeId, data);
  return countHousehold(state, data) < capacity;
}

/**
 * Raison pour laquelle le foyer ne peut pas vivre dans ce logement ; null s'il lui convient.
 * Celui qui y vit déjà (`isResident`) peut y rester en vieillissant ou en finissant ses études.
 */
export function getHomeError(
  state: GameState,
  homeId: string,
  data: GameData = GAME_DATA,
  isResident = false,
): ActionError | null {
  const { privateLife, month, startAge, workStatus } = state;
  const { tenure, capacity, maxAge = Infinity, needsCar } = getHomeModel(homeId, data);
  const isAlone = countHousehold(state, data) === 1;
  if (
    (!isResident && getAge(month, startAge) > maxAge) ||
    (!isResident && tenure === 'student' && workStatus !== 'student') ||
    (tenure === 'family' && privateLife.father === 'gone') ||
    (tenure !== 'tenant' && !isAlone) ||
    // Ni colocataires ni résidence étudiante ne veulent d'un chien.
    (tenure !== 'tenant' && tenure !== 'family' && privateLife.dogSince !== null)
  ) {
    return 'home-unavailable';
  }
  if (countHousehold(state, data) > capacity) return 'home-too-small';
  if (needsCar && !privateLife.car) return 'car-required';
  return null;
}

/** Vrai si le foyer tiendrait dans ce logement, quitte à devoir trouver une voiture pour y vivre. */
const wouldSuit = (state: GameState, homeId: string, data: GameData): boolean =>
  [null, 'car-required'].includes(getHomeError(state, homeId, data));

/** Prix d'un logement aujourd'hui : il suit celui des autres biens immobiliers. */
export function getHomePrice(
  homeId: string,
  { prices }: Pick<GameState['market'], 'prices'>,
  data: GameData = GAME_DATA,
): number {
  const { purchase } = getHomeModel(homeId, data);
  const { priceAssetId } = requireOnlyAsset(data, 'home');
  const reference = requireById(data.assets, priceAssetId);
  const initialPrice = 'initialPrice' in reference ? reference.initialPrice : 1;
  return ((purchase?.price ?? 0) * prices[priceAssetId]) / initialPrice;
}

/** Part du joueur dans le logement qu'il possède, crédit déduit ; 0 pour un locataire. */
export function getHomeEquity(
  { privateLife: { home }, market }: Pick<GameState, 'privateLife' | 'market'>,
  data: GameData = GAME_DATA,
): number {
  if (!home.purchase) {
    return 0;
  }
  const { share, loan } = home.purchase;
  const debt = loan ? getRemainingBalance(loan.terms, loan.monthsPaid) : 0;
  return getHomePrice(home.homeId, market, data) * share - debt;
}

/** Voiture que le joueur possède depuis avant le début de sa partie. */
export const createOldCar = (carId: string, data: GameData = GAME_DATA): Car => ({
  carId,
  sinceMonth: -data.privateLife.carRules.startingAgeMonths,
  price: getCarModel(carId, data).price,
  lease: null,
});

/** Situation de départ d'un personnage : seul, avec le logement et la voiture de son profil. */
export const createPrivateLife = (
  { homeId, carId }: Pick<StartingProfile, 'homeId' | 'carId'>,
  data: GameData = GAME_DATA,
): PrivateLife => ({
  love: 'single',
  loveSince: 0,
  partner: null,
  pastPartners: [],
  children: [],
  expectedBirth: null,
  home: { homeId, sinceMonth: 0, purchase: null },
  car: carId ? createOldCar(carId, data) : null,
  dogSince: null,
  lifestyleId: DEFAULT_LIFESTYLE,
  father: 'well',
  abroadUntil: null,
  moveHistory: {},
});

/** Mensualité du crédit de la résidence principale, pour la part du joueur. */
export function getHomeLoanPayment({ privateLife }: Pick<GameState, 'privateLife'>): number {
  const loan = privateLife.home.purchase?.loan;
  return loan ? calculateMonthlyPayment(loan.terms) : 0;
}

// ---------------------------------------------------------------------------
// Voiture
// ---------------------------------------------------------------------------

export const getCarModel = (carId: string, data: GameData = GAME_DATA): CarModel =>
  requireById(data.privateLife.cars, carId);

/** Prix de revente d'une voiture achetée : elle perd surtout la première année. 0 en location. */
export function getCarValue(
  { price, sinceMonth }: Car,
  month: number,
  data: GameData = GAME_DATA,
): number {
  const { firstYearLoss, annualLoss } = data.privateLife.carRules;
  const years = (month - sinceMonth) / 12;
  return years < 1
    ? price * (1 - firstYearLoss * years)
    : price * (1 - firstYearLoss) * (1 - annualLoss) ** (years - 1);
}

// ---------------------------------------------------------------------------
// Budget et moral
// ---------------------------------------------------------------------------

/** Dépenses du mois par poste, en euros d'aujourd'hui. Seul `temporary` peut être négatif. */
export interface ExpenseBreakdown {
  /** Courses, énergie, sorties, abonnements : ce que règle le train de vie. */
  daily: number;
  housing: number;
  car: number;
  children: number;
  dog: number;
  /** Variations passagères : une mensualité, un arrangement, une facture étalée. */
  temporary: number;
}

/** Ce que devient une dépense du quotidien d'une personne seule, selon le train de vie et le couple. */
export function getDailyFactor(
  { privateLife }: Pick<GameState, 'privateLife'>,
  data: GameData = GAME_DATA,
): number {
  const { lifestyles, couple } = data.privateLife;
  const { dailyFactor } = requireById(lifestyles, privateLife.lifestyleId);
  return dailyFactor * (livesTogether(privateLife) ? couple.dailyShare : 1);
}

/**
 * Loyer d'un locataire, ou charges d'un propriétaire, pour la part du joueur. `isRenting` compte
 * un loyer dans tous les cas : c'est ce que paierait la même vie sans l'achat du logement.
 */
export function getHousingCost(
  { privateLife, market }: Pick<GameState, 'privateLife' | 'market'>,
  data: GameData = GAME_DATA,
  isRenting = !privateLife.home.purchase,
): number {
  const { monthlyRent, purchase } = getHomeModel(privateLife.home.homeId, data);
  const cost = isRenting ? monthlyRent : (purchase?.monthlyCharges ?? 0);
  const share = livesTogether(privateLife) ? data.privateLife.couple.housingShare : 1;
  return cost * share * market.priceLevel;
}

/** Ce que coûte chaque mois au joueur un enfant de cet âge. Un parent seul paie davantage. */
export function getChildCost(
  age: number,
  { privateLife, market }: Pick<GameState, 'privateLife' | 'market'>,
  data: GameData = GAME_DATA,
): number {
  const { costs, soloCostRate } = data.privateLife.family;
  const cost = costs.find(({ untilAge }) => age < untilAge)?.monthlyCost ?? 0;
  return cost * (livesTogether(privateLife) ? 1 : soloCostRate) * market.priceLevel;
}

export function getExpenseBreakdown(
  state: Situation,
  data: GameData = GAME_DATA,
  isRenting = !state.privateLife.home.purchase,
): ExpenseBreakdown {
  const { privateLife, market, modifiers, baseExpenses } = state;
  const { car, dogSince } = privateLife;
  return {
    daily: baseExpenses * getDailyFactor(state, data),
    housing: getHousingCost(state, data, isRenting),
    car: car
      ? getCarModel(car.carId, data).monthlyCost * market.priceLevel +
        (car.lease?.monthlyPayment ?? 0)
      : 0,
    children: sum(
      getChildrenAtHome(state, data).map((child) =>
        getChildCost(getChildAge(child, state.month), state, data),
      ),
    ),
    dog: dogSince === null ? 0 : data.privateLife.dog.monthlyCost * market.priceLevel,
    temporary: sum(modifiers.map(({ monthlyExpenses }) => monthlyExpenses)),
  };
}

/** Points que la vie privée ajoute au moral habituel du joueur. */
export function getPrivateMorale(state: Situation, data: GameData = GAME_DATA): number {
  const { love, home, car, dogSince, lifestyleId } = state.privateLife;
  const { couple, family, lifestyles, dog } = data.privateLife;
  const children = Math.min(MAX_JOYFUL_CHILDREN, getChildrenAtHome(state, data).length);
  return clamp(
    couple.morale[love] +
      getHomeModel(home.homeId, data).morale +
      (car ? getCarModel(car.carId, data).morale : 0) +
      children * family.morale +
      (dogSince === null ? 0 : dog.morale) +
      requireById(lifestyles, lifestyleId).morale,
    -MAX_PRIVATE_MORALE,
    MAX_PRIVATE_MORALE,
  );
}

// ---------------------------------------------------------------------------
// Conditions des événements et des démarches
// ---------------------------------------------------------------------------

/** Enfants dont une carte peut parler ; un seul si l'histoire a déjà commencé avec lui. */
export function getConcernedChildren(
  { childAge }: EventConditions,
  { privateLife, month }: GameState,
  child?: string,
): Child[] {
  if (!childAge) {
    return [];
  }
  const [min, max] = childAge;
  return privateLife.children.filter((candidate) => {
    const age = getChildAge(candidate, month);
    return age >= min && age <= max && (child === undefined || candidate.firstName === child);
  });
}

const fitsCar = (
  wanted: EventConditions['car'],
  car: Car | null,
  month: number,
): boolean => {
  switch (wanted) {
    case undefined:
      return true;
    case 'none':
      return car === null;
    case 'any':
      return car !== null;
    case 'owned':
      return car !== null && car.lease === null;
    case 'leased':
      return car !== null && car.lease !== null;
    case 'lease-over':
      return car !== null && car.lease !== null && car.lease.lastMonth <= month;
  }
};

/** Absent des conditions, un critère accepte tout. */
const includes = <T>(allowed: T[] | undefined, value: T): boolean =>
  allowed === undefined || allowed.includes(value);
const matches = (wanted: boolean | undefined, value: boolean): boolean =>
  wanted === undefined || wanted === value;

/** Vrai si des conditions ne contredisent en rien la vie privée du joueur. */
export function fitsPrivateLife(
  conditions: EventConditions,
  state: GameState,
  data: GameData,
  child?: string,
): boolean {
  const { privateLife, month } = state;
  const { love, loveSince, home, car, children } = privateLife;
  const {
    minLoveMonths = 0,
    minCarMonths = 0,
    minChildren = 0,
    maxChildren = Infinity,
    minChildrenAtHome = 0,
    maxChildrenAtHome = Infinity,
    minStyle = 1,
    maxStyle = 4,
  } = conditions;
  const homeModel = getHomeModel(home.homeId, data);
  const atHome = getChildrenAtHome(state, data).length;
  const style = getStyleTier(state.character, data);
  return (
    includes(conditions.love, love) &&
    month - loveSince >= minLoveMonths &&
    includes(conditions.tenures, getTenure(state, data)) &&
    includes(conditions.homeIds, home.homeId) &&
    (conditions.building === undefined || conditions.building === homeModel.building) &&
    matches(conditions.isJointOwner, home.purchase !== null && home.purchase.share < 1) &&
    matches(conditions.homeNeedsCar, homeModel.needsCar ?? false) &&
    matches(conditions.hasRoom, hasRoom(state, data)) &&
    (conditions.suitsHome === undefined ||
      wouldSuit(state, conditions.suitsHome, data)) &&
    fitsCar(conditions.car, car, month) &&
    (conditions.carIds === undefined ||
      (car !== null && conditions.carIds.includes(car.carId))) &&
    (minCarMonths === 0 || (car !== null && month - car.sinceMonth >= minCarMonths)) &&
    children.length >= minChildren &&
    children.length <= maxChildren &&
    atHome >= minChildrenAtHome &&
    atHome <= maxChildrenAtHome &&
    (!conditions.childAge || getConcernedChildren(conditions, state, child).length > 0) &&
    matches(conditions.isExpecting, privateLife.expectedBirth !== null) &&
    matches(conditions.hasDog, privateLife.dogSince !== null) &&
    includes(conditions.lifestyleIds, privateLife.lifestyleId) &&
    includes(conditions.father, privateLife.father) &&
    style >= minStyle &&
    style <= maxStyle
  );
}

/** Vrai si le joueur est là où la carte se passe : une histoire d'ici attend son retour. */
export function fitsPlace(
  { place = 'home' }: EventConditions,
  { privateLife }: GameState,
): boolean {
  return place === 'anywhere' || (place === 'abroad') === (privateLife.abroadUntil !== null);
}
