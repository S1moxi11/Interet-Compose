import { describe, expect, it } from 'vitest';
import { GAME_DATA } from '../src/core/gameData';
import {
  advanceHotel,
  ALL_YEAR,
  applyWork,
  areValidPolicies,
  forecastMonth,
  forecastMonths,
  forecastSettledYear,
  forecastStandardYear,
  getBestPriceRatio,
  getDeadMonths,
  getDemand,
  getDestination,
  getExpectedRating,
  getHotelValue,
  getMonthlyWear,
  getNextCategory,
  getNormalAnnualProfit,
  getOccupancy,
  getPlanError,
  getProjectQuote,
  getReferencePrice,
  getRenovationBacklog,
  getRevenue,
  getSeasonBand,
  getSeasonMonths,
  getTargetRating,
  getValuationMultiple,
  getWorkError,
  getWorkGain,
  isUnderConstruction,
  MAX_RATING,
  PRICE_RANGE,
  type HotelContext,
} from '../src/core/hotel';
import { createNeutralContext } from '../src/core/hotelGroup';
import { createRandom } from '../src/core/market';
import type { Hotel, HotelPlan, HotelPolicies, HotelProject, HotelWork } from '../src/types';
import { createTestHotel, expectCleanNumbers } from './fixtures';

const { hotels: data } = GAME_DATA;
const standard = data.rules.standardPolicies;

const context = (overrides: Partial<HotelContext> = {}): HotelContext => ({
  ...createNeutralContext(1, data),
  ...overrides,
});
const talents = (...ids: string[]) => data.talents.filter(({ id }) => ids.includes(id));
const withPolicies = (policies: Partial<HotelPolicies>, hotel: Partial<Hotel> = {}): Hotel =>
  createTestHotel({ ...hotel, policies: { ...standard, ...policies } });
const project = (work: HotelWork, overrides: Partial<HotelProject> = {}): HotelProject => ({
  work,
  cost: 10_000,
  totalMonths: 4,
  monthsLeft: 4,
  closedShare: 1,
  ...overrides,
});
const cityOf = (destinationId: string) => getDestination(data, createTestHotel({ destinationId }));

/** Avril à Lyon : saison intermédiaire (1,05), au prix de référence. */
const APRIL = 3;

describe('saisons', () => {
  it('classe les mois en basse, moyenne et haute saison, bornes comprises', () => {
    const coast = cityOf('la-rochelle');
    expect(getSeasonBand(coast, 0)).toBe('low');
    expect(getSeasonBand(coast, 7)).toBe('high');
    // Octobre vaut exactement 0,8 et septembre exactement 1,2.
    expect(getSeasonBand(coast, 9)).toBe('mid');
    expect(getSeasonBand(coast, 8)).toBe('high');
  });

  it('range chaque mois dans une seule saison, dans toutes les villes', () => {
    for (const destination of data.destinations) {
      const months = (['low', 'mid', 'high'] as const).flatMap((band) =>
        getSeasonMonths(destination, band),
      );
      expect(months.sort((a, b) => a - b), destination.id).toEqual(ALL_YEAR);
    }
  });

  it('repère les mois morts, et n’en invente pas dans une ville animée toute l’année', () => {
    expect(getDeadMonths(cityOf('la-rochelle'))).toEqual([0, 1]);
    expect(getDeadMonths(cityOf('santorini'))).toEqual([0, 1, 2, 10, 11]);
    expect(getDeadMonths(cityOf('lyon'))).toEqual([]);
  });
});

describe('demande', () => {
  const demand = (hotel: Partial<Hotel> = {}, overrides: Partial<HotelContext> = {}) =>
    getDemand(createTestHotel(hotel), APRIL, context(overrides));
  const base = demand();

  it('part de la ville, de la saison, de la catégorie et du style', () => {
    // 1,1 × saison 1,05 × attrait 1,05 × (1 + 2 % d'affinité avec le style classique).
    expect(base).toBeCloseTo(1.1 * 1.05 * 1.05 * 1.02, 10);
  });

  it('multiplie chaque avantage et chaque handicap', () => {
    expect(demand({ rating: 8.8 }) / base).toBeCloseTo(Math.exp(0.33), 10);
    expect(demand({ rating: 6.8 }) / base).toBeCloseTo(Math.exp(-0.33), 10);
    expect(demand({ laurels: 2 }) / base).toBeCloseTo(1.06, 10);
    expect(demand({}, { trends: { lyon: -0.1 } }) / base).toBeCloseTo(0.9, 10);
    expect(demand({}, { tourismIndex: 0.8 }) / base).toBeCloseTo(0.8 ** 1.4, 10);
    expect(demand({}, { talents: talents('revenue') }) / base).toBeCloseTo(1.04, 10);
    const demandBoosts = [
      { lastMonth: 9, rate: 0.1 },
      { lastMonth: 9, rate: -0.5 },
    ];
    expect(demand({ demandBoosts }) / base).toBeCloseTo(1.1 * 0.5, 10);
  });

  it('partage les clients entre les hôtels d’une même ville', () => {
    expect(demand({}, { hotelCounts: { lyon: 1, nice: 5 } })).toBe(base);
    expect(demand({}, { hotelCounts: { lyon: 3 } }) / base).toBeCloseTo(1 / 1.14, 10);
  });

  it('fait profiter la vente directe de la notoriété, pas les plateformes', () => {
    const at = (channelId: string, brand: number) =>
      getDemand(withPolicies({ channelId }), APRIL, context({ brand }));
    expect(at('platforms', 0)).toBeGreaterThan(at('mixed', 0));
    expect(at('mixed', 0)).toBeGreaterThan(at('direct', 0));
    // La notoriété profite un peu à tous (+10 %), et bien plus à la vente directe.
    expect(at('platforms', 1) / at('platforms', 0)).toBeCloseTo(1.1, 10);
    expect(at('direct', 1) / at('direct', 0)).toBeCloseTo((1.1 * 1.1) / 0.82, 10);
  });

  it('remplit les mois calmes avec un spa, sans toucher aux mois pleins', () => {
    const coast = (amenityIds: string[], month: number) =>
      getDemand(createTestHotel({ destinationId: 'la-rochelle', amenityIds }), month, context());
    const affinity = (id: string) => 1 + 0.03 + (cityOf('la-rochelle').affinities[id] ?? 0);
    const winter = coast(['spa'], 0) / coast([], 0) / (affinity('spa') / 1.03);
    const summer = coast(['spa'], 7) / coast([], 7) / (affinity('spa') / 1.03);
    expect(winter).toBeCloseTo(1.15, 10);
    expect(summer).toBeCloseTo(1, 10);
  });

  it('fait payer au style affaires une part de la haute saison', () => {
    const coast = (styleId: string, month: number) =>
      getDemand(createTestHotel({ destinationId: 'santorini', styleId }), month, context());
    const { affinities } = cityOf('santorini');
    const styleRate = (1 + 0.02 + affinities.business) / (1 + affinities.classic);
    expect(coast('business', 7) / coast('classic', 7)).toBeCloseTo(0.88 * styleRate, 10);
    expect(coast('business', 0) / coast('classic', 0)).toBeCloseTo(1.35 * styleRate, 10);
  });
});

describe('occupation et prix', () => {
  it('remplit un hôtel moyen à 65 % au prix de référence', () => {
    expect(getOccupancy(1.1, 1, 2)).toBeCloseTo(0.647, 3);
  });

  it('baisse quand le prix monte et ne dépasse jamais 97 %', () => {
    expect(getOccupancy(1.1, 1.2, 2)).toBeLessThan(getOccupancy(1.1, 1, 2));
    expect(getOccupancy(1_000, 0.5, 2)).toBeLessThanOrEqual(0.97);
    expect(getOccupancy(0, 1, 2)).toBeCloseTo(0, 12);
    expectCleanNumbers([getOccupancy(1e-300, 2, 3)]);
  });

  it.each([
    [1.1, 2.3, 0.2],
    [0.3, 2, 0.3],
    [3, 1.7, 0.1],
    [1.1, 2.1, -0.1],
  ])('trouve le prix qui rapporte le plus (demande %f, sensibilité %f, coût %f)', (...args) => {
    const [demand, sensitivity, unitCost] = args;
    const profit = (ratio: number) =>
      getOccupancy(demand, ratio, sensitivity) * (ratio - unitCost);
    const best = profit(getBestPriceRatio(demand, sensitivity, unitCost));
    for (let ratio = PRICE_RANGE.min; ratio <= PRICE_RANGE.max; ratio += 0.01) {
      expect(best).toBeGreaterThanOrEqual(profit(ratio) - 1e-9);
    }
  });

  it('reste dans les bornes, même sans aucun client', () => {
    for (const [demand, cost] of [[0, 0.2], [50, 0.2], [1, 5], [1, -5]]) {
      const ratio = getBestPriceRatio(demand, 2, cost);
      expect(ratio).toBeGreaterThanOrEqual(PRICE_RANGE.min);
      expect(ratio).toBeLessThanOrEqual(PRICE_RANGE.max);
    }
  });

  it('suit la ville et l’inflation', () => {
    expect(getReferencePrice({ destinationId: 'lyon', stars: 3 }, context())).toBe(104);
    expect(getReferencePrice({ destinationId: 'paris', stars: 3 }, context({ priceLevel: 2 }))).toBeCloseTo(
      104 * 1.55 * 2,
      8,
    );
  });
});

describe('résultat d’un mois', () => {
  // Montants calculés à part, en arithmétique décimale à 50 chiffres.
  it('compte les recettes, les salaires, les commissions et les charges', () => {
    const month = forecastMonth(createTestHotel(), APRIL, context());
    expect(month.occupancy).toBeCloseTo(0.688455344, 8);
    expect(month.price).toBe(104);
    expect(month.roomRevenue).toBeCloseTo(43_556.274753, 5);
    expect(month.payroll).toBeCloseTo(15_612.263834, 5);
    expect(month.commissions).toBeCloseTo(3_920.064728, 5);
    expect(month.otherCosts).toBeCloseTo(13_200.965347, 5);
    expect(month.operatingProfit).toBeCloseTo(10_822.980844, 5);
    expect(month.extraRevenue).toBe(0);
  });

  it('suit exactement le niveau des prix : à inflation égale, rien ne change en réel', () => {
    const today = forecastMonth(createTestHotel(), APRIL, context());
    const later = forecastMonth(createTestHotel(), APRIL, context({ priceLevel: 3 }));
    expect(later.operatingProfit).toBeCloseTo(3 * today.operatingProfit, 6);
    expect(later.occupancy).toBeCloseTo(today.occupancy, 12);
  });

  it('ajoute les recettes d’un restaurant, et sa marge seulement', () => {
    const hotel = createTestHotel({ amenityIds: ['restaurant'] });
    const month = forecastMonth(hotel, APRIL, context());
    const nights = month.roomRevenue / month.price;
    expect(month.extraRevenue).toBeCloseTo(nights * 104 * 0.26, 6);
    expect(getRevenue(month)).toBeCloseTo(month.roomRevenue + month.extraRevenue, 8);
    // Le chef garde une plus grande part des mêmes recettes.
    const withChef = forecastMonth(hotel, APRIL, context({ talents: talents('chef') }));
    expect(withChef.operatingProfit - month.operatingProfit).toBeCloseTo(
      month.extraRevenue * 0.09,
      6,
    );
    // Sans restaurant, il n'améliore rien, pas même le bar.
    const bar = createTestHotel({ amenityIds: ['bar'] });
    expect(forecastMonth(bar, APRIL, context({ talents: talents('chef') }))).toEqual(
      forecastMonth(bar, APRIL, context()),
    );
  });

  it('fait payer l’entretien selon son niveau', () => {
    const profit = (upkeepId: string) =>
      forecastMonth(withPolicies({ upkeepId }), APRIL, context()).operatingProfit;
    // 20 chambres × 100 € par mois : moitié plus s'il est soigné, moitié moins au minimum.
    expect(profit('standard') - profit('careful')).toBeCloseTo(1_000, 6);
    expect(profit('minimal') - profit('standard')).toBeCloseTo(1_000, 6);
  });

  it('coûte moins cher fermé qu’ouvert pendant les mois morts, mais jamais rien', () => {
    const island = { destinationId: 'santorini' };
    const open = createTestHotel(island);
    const seasonal = withPolicies({ isClosedOffSeason: true }, island);
    const january = forecastMonth(seasonal, 0, context());
    expect(january).toMatchObject({ isClosed: true, occupancy: 0, price: 0, commissions: 0 });
    expect(getRevenue(january)).toBe(0);
    // Un gardien (12 % des salaires) et la moitié des charges fixes et de l'entretien.
    const payroll = 20 * 0.26 * 2_950 * 1.35;
    const fixed = (20 * 225 + 20 * 100) * 1.35;
    expect(january.operatingProfit).toBeCloseTo(-payroll * 0.12 - fixed * 0.5, 6);
    expect(january.operatingProfit).toBeGreaterThan(forecastMonth(open, 0, context()).operatingProfit);
    // L'été, le réglage ne change rien.
    expect(forecastMonth(seasonal, 7, context())).toEqual(forecastMonth(open, 7, context()));
  });

  it('ferme tout ou la moitié des chambres pendant une rénovation', () => {
    const renovation: HotelWork = { kind: 'renovation', styleId: 'classic', isPhased: false };
    const closed = createTestHotel({ project: project(renovation) });
    const phased = createTestHotel({ project: project(renovation, { closedShare: 0.5 }) });
    const usual = forecastMonth(createTestHotel(), APRIL, context());
    expect(forecastMonth(closed, APRIL, context()).isClosed).toBe(true);
    const half = forecastMonth(phased, APRIL, context());
    expect(half.roomRevenue).toBeCloseTo(usual.roomRevenue / 2, 6);
    // La moitié des chambres ne fait pas la moitié du bénéfice : l'équipe reste payée.
    expect(half.operatingProfit).toBeLessThan(usual.operatingProfit / 2);
  });

  it('gagne plus avec un prix calculé chaque mois qu’avec une grille par saison', () => {
    const hotel = createTestHotel({ destinationId: 'la-rochelle' });
    const grid = forecastSettledYear(hotel, context()).operatingProfit;
    const [revenueManager] = talents('revenue');
    const pricingOnly = { ...revenueManager, effects: { hasDynamicPricing: true } };
    const dynamic = forecastSettledYear(hotel, context({ talents: [pricingOnly] }));
    expect(dynamic.operatingProfit).toBeGreaterThan(grid);
  });

  it('varie avec la chance du mois', () => {
    const at = (luck: number) => forecastMonth(createTestHotel(), APRIL, context(), luck);
    expect(at(1.2).occupancy).toBeGreaterThan(at(1).occupancy);
    expect(at(1)).toEqual(forecastMonth(createTestHotel(), APRIL, context()));
  });

  it('additionne plusieurs mois et pondère le prix moyen par les nuits vendues', () => {
    const hotel = createTestHotel({ destinationId: 'la-rochelle' });
    const [winter, summer] = [0, 7].map((month) => forecastMonth(hotel, month, context()));
    const both = forecastMonths(hotel, [0, 7], context());
    expect(both.operatingProfit).toBeCloseTo(winter.operatingProfit + summer.operatingProfit, 8);
    expect(both.occupancy).toBeCloseTo((winter.occupancy + summer.occupancy) / 2, 12);
    expect(both.averagePrice).toBeGreaterThan((winter.price + summer.price) / 2);
    expect(both.averagePrice).toBeLessThan(summer.price);
    expect(forecastMonths(hotel, [], context())).toEqual({
      revenue: 0,
      operatingProfit: 0,
      occupancy: 0,
      averagePrice: 0,
    });
  });
});

describe('valeur d’un hôtel', () => {
  const value = (hotel: Partial<Hotel> = {}, overrides: Partial<HotelContext> = {}) =>
    getHotelValue(createTestHotel(hotel), context(overrides));

  it('vaut un multiple du bénéfice d’un gérant compétent, moins une part des travaux', () => {
    const hotel = createTestHotel();
    const expected =
      getNormalAnnualProfit(hotel, context()) * getValuationMultiple(hotel, context()) -
      0.75 * getRenovationBacklog(hotel, context());
    expect(value()).toBeCloseTo(expected, 6);
    // 20 chambres × 16 000 € × 20 % d'usure.
    expect(getRenovationBacklog(hotel, context())).toBeCloseTo(64_000, 8);
    expect(getValuationMultiple(hotel, context())).toBeCloseTo(
      8.8 * (1 + 0.1 * Math.log2(20 / 32)),
      10,
    );
  });

  it('ne dépend pas des réglages : réduire l’équipe avant de vendre ne rapporte rien', () => {
    const lean = withPolicies({ serviceId: 'lean', upkeepId: 'minimal', channelId: 'direct' });
    expect(getHotelValue(lean, context())).toBe(value());
  });

  it('ne dépend ni du groupe, ni de la mode du moment pour ses talents', () => {
    const inGroup = { brand: 0.8, talents: data.talents, hotelCounts: { lyon: 6 } };
    expect(value({}, inGroup)).toBeCloseTo(value(), 6);
  });

  it('monte avec l’état, la note et la taille, et baisse en crise', () => {
    expect(value({ condition: 1 })).toBeGreaterThan(value());
    expect(value({ rating: 9 })).toBeGreaterThan(value());
    // À bénéfice égal par chambre, un grand hôtel trouve plus d'acheteurs.
    expect(value({ rooms: 40 })).toBeGreaterThan(2 * value());
    expect(value({}, { tourismIndex: 0.8 })).toBeLessThan(value());
  });

  it('exagère les cycles, et baisse de 5 % pour un point de taux en plus', () => {
    const pristine = { condition: 1 };
    const share = (overrides: Partial<HotelContext>) =>
      value(pristine, overrides) / value(pristine);
    // 20 % de voyageurs en moins, 36 % de valeur en moins.
    expect(share({ tourismIndex: 0.8 })).toBeCloseTo(0.64, 10);
    expect(share({ marketRate: 0.04 })).toBeCloseTo(0.95, 10);
    expect(share({ marketRate: 0.01 })).toBeCloseTo(1.1, 10);
    expect(share({ tourismIndex: 0.8, marketRate: 0.05 })).toBeCloseTo(0.64 * 0.9, 10);
    // Même au pire moment, les travaux à prévoir coûtent autant : un hôtel usé chute plus.
    const worn = (tourismIndex: number) => value({ condition: 0.4 }, { tourismIndex });
    expect(worn(0.8) / worn(1)).toBeLessThan(0.64);
  });

  it('suit l’inflation', () => {
    expect(value({}, { priceLevel: 2 })).toBeCloseTo(2 * value(), 4);
  });

  it('garde au moins une part de ses murs, même en ruine et sans clients', () => {
    const wreck = { condition: 0, rating: 1, destinationId: 'santorini' };
    const walls = 20 * 80_000 * 1.6 * 0.4;
    expect(value(wreck)).toBeGreaterThanOrEqual(walls * 0.5);
    expect(value(wreck)).toBeLessThan(walls);
  });

  it('ne vaut jamais zéro, même en ruine pendant un krach', () => {
    // Des murs à 36 % de leur prix, moins 240 000 € de travaux : il ne resterait rien.
    const walls = 20 * 80_000 * 0.4 * 0.36;
    expect(value({ condition: 0, rating: 1 }, { tourismIndex: 0.6 })).toBeCloseTo(walls * 0.5, 6);
  });

  it('distingue le bénéfice actuel de celui d’un gérant compétent', () => {
    const shabby = createTestHotel({ rating: 5.5 });
    expect(forecastStandardYear(shabby, context())).toBeLessThan(
      getNormalAnnualProfit(shabby, context()),
    );
  });
});

describe('note des clients', () => {
  const target = (hotel: Hotel, priceRatio = 1, overrides: Partial<HotelContext> = {}) =>
    getTargetRating(hotel, priceRatio, context(overrides));

  it('additionne l’état, le service, les équipements et le prix', () => {
    // 4,7 + 2,2 × 0,8 + 1,2 pour l'équipe standard.
    expect(target(createTestHotel())).toBeCloseTo(7.66, 10);
    expect(target(withPolicies({ serviceId: 'exceptional' }))).toBeCloseTo(7.66 + 1.15, 10);
    expect(target(createTestHotel({ amenityIds: ['spa', 'bar'] }))).toBeCloseTo(7.84, 10);
    expect(target(createTestHotel({ stars: 5 }))).toBeCloseTo(7.36, 10);
  });

  it('baisse avec un prix élevé, et remonte un peu avec un prix doux', () => {
    expect(target(createTestHotel(), 1.1)).toBeCloseTo(7.46, 10);
    expect(target(createTestHotel(), 2)).toBeCloseTo(6.66, 10);
    expect(target(createTestHotel(), 0.5)).toBeCloseTo(8.06, 10);
  });

  it('souffre des travaux par étages, pas d’un hôtel fermé', () => {
    const work: HotelWork = { kind: 'amenity', amenityId: 'spa' };
    const noisy = createTestHotel({ project: project(work, { closedShare: 0 }) });
    const closed = createTestHotel({ project: project(work, { closedShare: 1 }) });
    expect(target(noisy)).toBeCloseTo(7.31, 10);
    expect(target(closed)).toBeCloseTo(7.66, 10);
  });

  it('réserve le talent du chef aux hôtels qui ont un restaurant', () => {
    const chef = { talents: talents('chef') };
    expect(target(createTestHotel(), 1, chef)).toBeCloseTo(7.66, 10);
    expect(target(createTestHotel({ amenityIds: ['restaurant'] }), 1, chef)).toBeCloseTo(
      7.66 + 0.12 + 0.15,
      10,
    );
    expect(target(createTestHotel(), 1, { talents: talents('housekeeping') })).toBeCloseTo(7.86, 10);
  });

  it('ne dépasse jamais 9,9', () => {
    const perfect = withPolicies(
      { serviceId: 'exceptional' },
      { stars: 2, condition: 1, amenityIds: data.amenities.map(({ id }) => id) },
    );
    expect(target(perfect, 0.5, { talents: data.talents })).toBe(MAX_RATING);
  });

  it('prévoit la note à terme en moyenne sur les mois d’ouverture', () => {
    // Lyon : 1 mois en basse saison (0,95), 11 en saison intermédiaire (1).
    const [low, mid, high] = (['low', 'mid', 'high'] as const).map(
      (band) => getSeasonMonths(cityOf('lyon'), band).length,
    );
    expect([low, mid, high]).toEqual([1, 11, 0]);
    expect(getExpectedRating(createTestHotel(), context())).toBeCloseTo(
      (7.76 * low + 7.66 * mid) / 12,
      10,
    );
    // Fermé toute l'année pour travaux, l'hôtel garde sa note.
    const closed = createTestHotel({
      rating: 6.5,
      project: project({ kind: 'renovation', styleId: 'classic', isPhased: false }),
    });
    expect(getExpectedRating(closed, context())).toBe(6.5);
  });
});

describe('usure', () => {
  it('suit l’occupation, l’entretien, le style et la gouvernante', () => {
    const wear = (hotel: Hotel, occupancy = 0.65, overrides: Partial<HotelContext> = {}) =>
      getMonthlyWear(hotel, occupancy, context(overrides));
    const usual = wear(createTestHotel({ styleId: 'nature' }));
    expect(usual).toBeCloseTo(0.007, 12);
    expect(wear(createTestHotel({ styleId: 'nature' }), 0)).toBeCloseTo(0.0035, 12);
    expect(wear(withPolicies({ upkeepId: 'minimal' }, { styleId: 'nature' }))).toBeCloseTo(
      usual * 1.6,
      12,
    );
    expect(wear(withPolicies({ upkeepId: 'careful' }, { styleId: 'nature' }))).toBeCloseTo(
      usual * 0.6,
      12,
    );
    expect(wear(createTestHotel({ styleId: 'design' }))).toBeCloseTo(usual * 1.22, 12);
    const housekeeping = { talents: talents('housekeeping') };
    expect(wear(createTestHotel({ styleId: 'nature' }), 0.65, housekeeping)).toBeCloseTo(
      usual * 0.85,
      12,
    );
  });
});

describe('travaux : devis', () => {
  const quote = (work: HotelWork, hotel: Partial<Hotel> = {}, overrides = {}) =>
    getProjectQuote(createTestHotel(hotel), work, context(overrides));
  const renovation = (isPhased = false): HotelWork => ({
    kind: 'renovation',
    styleId: 'design',
    isPhased,
  });

  it('facture une rénovation selon l’usure, avec une part fixe', () => {
    // 20 chambres × 16 000 € × (15 % + 85 % × 50 % d'usure).
    expect(quote(renovation(), { condition: 0.5 }).cost).toBeCloseTo(184_000, 6);
    expect(quote(renovation(), { condition: 1 }).cost).toBeCloseTo(48_000, 6);
    expect(quote(renovation(), { condition: 1 }).months).toBe(2);
    expect(quote(renovation(), { condition: 0 }).months).toBe(5);
  });

  it('laisse la moitié de l’hôtel ouverte par étages, deux fois plus longtemps', () => {
    const [fast, phased] = [false, true].map((p) => quote(renovation(p), { condition: 0.5 }));
    expect(phased.cost).toBe(fast.cost);
    expect([fast.closedShare, phased.closedShare]).toEqual([1, 0.5]);
    expect(phased.months).toBe(7);
  });

  it('chiffre une étoile, un agrandissement et un équipement', () => {
    expect(quote({ kind: 'upgrade', styleId: 'classic' })).toEqual({
      cost: 20 * 48_000,
      months: 6,
      closedShare: 1,
    });
    expect(quote({ kind: 'extension', rooms: 5 })).toEqual({
      cost: 5 * 80_000,
      months: 8,
      closedShare: 0,
    });
    expect(quote({ kind: 'amenity', amenityId: 'bar' })).toEqual({
      cost: 50_000 + 20 * 4_300,
      months: 3,
      closedShare: 0,
    });
  });

  it('additionne les murs et les équipements d’une construction', () => {
    const { cost, months } = quote({ kind: 'construction' }, { amenityIds: ['bar', 'pool'] });
    expect(cost).toBeCloseTo(20 * 80_000 + (50_000 + 86_000) + (60_000 + 40_000), 6);
    expect(months).toBe(18);
  });

  it('suit la ville et l’inflation', () => {
    const inParis = quote({ kind: 'extension', rooms: 1 }, { destinationId: 'paris' });
    expect(inParis.cost).toBeCloseTo(80_000 * 2.2, 6);
    expect(quote({ kind: 'extension', rooms: 1 }, {}, { priceLevel: 2 }).cost).toBe(160_000);
  });

  it('profite du directeur des travaux : 12 % moins cher, un quart plus vite', () => {
    const works = { talents: talents('works') };
    const { cost, months } = quote({ kind: 'extension', rooms: 5 }, {}, works);
    expect(cost).toBeCloseTo(5 * 80_000 * 0.88, 6);
    expect(months).toBe(6);
  });
});

describe('travaux : conditions', () => {
  const error = (work: HotelWork, hotel: Partial<Hotel> = {}, level: 5 | 6 | 7 = 7) =>
    getWorkError(createTestHotel(hotel), work, level, data);
  const renovation: HotelWork = { kind: 'renovation', styleId: 'classic', isPhased: false };
  const upgrade: HotelWork = { kind: 'upgrade', styleId: 'classic' };

  it('n’accepte qu’un chantier à la fois', () => {
    expect(error(renovation, { project: project(renovation) })).toBe('project-in-progress');
  });

  it('refuse de rénover du neuf, sauf pour changer de style', () => {
    expect(error(renovation)).toBeNull();
    expect(error(renovation, { condition: 0.98 })).toBe('nothing-to-renovate');
    expect(error({ ...renovation, styleId: 'design' }, { condition: 0.98 })).toBeNull();
    expect(error({ ...renovation, styleId: 'baroque' })).toBe('unknown-option');
  });

  it('exige la note, les équipements, la clientèle et le niveau d’une étoile de plus', () => {
    const ready = { stars: 3 as const, rating: 7.8, amenityIds: ['bar'] };
    expect(error(upgrade, ready)).toBeNull();
    expect(error(upgrade, { ...ready, rating: 7.79 })).toBe('rating-too-low');
    expect(error(upgrade, { ...ready, amenityIds: [] })).toBe('missing-amenities');

    const four = { stars: 4 as const, rating: 9.5, amenityIds: ['bar', 'spa', 'restaurant'] };
    expect(error(upgrade, four, 5)).toBe('locked-asset');
    expect(error(upgrade, four, 6)).toBeNull();

    const five = { stars: 5 as const, rating: 9.5, amenityIds: data.amenities.map(({ id }) => id) };
    expect(error(upgrade, five)).toBe('no-clientele');
    expect(error(upgrade, { ...five, destinationId: 'paris' })).toBeNull();
    expect(error(upgrade, { ...five, stars: 6, destinationId: 'paris' })).toBe('unknown-option');
  });

  it('limite l’agrandissement au terrain', () => {
    expect(error({ kind: 'extension', rooms: 10 })).toBeNull();
    expect(error({ kind: 'extension', rooms: 11 })).toBe('no-room-to-extend');
    for (const rooms of [0, -2, 1.5, NaN]) {
      expect(error({ kind: 'extension', rooms })).toBe('invalid-amount');
    }
  });

  it('refuse un équipement inconnu ou déjà installé, et une construction sur un hôtel', () => {
    expect(error({ kind: 'amenity', amenityId: 'spa' })).toBeNull();
    expect(error({ kind: 'amenity', amenityId: 'casino' })).toBe('unknown-option');
    expect(error({ kind: 'amenity', amenityId: 'bar' }, { amenityIds: ['bar'] })).toBe(
      'unknown-option',
    );
    expect(error({ kind: 'construction' })).toBe('unknown-option');
  });
});

describe('travaux : résultat', () => {
  it('transforme l’hôtel une fois finis', () => {
    const hotel = createTestHotel({ condition: 0.4 });
    expect(applyWork(hotel, { kind: 'renovation', styleId: 'design', isPhased: true })).toEqual({
      ...hotel,
      condition: 1,
      styleId: 'design',
    });
    expect(applyWork(hotel, { kind: 'upgrade', styleId: 'nature' })).toEqual({
      ...hotel,
      stars: 4,
      condition: 1,
      styleId: 'nature',
    });
    expect(applyWork(hotel, { kind: 'extension', rooms: 5 }).rooms).toBe(25);
    expect(applyWork(hotel, { kind: 'amenity', amenityId: 'spa' }).amenityIds).toEqual(['spa']);
    expect(applyWork(hotel, { kind: 'construction' })).toBe(hotel);
  });

  it('annonce le bénéfice gagné à terme, chantier en cours ignoré', () => {
    const worn = createTestHotel({ condition: 0.3, rating: 6 });
    const work: HotelWork = { kind: 'renovation', styleId: 'classic', isPhased: false };
    const gain = getWorkGain(worn, work, context());
    expect(gain).toBeGreaterThan(0);
    expect(getWorkGain({ ...worn, project: project(work) }, work, context())).toBeCloseTo(gain, 8);
    const renovated = forecastSettledYear({ ...worn, condition: 1 }, context());
    const before = forecastSettledYear(worn, context());
    expect(gain).toBeCloseTo(renovated.operatingProfit - before.operatingProfit, 8);
  });

  it('connaît la catégorie suivante, sauf après un palace', () => {
    expect(getNextCategory({ stars: 5 }, data)?.name).toBe('Palace');
    expect(getNextCategory({ stars: 6 }, data)).toBeUndefined();
  });
});

describe('projet de construction', () => {
  const plan: HotelPlan = {
    name: 'Maison Neuve',
    destinationId: 'nice',
    stars: 4,
    rooms: 40,
    styleId: 'design',
    amenityIds: ['bar'],
  };
  const error = (overrides: Partial<HotelPlan> = {}, level: 5 | 6 | 7 = 6) =>
    getPlanError({ ...plan, ...overrides }, level, data);

  it('accepte un projet complet au bon niveau', () => {
    expect(error()).toBeNull();
    expect(error({}, 5)).toBe('locked-asset');
    expect(error({ destinationId: 'kyoto' })).toBe('locked-asset');
    const palace = {
      stars: 6 as const,
      amenityIds: ['bar', 'spa', 'pool', 'kids', 'restaurant'],
    };
    expect(error(palace)).toBe('locked-asset');
    expect(error(palace, 7)).toBeNull();
  });

  it('refuse un nom vide, une taille impossible ou une ville sans clientèle', () => {
    expect(error({ name: '  ' })).toBe('invalid-name');
    for (const rooms of [9, 121, 20.5, NaN]) {
      expect(error({ rooms })).toBe('invalid-amount');
    }
    expect(error({ rooms: 10 })).toBeNull();
    expect(error({ rooms: 120 })).toBeNull();
    const palace = {
      stars: 6 as const,
      amenityIds: ['bar', 'spa', 'pool', 'kids', 'restaurant'],
    };
    expect(error({ ...palace, destinationId: 'lyon' }, 7)).toBe('no-clientele');
  });

  it('refuse des équipements manquants, inconnus ou en double', () => {
    expect(error({ amenityIds: [] })).toBe('missing-amenities');
    expect(error({ amenityIds: ['casino'] })).toBe('unknown-option');
    expect(error({ amenityIds: ['bar', 'bar'] })).toBe('unknown-option');
    expect(error({ destinationId: 'atlantis' })).toBe('unknown-option');
    expect(error({ styleId: 'baroque' })).toBe('unknown-option');
  });
});

describe('advanceHotel : un mois de la vie d’un hôtel', () => {
  const advance = (hotel: Hotel, month = APRIL, overrides: Partial<HotelContext> = {}, seed = 1) =>
    advanceHotel(hotel, month, context(overrides), createRandom(seed));

  /** Joue plusieurs mois et renvoie l'hôtel obtenu. */
  function play(hotel: Hotel, months: number, seed = 1): Hotel {
    const random = createRandom(seed);
    let current = hotel;
    for (let month = 0; month < months; month++) {
      current = advanceHotel(current, month, context(), random).hotel;
    }
    return current;
  }

  it('garde la trace du mois et use l’hôtel, sans modifier celui reçu', () => {
    const hotel = createTestHotel();
    const copy = structuredClone(hotel);
    const { hotel: after, result } = advance(hotel, 15);
    expect(hotel).toEqual(copy);
    expect(after.recentMonths).toEqual([
      {
        month: 15,
        occupancy: result.occupancy,
        averagePrice: result.price,
        revenue: getRevenue(result),
        operatingProfit: result.operatingProfit,
      },
    ]);
    expect(after.condition).toBeCloseTo(
      0.8 - getMonthlyWear(hotel, result.occupancy, context()),
      12,
    );
    // L'amortissement comptable : 4 % par an, un douzième par mois.
    expect(after.bookValue).toBeCloseTo(1_000_000 * (1 - 0.04 / 12), 6);
    expect(after.costBasis).toBe(1_000_000);
  });

  it('est reproductible, et varie d’un mois à l’autre autour de la prévision', () => {
    expect(advance(createTestHotel())).toEqual(advance(createTestHotel()));
    const expected = forecastMonth(createTestHotel(), APRIL, context()).occupancy;
    const drawn = Array.from(
      { length: 2_000 },
      (_, seed) => advance(createTestHotel(), APRIL, {}, seed).result.occupancy,
    );
    const mean = drawn.reduce((total, value) => total + value, 0) / drawn.length;
    expect(mean).toBeCloseTo(expected, 2);
    expect(new Set(drawn).size).toBeGreaterThan(1_900);
  });

  it('équilibre la chance : bons et mauvais mois se compensent exactement', () => {
    // Presque sans demande, l'occupation est proportionnelle à la chance du mois.
    const quiet = context({ tourismIndex: 1e-4 });
    /** Mois tiré à un écart type au-dessus (0) ou au-dessous (0,5) de la normale. */
    const occupancyAt = (direction: number): number => {
      const draws = [1 - Math.exp(-0.5), direction];
      let count = 0;
      const random = { next: () => draws[count++ % 2], getState: () => 0 };
      return advanceHotel(createTestHotel(), APRIL, quiet, random).result.occupancy;
    };
    const expected = forecastMonth(createTestHotel(), APRIL, quiet).occupancy;
    const [good, bad] = [occupancyAt(0), occupancyAt(0.5)];
    expect(good / expected).toBeCloseTo(Math.exp(0.06 - 0.0018), 4);
    expect((good + bad) / 2 / expected).toBeCloseTo(1, 4);
  });

  it('rapproche la note de sa cible d’un dixième par mois', () => {
    const drawn = Array.from(
      { length: 1_000 },
      (_, seed) => advance(createTestHotel({ rating: 5 }), APRIL, {}, seed).hotel.rating,
    );
    const mean = drawn.reduce((total, value) => total + value, 0) / drawn.length;
    expect(mean).toBeCloseTo(5 + 0.1 * (7.66 - 5), 2);
    // Au bout de trois ans, la note est arrivée à la cible, usure comprise.
    const settled = play(withPolicies({ serviceId: 'exceptional' }, { rating: 5 }), 36);
    expect(settled.rating).toBeGreaterThan(8);
  });

  it('ne change pas la note d’un hôtel fermé, mais ses murs vieillissent', () => {
    const seasonal = withPolicies({ isClosedOffSeason: true }, { destinationId: 'santorini' });
    const { hotel, result } = advance(seasonal, 12);
    expect(result.isClosed).toBe(true);
    expect(hotel.rating).toBe(7.8);
    expect(hotel.condition).toBeLessThan(0.8);
    expect(hotel.condition).toBeGreaterThan(0.79);
  });

  it('termine un chantier au bout de sa durée exacte', () => {
    const work: HotelWork = { kind: 'renovation', styleId: 'design', isPhased: false };
    let hotel = createTestHotel({ condition: 0.2, project: project(work, { monthsLeft: 3 }) });
    for (const monthsLeft of [2, 1]) {
      const step = advance(hotel);
      expect(step.finishedWork).toBeNull();
      expect(step.hotel.project?.monthsLeft).toBe(monthsLeft);
      hotel = step.hotel;
    }
    const last = advance(hotel);
    expect(last.finishedWork).toEqual(work);
    expect(last.hotel).toMatchObject({ project: null, condition: 1, styleId: 'design' });
  });

  it('laisse un hôtel en construction sans clients, sans dépenses et sans usure', () => {
    const site = createTestHotel({
      condition: 1,
      project: project({ kind: 'construction' }, { monthsLeft: 2 }),
    });
    expect(isUnderConstruction(site)).toBe(true);
    const { hotel, result } = advance(site);
    expect(result.operatingProfit).toBe(0);
    expect(hotel).toEqual({ ...site, project: { ...site.project, monthsLeft: 1 } });
    const { hotel: opened, finishedWork } = advance(hotel);
    expect(finishedWork).toEqual({ kind: 'construction' });
    expect(isUnderConstruction(opened)).toBe(false);
  });

  it('oublie un effet passager après son dernier mois', () => {
    const demandBoosts = [
      { lastMonth: 5, rate: 0.5 },
      { lastMonth: 6, rate: 0.1 },
    ];
    const during = advance(createTestHotel({ demandBoosts }), 5);
    const without = advance(createTestHotel(), 5);
    expect(during.result.occupancy).toBeGreaterThan(without.result.occupancy);
    expect(during.hotel.demandBoosts).toEqual([{ lastMonth: 6, rate: 0.1 }]);
  });

  it('ne garde que les trois dernières années, et des nombres valides à l’infini', () => {
    const old = play(withPolicies({ upkeepId: 'minimal' }), 600);
    expect(old.recentMonths).toHaveLength(36);
    expect(old.recentMonths.at(-1)?.month).toBe(599);
    expect(old.condition).toBe(0);
    expect(old.rating).toBeGreaterThanOrEqual(1);
    expectCleanNumbers(old);
  });
});

describe('réglages', () => {
  it('refuse un choix inconnu ou un prix hors limites', () => {
    expect(areValidPolicies(standard, data)).toBe(true);
    expect(areValidPolicies({ ...standard, serviceId: 'robots' }, data)).toBe(false);
    expect(areValidPolicies({ ...standard, upkeepId: 'none' }, data)).toBe(false);
    expect(areValidPolicies({ ...standard, channelId: 'pigeon' }, data)).toBe(false);
    for (const high of [0.49, 2.01, NaN, Infinity]) {
      expect(areValidPolicies({ ...standard, prices: { ...standard.prices, high } }, data)).toBe(
        false,
      );
    }
  });
});

describe('des choix qui comptent', () => {
  const profitWith = (policies: Partial<HotelPolicies>, hotel: Partial<Hotel> = {}) =>
    forecastSettledYear(withPolicies(policies, hotel), context()).operatingProfit;

  it('récompense le soin dans un hôtel haut de gamme plus que dans une auberge', () => {
    const effect = (stars: 2 | 5) =>
      profitWith({ serviceId: 'attentive' }, { stars, destinationId: 'nice' }) /
      profitWith({ serviceId: 'lean' }, { stars, destinationId: 'nice' });
    expect(effect(5)).toBeGreaterThan(effect(2));
  });

  it('punit un prix trop bas comme un prix trop haut', () => {
    const at = (ratio: number) =>
      profitWith({ prices: { low: ratio, mid: ratio, high: ratio } });
    expect(at(1)).toBeGreaterThan(at(0.6));
    expect(at(1)).toBeGreaterThan(at(1.6));
  });

  it('rend la fermeture hors saison utile à Santorin, inutile à Lyon', () => {
    const gain = (destinationId: string) =>
      profitWith({ isClosedOffSeason: true }, { destinationId }) -
      profitWith({ isClosedOffSeason: false }, { destinationId });
    expect(gain('santorini')).toBeGreaterThan(0);
    expect(gain('lyon')).toBe(0);
  });
});
