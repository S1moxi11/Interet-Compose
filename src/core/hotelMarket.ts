import type {
  Destination,
  HotelBuilding,
  HotelCategory,
  HotelListing,
  HotelSeller,
  UnlockLevel,
} from '../types';
import { clamp, pickWeighted, requireById, sum } from './common';
import { getAppeal, getHotelValue, type HotelContext } from './hotel';
import type { RandomGenerator } from './market';

// Annonces d'hôtels à vendre : tirage, audit et négociation.

/** Nombre d'annonces en même temps : il monte avec le niveau du joueur. */
const getListingLimit = (level: UnlockLevel): number => clamp(level - 2, 3, 5);
const MONTHLY_LISTING_PROBABILITY = 0.45;
const LISTING_MONTHS = { min: 4, max: 10 };

/** Un vendeur sur deux embellit l'état de son hôtel. */
const EMBELLISHED_SHARE = 0.5;
const EMBELLISHMENT = { min: 0.12, max: 0.32 };
const PRICE_NOISE = 0.03;

/** Les palaces changent rarement de mains. */
const RARITY: Record<number, number> = { 2: 3, 3: 4, 4: 3, 5: 1.5, 6: 0.4 };
/** Au niveau 5, une petite auberge au moins est toujours à vendre : c'est par là qu'on commence. */
const INN = { stars: 2, maxRooms: 8, lastLevel: 5 } as const;
const isInn = ({ stars, rooms }: HotelBuilding): boolean =>
  stars === INN.stars && rooms <= INN.maxRooms;

/** Remises que le joueur peut demander. */
export const DISCOUNTS = [0.05, 0.1, 0.15] as const;

const drawBetween = (min: number, max: number, random: RandomGenerator): number =>
  min + (max - min) * random.next();

const drawInteger = (min: number, max: number, random: RandomGenerator): number =>
  min + Math.floor(random.next() * (max - min + 1));

/** Tire `count` éléments différents. */
function drawSome<T>(items: T[], count: number, random: RandomGenerator): T[] {
  const left = [...items];
  const drawn: T[] = [];
  while (drawn.length < count && left.length > 0) {
    drawn.push(...left.splice(Math.floor(random.next() * left.length), 1));
  }
  return drawn;
}

/** Couples destination et catégorie que le niveau du joueur rend accessibles. */
function getOffers(
  level: UnlockLevel,
  { data }: HotelContext,
): { destination: Destination; category: HotelCategory }[] {
  return data.destinations
    .filter(({ unlockLevel }) => unlockLevel <= level)
    .flatMap((destination) =>
      data.categories
        .filter(
          ({ stars, unlockLevel }) =>
            unlockLevel <= level && getAppeal(destination, stars) >= 0.5,
        )
        .map((category) => ({ destination, category })),
    );
}

function drawName(destination: Destination, usedNames: string[], random: RandomGenerator): string {
  const free = destination.hotelNames.filter((name) => !usedNames.includes(name));
  const names = free.length > 0 ? free : destination.hotelNames;
  return names[Math.floor(random.next() * names.length)];
}

/** Prix demandé : la valeur de l'hôtel tel que le vendeur le décrit, plus ou moins sa marge. */
const getAskingPrice = (
  building: HotelBuilding,
  claimedCondition: number,
  { priceFactor }: HotelSeller,
  context: HotelContext,
): number => getHotelValue({ ...building, condition: claimedCondition }, context) * priceFactor;

/** Nouvelle annonce. `mustBeInn` : une petite auberge, à la portée d'un premier achat. */
export function drawListing(
  { id, month, level, usedNames, mustBeInn }: {
    id: string;
    month: number;
    level: UnlockLevel;
    usedNames: string[];
    mustBeInn: boolean;
  },
  context: HotelContext,
  random: RandomGenerator,
): HotelListing {
  const { data } = context;
  const offers = getOffers(level, context).filter(
    ({ category }) => !mustBeInn || category.stars === INN.stars,
  );
  const { destination, category } = pickWeighted(
    offers,
    (offer) => RARITY[offer.category.stars] * getAppeal(offer.destination, offer.category.stars),
    random,
  );
  const seller = pickWeighted(
    data.sellers.filter(({ minStars = 2 }) => minStars <= category.stars),
    ({ weight }) => weight,
    random,
  );

  // Les petits hôtels sont bien plus nombreux que les grands.
  const [minRooms, maxRooms] = category.roomRange;
  const rooms = mustBeInn
    ? drawInteger(minRooms, INN.maxRooms, random)
    : Math.round(minRooms * (maxRooms / minRooms) ** random.next());

  const condition = drawBetween(...seller.conditionRange, random);
  const isEmbellished = random.next() < EMBELLISHED_SHARE;
  const embellishment = drawBetween(EMBELLISHMENT.min, EMBELLISHMENT.max, random);
  const claimedCondition = isEmbellished ? Math.min(1, condition + embellishment) : condition;

  const amenityCount = Math.min(
    data.amenities.length,
    category.minAmenities + (random.next() < 0.35 ? 1 : 0),
  );
  const building: HotelBuilding = {
    id,
    name: drawName(destination, usedNames, random),
    destinationId: destination.id,
    stars: category.stars,
    rooms,
    maxRooms: Math.round(rooms * drawBetween(1, 1.6, random)),
    styleId: data.styles[Math.floor(random.next() * data.styles.length)].id,
    amenityIds: drawSome(data.amenities, amenityCount, random).map((amenity) => amenity.id),
    condition,
    // Une gestion moyenne, et une note qui suit surtout l'état des lieux.
    rating: clamp(
      5.2 + category.ratingOffset + 2.6 * condition + drawBetween(-0.4, 0.8, random),
      4,
      9.2,
    ),
  };
  return {
    ...building,
    sellerId: seller.id,
    price:
      getAskingPrice(building, claimedCondition, seller, context) *
      drawBetween(1 - PRICE_NOISE, 1 + PRICE_NOISE, random),
    claimedCondition,
    isAudited: false,
    negotiation: null,
    listedMonth: month,
    lastMonth: month + drawInteger(LISTING_MONTHS.min, LISTING_MONTHS.max, random),
  };
}

/** Un mois passe : les annonces expirées disparaissent, une nouvelle arrive parfois. */
export function advanceListings(
  { listings, nextNumber, month, level, hotelNames }: {
    listings: HotelListing[];
    nextNumber: number;
    month: number;
    level: UnlockLevel;
    /** Noms des hôtels du groupe. */
    hotelNames: string[];
  },
  context: HotelContext,
  random: RandomGenerator,
): { listings: HotelListing[]; nextNumber: number } {
  const open = listings.filter(({ lastMonth }) => lastMonth >= month);
  if (open.length >= getListingLimit(level) || random.next() >= MONTHLY_LISTING_PROBABILITY) {
    return { listings: open, nextNumber };
  }
  const listing = drawListing(
    {
      id: `hotel-${nextNumber}`,
      month,
      level,
      usedNames: [...hotelNames, ...open.map(({ name }) => name)],
      mustBeInn: level <= INN.lastLevel && !open.some(isInn),
    },
    context,
    random,
  );
  return { listings: [...open, listing], nextNumber: nextNumber + 1 };
}

/** Premières annonces d'un groupe : l'une d'elles est une petite auberge. */
export function createListings(
  month: number,
  level: UnlockLevel,
  context: HotelContext,
  random: RandomGenerator,
): { listings: HotelListing[]; nextNumber: number } {
  const listings: HotelListing[] = [];
  for (let number = 1; number <= getListingLimit(level); number++) {
    listings.push(
      drawListing(
        {
          id: `hotel-${number}`,
          month,
          level,
          usedNames: listings.map(({ name }) => name),
          mustBeInn: number === 1,
        },
        context,
        random,
      ),
    );
  }
  return { listings, nextNumber: listings.length + 1 };
}

// ---------------------------------------------------------------------------
// Audit et négociation
// ---------------------------------------------------------------------------

export function getAuditCost(listing: HotelListing, { data, priceLevel }: HotelContext): number {
  const { baseCost, costPerRoom } = data.rules.audit;
  return (baseCost + costPerRoom * listing.rooms) * priceLevel;
}

/** Vrai si l'audit a montré que le vendeur embellissait l'état de l'hôtel. */
export const hasExposedFlaw = ({ isAudited, claimedCondition, condition }: HotelListing): boolean =>
  isAudited && claimedCondition > condition;

/** Chances, entre 0 et 1, que le vendeur accepte cette remise. */
export function getNegotiationOdds(
  listing: HotelListing,
  discount: number,
  month: number,
  { data }: HotelContext,
): number {
  const { eagerness } = requireById(data.sellers, listing.sellerId);
  const monthsWaiting = month - listing.listedMonth;
  return clamp(
    sum([
      0.55,
      0.6 * eagerness,
      0.03 * monthsWaiting,
      hasExposedFlaw(listing) ? 0.3 : 0,
      -5 * discount,
    ]),
    0.02,
    0.95,
  );
}

/** Une seule tentative par annonce : acceptée ou non, le prix devient définitif. */
export function negotiate(
  listing: HotelListing,
  discount: number,
  month: number,
  context: HotelContext,
  random: RandomGenerator,
): HotelListing {
  const isAccepted = random.next() < getNegotiationOdds(listing, discount, month, context);
  return {
    ...listing,
    price: isAccepted ? listing.price * (1 - discount) : listing.price,
    negotiation: { discount, isAccepted },
  };
}

/** L'hôtel tel que l'acheteur le connaît : l'état annoncé, ou l'état réel après un audit. */
export const getKnownBuilding = (listing: HotelListing): HotelBuilding => ({
  ...listing,
  condition: listing.isAudited ? listing.condition : listing.claimedCondition,
});

export const getEstimatedValue = (listing: HotelListing, context: HotelContext): number =>
  getHotelValue(getKnownBuilding(listing), context);

