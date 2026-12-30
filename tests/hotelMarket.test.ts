import { describe, expect, it } from 'vitest';
import { GAME_DATA } from '../src/core/gameData';
import { getAppeal, getCategory, getDestination, getHotelValue } from '../src/core/hotel';
import { createNeutralContext } from '../src/core/hotelGroup';
import {
  advanceListings,
  createListings,
  DISCOUNTS,
  drawListing,
  getAuditCost,
  getEstimatedValue,
  getKnownBuilding,
  getNegotiationOdds,
  hasExposedFlaw,
  negotiate,
} from '../src/core/hotelMarket';
import { createRandom } from '../src/core/market';
import type { HotelListing, UnlockLevel } from '../src/types';
import { createTestListing } from './fixtures';

const { hotels: data } = GAME_DATA;
const context = createNeutralContext(1, data);
const isInn = ({ stars, rooms }: HotelListing) => stars === 2 && rooms <= 8;

/** Beaucoup d'annonces tirées au même niveau. */
function drawMany(level: UnlockLevel, count: number): HotelListing[] {
  const random = createRandom(level);
  return Array.from({ length: count }, (_, index) =>
    drawListing(
      { id: `hotel-${index}`, month: 100, level, usedNames: [], mustBeInn: false },
      context,
      random,
    ),
  );
}

describe('annonces', () => {
  it.each([5, 6, 7] as const)('ne propose au niveau %i que des hôtels accessibles et cohérents', (level) => {
    for (const listing of drawMany(level, 400)) {
      const destination = getDestination(data, listing);
      const category = getCategory(data, listing.stars);
      expect(destination.unlockLevel).toBeLessThanOrEqual(level);
      expect(category.unlockLevel).toBeLessThanOrEqual(level);
      expect(getAppeal(destination, listing.stars)).toBeGreaterThanOrEqual(0.5);
      expect(destination.hotelNames).toContain(listing.name);
      expect(listing.rooms).toBeGreaterThanOrEqual(category.roomRange[0]);
      expect(listing.rooms).toBeLessThanOrEqual(category.roomRange[1]);
      expect(listing.maxRooms).toBeGreaterThanOrEqual(listing.rooms);
      expect(listing.maxRooms).toBeLessThanOrEqual(Math.round(listing.rooms * 1.6));
      const { minStars = 2 } = data.sellers.find(({ id }) => id === listing.sellerId)!;
      expect(listing.stars).toBeGreaterThanOrEqual(minStars);
      expect(listing.amenityIds.length).toBeGreaterThanOrEqual(category.minAmenities);
      expect(new Set(listing.amenityIds).size).toBe(listing.amenityIds.length);
      expect(listing.condition).toBeGreaterThan(0);
      expect(listing.claimedCondition).toBeGreaterThanOrEqual(listing.condition);
      expect(listing.claimedCondition).toBeLessThanOrEqual(1);
      expect(listing.rating).toBeGreaterThanOrEqual(4);
      expect(listing.rating).toBeLessThanOrEqual(9.2);
      expect(listing).toMatchObject({ isAudited: false, negotiation: null, listedMonth: 100 });
      expect(listing.lastMonth).toBeGreaterThanOrEqual(104);
      expect(listing.lastMonth).toBeLessThanOrEqual(110);
    }
  });

  it('ouvre les palaces et les villes lointaines au niveau 7 seulement', () => {
    const palaces = (level: UnlockLevel) => drawMany(level, 1_000).filter(({ stars }) => stars === 6);
    expect(palaces(6)).toEqual([]);
    expect(palaces(7).length).toBeGreaterThan(0);
    // Un palace reste une rareté.
    expect(palaces(7).length).toBeLessThan(120);
  });

  it('demande le prix de l’hôtel tel que le vendeur le décrit', () => {
    let embellished = 0;
    for (const listing of drawMany(5, 400)) {
      const { priceFactor } = data.sellers.find(({ id }) => id === listing.sellerId)!;
      const claimed = getHotelValue({ ...listing, condition: listing.claimedCondition }, context);
      expect(Math.abs(listing.price / (claimed * priceFactor) - 1)).toBeLessThanOrEqual(0.03);
      if (listing.claimedCondition > listing.condition) {
        embellished += 1;
        expect(claimed).toBeGreaterThan(getHotelValue(listing, context));
      }
    }
    // Un vendeur sur deux embellit la réalité.
    expect(embellished / 400).toBeGreaterThan(0.42);
    expect(embellished / 400).toBeLessThan(0.58);
  });

  it('propose des hôtels à agrandir, et mieux notés quand ils sont bien tenus', () => {
    const listings = drawMany(5, 600).filter(({ stars }) => stars === 3);
    const expandable = listings.filter(({ rooms, maxRooms }) => maxRooms >= rooms * 1.2);
    expect(expandable.length / listings.length).toBeGreaterThan(0.5);
    const getMeanRating = (kept: HotelListing[]) =>
      kept.reduce((total, { rating }) => total + rating, 0) / kept.length;
    const tidy = listings.filter(({ condition }) => condition > 0.7);
    const worn = listings.filter(({ condition }) => condition < 0.45);
    expect(Math.min(tidy.length, worn.length)).toBeGreaterThan(20);
    expect(getMeanRating(tidy) - getMeanRating(worn)).toBeGreaterThan(0.7);
  });

  it('propose surtout de petits hôtels', () => {
    const rooms = drawMany(5, 600).filter(({ stars }) => stars === 3).map((l) => l.rooms);
    const [min, max] = getCategory(data, 3).roomRange;
    const small = rooms.filter((count) => count < (min + max) / 2).length;
    expect(small / rooms.length).toBeGreaterThan(0.6);
  });
});

describe('premières annonces du groupe', () => {
  it('contient toujours une petite auberge, sans nom en double', () => {
    for (let seed = 0; seed < 100; seed++) {
      const { listings, nextNumber } = createListings(84, 5, context, createRandom(seed));
      expect(listings).toHaveLength(3);
      expect(listings.map(({ id }) => id)).toEqual(['hotel-1', 'hotel-2', 'hotel-3']);
      expect(nextNumber).toBe(4);
      expect(isInn(listings[0])).toBe(true);
      expect(new Set(listings.map(({ name }) => name)).size).toBe(3);
    }
  });

  it('donne plus de choix aux groupes avancés', () => {
    const count = (level: UnlockLevel) =>
      createListings(0, level, context, createRandom(1)).listings.length;
    expect([count(5), count(6), count(7)]).toEqual([3, 4, 5]);
  });
});

describe('advanceListings : un mois d’annonces', () => {
  const advance = (listings: HotelListing[], month: number, level: UnlockLevel, seed: number) =>
    advanceListings(
      { listings, nextNumber: 50, month, level, hotelNames: ['Hôtel Canut'] },
      context,
      createRandom(seed),
    );

  it('retire une annonce après son dernier mois, pas avant', () => {
    const listing = createTestListing({ lastMonth: 12 });
    expect(advance([listing], 12, 7, 1).listings).toContain(listing);
    expect(advance([listing], 13, 7, 1).listings).not.toContain(listing);
  });

  it('ajoute une annonce un peu moins d’un mois sur deux, avec un nouveau numéro', () => {
    const results = Array.from({ length: 1_000 }, (_, seed) => advance([], 5, 7, seed));
    const added = results.filter(({ listings }) => listings.length === 1);
    expect(added.length / 1_000).toBeGreaterThan(0.4);
    expect(added.length / 1_000).toBeLessThan(0.5);
    for (const { listings, nextNumber } of added) {
      expect(listings[0]).toMatchObject({ id: 'hotel-50', listedMonth: 5 });
      expect(listings[0].name).not.toBe('Hôtel Canut');
      expect(nextNumber).toBe(51);
    }
    expect(results.find(({ listings }) => listings.length === 0)?.nextNumber).toBe(50);
  });

  it('ne dépasse jamais la limite du niveau', () => {
    const full = (count: number) =>
      Array.from({ length: count }, (_, i) => createTestListing({ id: `hotel-${i}` }));
    for (let seed = 0; seed < 50; seed++) {
      expect(advance(full(3), 5, 5, seed).listings).toHaveLength(3);
      expect(advance(full(5), 5, 7, seed).listings).toHaveLength(5);
    }
  });

  it('remet une auberge en vente au niveau 5 s’il n’y en a plus', () => {
    const inn = createTestListing({ id: 'hotel-1', stars: 2, rooms: 6 });
    const newOnes = (listings: HotelListing[], level: UnlockLevel) =>
      Array.from({ length: 300 }, (_, seed) => advance(listings, 5, level, seed).listings)
        .filter((current) => current.length > listings.length)
        .map((current) => current.at(-1)!);
    expect(newOnes([], 5).every(isInn)).toBe(true);
    expect(newOnes([inn], 5).every(isInn)).toBe(false);
    expect(newOnes([], 6).every(isInn)).toBe(false);
  });
});

describe('audit', () => {
  const embellished = createTestListing({ condition: 0.4, claimedCondition: 0.7 });

  it('coûte selon la taille et l’inflation', () => {
    expect(getAuditCost(embellished, context)).toBe(1_500 + 90 * 20);
    expect(getAuditCost(embellished, createNeutralContext(2, data))).toBe(6_600);
  });

  it('cache l’état réel jusqu’à l’audit', () => {
    expect(getKnownBuilding(embellished).condition).toBe(0.7);
    expect(hasExposedFlaw(embellished)).toBe(false);
    const audited = { ...embellished, isAudited: true };
    expect(getKnownBuilding(audited).condition).toBe(0.4);
    expect(hasExposedFlaw(audited)).toBe(true);
    expect(getEstimatedValue(audited, context)).toBeLessThan(getEstimatedValue(embellished, context));
  });

  it('ne reproche rien à un vendeur honnête', () => {
    expect(hasExposedFlaw(createTestListing({ isAudited: true }))).toBe(false);
  });
});

describe('négociation', () => {
  const odds = (overrides: Partial<HotelListing>, discount = 0.1, month = 0) =>
    getNegotiationOdds(createTestListing(overrides), discount, month, context);

  it('dépend de la remise, de l’envie de vendre et du temps passé', () => {
    // 0,55 + 0,6 × 0,5 (départ à la retraite) − 5 × 10 %.
    expect(odds({})).toBeCloseTo(0.35, 10);
    expect(odds({}, 0.05)).toBeCloseTo(0.6, 10);
    expect(odds({}, 0.1, 4)).toBeCloseTo(0.47, 10);
    expect(odds({ sellerId: 'heirs' })).toBeCloseTo(0.56, 10);
    expect(odds({ sellerId: 'court' })).toBeCloseTo(0.08, 10);
  });

  it('profite d’un défaut révélé par l’audit', () => {
    const flawed = { condition: 0.4, claimedCondition: 0.7 };
    expect(odds(flawed)).toBeCloseTo(0.35, 10);
    expect(odds({ ...flawed, isAudited: true })).toBeCloseTo(0.65, 10);
  });

  it('ne promet jamais rien, et ne ferme jamais la porte', () => {
    expect(odds({ sellerId: 'patient' }, 0.15)).toBe(0.02);
    const easy = { sellerId: 'heirs', condition: 0.4, claimedCondition: 0.7, isAudited: true };
    expect(odds(easy, 0.05, 10)).toBe(0.95);
  });

  it('baisse le prix si le vendeur accepte, et le fige dans tous les cas', () => {
    const listing = createTestListing();
    let accepted = 0;
    for (let seed = 0; seed < 1_000; seed++) {
      const answer = negotiate(listing, 0.05, 0, context, createRandom(seed));
      const { isAccepted } = answer.negotiation!;
      accepted += isAccepted ? 1 : 0;
      expect(answer.negotiation).toEqual({ discount: 0.05, isAccepted });
      expect(answer.price).toBeCloseTo(isAccepted ? 665_000 : 700_000, 6);
    }
    expect(accepted / 1_000).toBeGreaterThan(0.55);
    expect(accepted / 1_000).toBeLessThan(0.65);
  });

  it('propose des remises croissantes', () => {
    expect([...DISCOUNTS]).toEqual([0.05, 0.1, 0.15]);
  });
});
