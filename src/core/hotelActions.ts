import type {
  ActionError,
  ActionResult,
  GameData,
  GameState,
  Hotel,
  HotelBuilding,
  HotelFinancing,
  HotelGroup,
  HotelListing,
  HotelPlan,
  HotelPolicies,
  HotelWork,
} from '../types';
import { fail, isPositiveAmount, normalizeName, remember, succeed, sum } from './common';
import { calculateDividendTax } from './finance';
import { GAME_DATA, requireOnlyAsset } from './gameData';
import {
  areValidPolicies,
  getHotelValue,
  getPlanError,
  getProjectQuote,
  getWorkError,
  isUnderConstruction,
  MAX_NAME_LENGTH,
  type HotelContext,
  type ProjectQuote,
} from './hotel';
import {
  createHotel,
  createHotelGroup,
  createLoan,
  createNeutralContext,
  getHotelContext,
  getHotelDebt,
  getLoanCapacity,
  getSaleProceeds,
  isAffordable,
  removeHotel,
  replaceHotel,
  splitWithdrawal,
} from './hotelGroup';
import {
  DISCOUNTS,
  getAuditCost,
  getEstimatedValue,
  getKnownBuilding,
  negotiate,
} from './hotelMarket';
import { recordFlow } from './ledger';
import { createRandom } from './market';
import { isAssetUnlocked } from './unlocks';

// Décisions du joueur pour son groupe hôtelier. Chacune vérifie les règles, puis renvoie
// un nouvel état. L'argent vient toujours de la trésorerie du groupe, jamais du compte courant.

/** Note d'un hôtel le jour de son ouverture : personne ne le connaît encore. */
const OPENING_RATING = 7.5;
/** Un terrain choisi par le groupe garde de la place pour s'agrandir de moitié. */
const PLAN_ROOM_RESERVE = 1.5;

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------

/** Vérifications communes à toutes les décisions : partie en cours et groupe déjà fondé. */
function withGroup(
  state: GameState,
  data: GameData,
  decide: (group: HotelGroup, context: HotelContext) => ActionResult,
): ActionResult {
  if (state.status === 'bankrupt') {
    return fail('game-over');
  }
  const { hotelGroup, market } = state;
  return hotelGroup
    ? decide(hotelGroup, getHotelContext(hotelGroup, market.priceLevel, data.hotels))
    : fail('no-hotel-group');
}

const withHotel = (
  state: GameState,
  data: GameData,
  hotelId: string,
  decide: (hotel: Hotel, group: HotelGroup, context: HotelContext) => ActionResult,
): ActionResult =>
  withGroup(state, data, (group, context) => {
    const hotel = group.hotels.find(({ id }) => id === hotelId);
    return hotel ? decide(hotel, group, context) : fail('unknown-hotel');
  });

const withListing = (
  state: GameState,
  data: GameData,
  listingId: string,
  decide: (listing: HotelListing, group: HotelGroup, context: HotelContext) => ActionResult,
): ActionResult =>
  withGroup(state, data, (group, context) => {
    const listing = group.listings.find(({ id }) => id === listingId);
    return listing ? decide(listing, group, context) : fail('unknown-hotel');
  });

const setGroup = (state: GameState, hotelGroup: HotelGroup): GameState => ({
  ...state,
  hotelGroup,
});

const replaceListing = (group: HotelGroup, listing: HotelListing): HotelGroup => ({
  ...group,
  listings: group.listings.map((current) => (current.id === listing.id ? listing : current)),
});

/** Règle une dépense courante, déduite du bénéfice imposable. */
const payExpense = (group: HotelGroup, amount: number): HotelGroup => ({
  ...group,
  cash: group.cash - amount,
  currentYear: {
    ...group.currentYear,
    taxableProfit: group.currentYear.taxableProfit - amount,
  },
});

function getFinancingError(
  { borrowed, durationMonths }: HotelFinancing,
  maxLoan: number,
  data: GameData,
): ActionError | null {
  if (!Number.isFinite(borrowed) || borrowed < 0) return 'invalid-amount';
  if (borrowed === 0) return null;
  if (!data.hotels.rules.loan.durations.includes(durationMonths)) return 'invalid-loan-duration';
  return borrowed > maxLoan ? 'loan-too-large' : null;
}

/**
 * Le groupe juste après une décision qui lui coûte `amount`, pour en montrer les conséquences avant
 * de la prendre. S'il manque de l'argent, on suppose que le joueur l'apporte. Un hôtel à vendre
 * reste tel que le joueur le connaît. null si la décision est impossible.
 */
export function previewGroup(
  state: GameState,
  amount: number,
  action: (state: GameState) => ActionResult,
): HotelGroup | null {
  const { hotelGroup } = state;
  if (!hotelGroup) {
    return null;
  }
  const result = action(
    setGroup(state, {
      ...hotelGroup,
      cash: Math.max(hotelGroup.cash, Math.ceil(amount)),
      listings: hotelGroup.listings.map((listing) => ({ ...listing, ...getKnownBuilding(listing) })),
    }),
  );
  return result.ok ? result.state.hotelGroup : null;
}

// ---------------------------------------------------------------------------
// Groupe et trésorerie
// ---------------------------------------------------------------------------

/** Part du crédit maximal conseillée au joueur : une première auberge y survit à une récession. */
export const SENSIBLE_LOAN_SHARE = 0.6;

/** Petite auberge à vendre, telle qu'on en trouve en moyenne dans les annonces. */
const STARTER_INN = { stars: 2, rooms: 7, condition: 0.55, rating: 7 } as const;

/** Apport moyen pour une première auberge : prix et frais, moins un crédit raisonnable. */
export function getStarterBudget(
  { unlockedLevel, market }: Pick<GameState, 'unlockedLevel' | 'market'>,
  data: GameData = GAME_DATA,
): number {
  const { destinations, styles, rules } = data.hotels;
  const context = createNeutralContext(market.priceLevel, data.hotels);
  const budgets = destinations
    .filter(({ unlockLevel }) => unlockLevel <= unlockedLevel)
    .map((destination) => {
      const inn: HotelBuilding = {
        ...STARTER_INN,
        id: 'inn',
        name: '',
        destinationId: destination.id,
        maxRooms: STARTER_INN.rooms,
        styleId: styles[0].id,
        amenityIds: [],
      };
      const price = getHotelValue(inn, context);
      const loan = getLoanCapacity(inn, price, Math.max(...rules.loan.durations), context);
      return price * (1 + rules.purchaseFeeRate) - loan * SENSIBLE_LOAN_SHARE;
    });
  return sum(budgets) / budgets.length;
}

/** Fonde le groupe avec un premier apport, prélevé sur le compte courant du joueur. */
export function foundHotelGroup(
  state: GameState,
  name: string,
  contribution: number,
  data: GameData = GAME_DATA,
): ActionResult {
  if (state.status === 'bankrupt') return fail('game-over');
  if (state.hotelGroup) return fail('hotel-group-exists');
  const asset = requireOnlyAsset(data, 'hotelGroup');
  if (!isAssetUnlocked(asset, state.unlockedLevel)) return fail('locked-asset');
  const groupName = normalizeName(name, MAX_NAME_LENGTH);
  if (!groupName) return fail('invalid-name');
  if (!isPositiveAmount(contribution)) return fail('invalid-amount');
  if (contribution > state.cash) return fail('insufficient-funds');

  const random = createRandom(state.randomStates.hotels);
  const hotelGroup = createHotelGroup(
    groupName,
    contribution,
    {
      month: state.month,
      level: state.unlockedLevel,
      phase: state.market.phase,
      priceLevel: state.market.priceLevel,
    },
    data.hotels,
    random,
  );
  const next = recordFlow(
    {
      ...state,
      cash: state.cash - contribution,
      hotelGroup,
      randomStates: { ...state.randomStates, hotels: random.getState() },
    },
    asset.id,
    -contribution,
  );
  return succeed(remember(next, { kind: 'group-founded', name: groupName }));
}

/** Verse de l'argent personnel au groupe. Le joueur pourra le reprendre sans impôt. */
export const contributeToGroup = (
  state: GameState,
  amount: number,
  data: GameData = GAME_DATA,
): ActionResult =>
  withGroup(state, data, (group) => {
    if (!isPositiveAmount(amount)) return fail('invalid-amount');
    if (amount > state.cash) return fail('insufficient-funds');
    const next = {
      ...state,
      cash: state.cash - amount,
      hotelGroup: {
        ...group,
        cash: group.cash + amount,
        shareholderLoan: group.shareholderLoan + amount,
      },
    };
    return succeed(recordFlow(next, requireOnlyAsset(data, 'hotelGroup').id, -amount));
  });

/** Sort de l'argent du groupe : d'abord les apports, puis des dividendes imposés. */
export const withdrawFromGroup = (
  state: GameState,
  amount: number,
  data: GameData = GAME_DATA,
): ActionResult =>
  withGroup(state, data, (group) => {
    if (!isPositiveAmount(amount)) return fail('invalid-amount');
    if (amount > group.cash) return fail('insufficient-group-funds');
    const { repaid, dividend } = splitWithdrawal(group, amount);
    const tax = calculateDividendTax(dividend);
    const next = {
      ...state,
      cash: state.cash + amount - tax,
      hotelGroup: {
        ...group,
        cash: group.cash - amount,
        shareholderLoan: group.shareholderLoan - repaid,
      },
    };
    return succeed(
      recordFlow(next, requireOnlyAsset(data, 'hotelGroup').id, amount - tax, { taxes: tax }),
    );
  });

// ---------------------------------------------------------------------------
// Annonces
// ---------------------------------------------------------------------------

/** Paie un expert pour connaître l'état réel d'un hôtel à vendre. */
export const auditListing = (
  state: GameState,
  listingId: string,
  data: GameData = GAME_DATA,
): ActionResult =>
  withListing(state, data, listingId, (listing, group, context) => {
    if (listing.isAudited) return fail('already-audited');
    const cost = getAuditCost(listing, context);
    if (!isAffordable(group, -cost)) return fail('insufficient-group-funds');
    const audited = replaceListing(group, { ...listing, isAudited: true });
    return succeed(setGroup(state, payExpense(audited, cost)));
  });

/** Demande une remise, une seule fois par annonce : ensuite, le prix est ferme. */
export const negotiateListing = (
  state: GameState,
  listingId: string,
  discount: number,
  data: GameData = GAME_DATA,
): ActionResult =>
  withListing(state, data, listingId, (listing, group, context) => {
    if (listing.negotiation) return fail('price-is-final');
    if (!DISCOUNTS.some((allowed) => allowed === discount)) return fail('unknown-option');
    const random = createRandom(state.randomStates.hotels);
    const answered = negotiate(listing, discount, state.month, context, random);
    return succeed({
      ...setGroup(state, replaceListing(group, answered)),
      randomStates: { ...state.randomStates, hotels: random.getState() },
    });
  });

/** Ce que la banque accepte de financer : la valeur qu'elle retient et son crédit maximal. */
export interface LoanOffer {
  value: number;
  maxLoan: number;
}

/** Prix, frais et crédit possible pour un hôtel à vendre. */
export function getPurchaseQuote(
  listing: HotelListing,
  durationMonths: number,
  context: HotelContext,
): LoanOffer & { price: number; fees: number } {
  // La banque fait sa propre estimation : elle ne finance pas un prix trop élevé.
  const value = Math.min(listing.price, getEstimatedValue(listing, context));
  return {
    price: listing.price,
    fees: listing.price * context.data.rules.purchaseFeeRate,
    value,
    maxLoan: getLoanCapacity(listing, value, durationMonths, context),
  };
}

/** Achète un hôtel : l'apport et les frais sortent de la trésorerie, le reste est emprunté. */
export const buyHotel = (
  state: GameState,
  listingId: string,
  financing: HotelFinancing,
  data: GameData = GAME_DATA,
): ActionResult =>
  withListing(state, data, listingId, (listing, group, context) => {
    const { borrowed, durationMonths } = financing;
    const { price, fees, value, maxLoan } = getPurchaseQuote(listing, durationMonths, context);
    const error = getFinancingError(financing, maxLoan, data);
    if (error) return fail(error);
    const cost = price + fees;
    if (!isAffordable(group, borrowed - cost)) return fail('insufficient-group-funds');

    const { id, name, destinationId, stars, rooms, maxRooms } = listing;
    const { styleId, amenityIds, condition, rating } = listing;
    const building: HotelBuilding = {
      id,
      name,
      destinationId,
      stars,
      rooms,
      maxRooms,
      styleId,
      amenityIds,
      condition,
      rating,
    };
    const loan = createLoan(borrowed, value, durationMonths, context);
    const hotel = createHotel(building, { openingMonth: state.month, cost, loan }, data.hotels);
    const next = setGroup(state, {
      ...group,
      cash: group.cash + borrowed - cost,
      hotels: [...group.hotels, hotel],
      listings: group.listings.filter((current) => current.id !== id),
    });
    return succeed(
      remember(next, {
        kind: 'hotel-opened',
        isNew: false,
        hotelName: name,
        destinationId,
        stars,
        rooms,
        amount: price,
      }),
    );
  });

// ---------------------------------------------------------------------------
// Construction
// ---------------------------------------------------------------------------

/** L'hôtel que donnera un projet de construction, le jour de son ouverture. */
export const createBuilding = (plan: HotelPlan, id = 'plan'): HotelBuilding => ({
  ...plan,
  id,
  maxRooms: Math.round(plan.rooms * PLAN_ROOM_RESERVE),
  condition: 1,
  rating: OPENING_RATING,
});

/** Devis d'une construction et crédit possible : la banque ne finance que le chantier. */
export function getPlanQuote(
  plan: HotelPlan,
  durationMonths: number,
  context: HotelContext,
): ProjectQuote & LoanOffer {
  const building = createBuilding(plan);
  const quote = getProjectQuote(building, { kind: 'construction' }, context);
  return {
    ...quote,
    value: quote.cost,
    maxLoan: getLoanCapacity(building, quote.cost, durationMonths, context),
  };
}

/** Lance la construction d'un hôtel. Les mensualités commencent tout de suite. */
export const buildHotel = (
  state: GameState,
  plan: HotelPlan,
  financing: HotelFinancing,
  data: GameData = GAME_DATA,
): ActionResult =>
  withGroup(state, data, (group, context) => {
    const planError = getPlanError(plan, state.unlockedLevel, data.hotels);
    if (planError) return fail(planError);
    const { borrowed, durationMonths } = financing;
    const { cost, months, closedShare, maxLoan } = getPlanQuote(plan, durationMonths, context);
    const error = getFinancingError(financing, maxLoan, data);
    if (error) return fail(error);
    if (!isAffordable(group, borrowed - cost)) return fail('insufficient-group-funds');

    const building = createBuilding(
      { ...plan, name: normalizeName(plan.name, MAX_NAME_LENGTH) },
      `hotel-${group.nextHotelNumber}`,
    );
    const loan = createLoan(borrowed, cost, durationMonths, context);
    const openingMonth = state.month + months;
    const hotel: Hotel = {
      ...createHotel(building, { openingMonth, cost, loan }, data.hotels),
      project: {
        work: { kind: 'construction' },
        cost,
        totalMonths: months,
        monthsLeft: months,
        closedShare,
      },
    };
    return succeed(
      setGroup(state, {
        ...group,
        cash: group.cash + borrowed - cost,
        hotels: [...group.hotels, hotel],
        nextHotelNumber: group.nextHotelNumber + 1,
      }),
    );
  });

// ---------------------------------------------------------------------------
// Gestion d'un hôtel
// ---------------------------------------------------------------------------

export const renameHotel = (
  state: GameState,
  hotelId: string,
  input: string,
  data: GameData = GAME_DATA,
): ActionResult =>
  withHotel(state, data, hotelId, (hotel, group) => {
    const name = normalizeName(input, MAX_NAME_LENGTH);
    return name
      ? succeed(setGroup(state, replaceHotel(group, { ...hotel, name })))
      : fail('invalid-name');
  });

/** Applique les mêmes réglages à un ou plusieurs hôtels. */
export const setHotelPolicies = (
  state: GameState,
  hotelIds: string[],
  policies: HotelPolicies,
  data: GameData = GAME_DATA,
): ActionResult =>
  withGroup(state, data, (group) => {
    if (!hotelIds.every((hotelId) => group.hotels.some(({ id }) => id === hotelId))) {
      return fail('unknown-hotel');
    }
    if (!areValidPolicies(policies, data.hotels)) return fail('unknown-option');
    const hotels = group.hotels.map((hotel) =>
      hotelIds.includes(hotel.id) ? { ...hotel, policies } : hotel,
    );
    return succeed(setGroup(state, { ...group, hotels }));
  });

/** Lance des travaux, payés d'avance par la trésorerie du groupe. */
export const startHotelWork = (
  state: GameState,
  hotelId: string,
  work: HotelWork,
  data: GameData = GAME_DATA,
): ActionResult =>
  withHotel(state, data, hotelId, (hotel, group, context) => {
    const error = getWorkError(hotel, work, state.unlockedLevel, data.hotels);
    if (error) return fail(error);
    const { cost, months, closedShare } = getProjectQuote(hotel, work, context);
    if (!isAffordable(group, -cost)) return fail('insufficient-group-funds');
    const changed: Hotel = {
      ...hotel,
      project: { work, cost, totalMonths: months, monthsLeft: months, closedShare },
      costBasis: hotel.costBasis + cost,
      bookValue: hotel.bookValue + cost,
    };
    return succeed(
      setGroup(state, { ...replaceHotel(group, changed), cash: group.cash - cost }),
    );
  });

/** Crédit possible sur un hôtel du groupe. Un chantier de construction n'est pas une garantie. */
export function getRefinancingOffer(
  hotel: Hotel,
  durationMonths: number,
  context: HotelContext,
): LoanOffer {
  const value = getHotelValue(hotel, context);
  return {
    value,
    maxLoan: isUnderConstruction(hotel)
      ? 0
      : getLoanCapacity(hotel, value, durationMonths, context),
  };
}

/**
 * Remplace le crédit d'un hôtel par un nouveau. Emprunter plus libère de la trésorerie ;
 * `borrowed` à 0 solde le crédit.
 */
export const refinanceHotel = (
  state: GameState,
  hotelId: string,
  financing: HotelFinancing,
  data: GameData = GAME_DATA,
): ActionResult =>
  withHotel(state, data, hotelId, (hotel, group, context) => {
    const { borrowed, durationMonths } = financing;
    const debt = getHotelDebt(hotel);
    if (borrowed === 0 && debt === 0) return fail('invalid-amount');
    const { value, maxLoan } = getRefinancingOffer(hotel, durationMonths, context);
    const error = getFinancingError(financing, maxLoan, data);
    if (error) return fail(error);
    const fee = borrowed * data.hotels.rules.loan.refinancingFeeRate;
    if (!isAffordable(group, borrowed - debt - fee)) return fail('insufficient-group-funds');
    const loan = createLoan(borrowed, value, durationMonths, context);
    const refinanced = replaceHotel(group, { ...hotel, loan });
    return succeed(
      setGroup(state, payExpense({ ...refinanced, cash: group.cash + borrowed - debt }, fee)),
    );
  });

/** Vend un hôtel à sa valeur de marché et rembourse son crédit. */
export const sellHotel = (
  state: GameState,
  hotelId: string,
  data: GameData = GAME_DATA,
): ActionResult =>
  withHotel(state, data, hotelId, (hotel, group, context) => {
    if (hotel.project) return fail('project-in-progress');
    const sale = getSaleProceeds(hotel, context);
    if (!isAffordable(group, sale.net)) return fail('insufficient-group-funds');
    return succeed(
      remember(setGroup(state, removeHotel(group, hotel, sale)), {
        kind: 'hotel-sold',
        hotelName: hotel.name,
        gain: sale.gain,
        isForced: false,
      }),
    );
  });

// ---------------------------------------------------------------------------
// Siège
// ---------------------------------------------------------------------------

/** Prime d'arrivée d'un membre du siège, aux prix du jour. */
export const getHiringCost = (annualCost: number, { data, priceLevel }: HotelContext): number =>
  (annualCost / 12) * data.rules.hiringBonusMonths * priceLevel;

export const hireTalent = (
  state: GameState,
  talentId: string,
  data: GameData = GAME_DATA,
): ActionResult =>
  withGroup(state, data, (group, context) => {
    if (state.unlockedLevel < data.hotels.rules.headquartersLevel) return fail('locked-asset');
    const talent = data.hotels.talents.find(({ id }) => id === talentId);
    if (!talent) return fail('unknown-option');
    if (group.talentIds.includes(talentId)) return fail('already-hired');
    const cost = getHiringCost(talent.annualCost, context);
    if (!isAffordable(group, -cost)) return fail('insufficient-group-funds');
    const talentIds = [...group.talentIds, talentId];
    return succeed(setGroup(state, payExpense({ ...group, talentIds }, cost)));
  });

export const dismissTalent = (
  state: GameState,
  talentId: string,
  data: GameData = GAME_DATA,
): ActionResult =>
  withGroup(state, data, (group) =>
    group.talentIds.includes(talentId)
      ? succeed(
          setGroup(state, {
            ...group,
            talentIds: group.talentIds.filter((id) => id !== talentId),
          }),
        )
      : fail('unknown-option'),
  );
