import { describe, expect, it } from 'vitest';
import { createInitialState } from '../src/core/engine';
import { GAME_DATA } from '../src/core/gameData';
import { getHotelValue, getProjectQuote } from '../src/core/hotel';
import {
  auditListing,
  buildHotel,
  buyHotel,
  contributeToGroup,
  createBuilding,
  dismissTalent,
  foundHotelGroup,
  getHiringCost,
  getPlanQuote,
  getPurchaseQuote,
  getRefinancingOffer,
  getStarterBudget,
  hireTalent,
  negotiateListing,
  previewGroup,
  refinanceHotel,
  renameHotel,
  SENSIBLE_LOAN_SHARE,
  sellHotel,
  setHotelPolicies,
  startHotelWork,
  withdrawFromGroup,
} from '../src/core/hotelActions';
import {
  createNeutralContext,
  getBankConcern,
  getDebtShare,
  getHotelContext,
  getHotelDebt,
  getRecessionContext,
  getSaleProceeds,
} from '../src/core/hotelGroup';
import { getAuditCost } from '../src/core/hotelMarket';
import { getNetWorth } from '../src/core/wealth';
import type {
  ActionResult,
  GameState,
  Hotel,
  HotelGroup,
  HotelListing,
  HotelPlan,
  HotelProject,
  HotelWork,
} from '../src/types';
import {
  createOwner,
  createTestHotel,
  createTestListing,
  createTestLoan,
  PLAYER,
  quietData,
  refusal,
  unwrap,
} from './fixtures';

const { hotels: data } = GAME_DATA;
const { standardPolicies } = data.rules;
const CASH_ONLY = { borrowed: 0, durationMonths: 240 };

const stateAfter = (result: ActionResult): GameState => unwrap(result).state;
const groupOf = ({ hotelGroup }: GameState): HotelGroup => {
  if (!hotelGroup) {
    throw new Error('No hotel group');
  }
  return hotelGroup;
};
const contextOf = (state: GameState) =>
  getHotelContext(groupOf(state), state.market.priceLevel, data);
const works: HotelProject = {
  work: { kind: 'extension', rooms: 1 },
  cost: 1,
  totalMonths: 8,
  monthsLeft: 8,
  closedShare: 0,
};

describe('fonder un groupe', () => {
  const founder = (overrides: Partial<GameState> = {}): GameState => ({
    ...createInitialState(123, PLAYER, quietData),
    cash: 90_000,
    unlockedLevel: 5,
    journal: [],
    ...overrides,
  });

  it('transfère l’apport dans une société séparée et l’écrit au journal', () => {
    const state = founder({ month: 90 });
    const after = stateAfter(foundHotelGroup(state, '  Maison   Camille ', 80_000));
    expect(after.cash).toBe(10_000);
    expect(groupOf(after)).toMatchObject({
      name: 'Maison Camille',
      cash: 80_000,
      shareholderLoan: 80_000,
      foundedMonth: 90,
    });
    expect(getNetWorth(after)).toBeCloseTo(getNetWorth(state), 8);
    expect(after.journal).toEqual([{ month: 90, kind: 'group-founded', name: 'Maison Camille' }]);
    // Le hasard des hôtels avance, celui du marché et de la vie ne bouge pas.
    expect(after.randomStates.hotels).not.toBe(state.randomStates.hotels);
    expect(after.randomStates).toMatchObject({
      market: state.randomStates.market,
      life: state.randomStates.life,
    });
  });

  it('refuse un groupe verrouillé, sans nom, sans argent ou en double', () => {
    expect(foundHotelGroup(founder({ unlockedLevel: 4 }), 'A', 100)).toEqual(
      refusal('locked-asset'),
    );
    expect(foundHotelGroup(founder(), '   ', 100)).toEqual(refusal('invalid-name'));
    for (const amount of [0, -5, NaN, Infinity]) {
      expect(foundHotelGroup(founder(), 'A', amount)).toEqual(refusal('invalid-amount'));
    }
    expect(foundHotelGroup(founder(), 'A', 90_001)).toEqual(refusal('insufficient-funds'));
    expect(foundHotelGroup(createOwner(), 'B', 100)).toEqual(refusal('hotel-group-exists'));
    expect(foundHotelGroup(founder({ status: 'bankrupt' }), 'A', 100)).toEqual(
      refusal('game-over'),
    );
  });

  /** Petite auberge ordinaire, vendue à son juste prix. */
  const listInn = (destinationId: string): HotelListing => {
    const inn = createTestListing({
      destinationId,
      stars: 2,
      rooms: 7,
      styleId: 'classic',
      amenityIds: [],
      condition: 0.55,
      claimedCondition: 0.55,
      rating: 7,
    });
    return { ...inn, price: getHotelValue(inn, createNeutralContext(1, data)) };
  };

  it('annonce un budget réaliste, qui suit l’inflation', () => {
    const budget = getStarterBudget(founder());
    expect(budget).toBeGreaterThan(80_000);
    // Le niveau 5 demande 160 000 € de patrimoine : le premier pas doit rester à portée.
    expect(budget).toBeLessThan(130_000);
    const later = founder();
    later.market = { ...later.market, priceLevel: 1.5 };
    expect(getStarterBudget(later)).toBeCloseTo(budget * 1.5, 4);
  });

  it('compte le prix, 7 % de frais et le crédit conseillé, en moyenne sur les villes de départ', () => {
    const context = createNeutralContext(1, data);
    const contributions = data.destinations
      .filter((city) => city.unlockLevel === 5)
      .map(({ id: destinationId }) => {
        const { price, maxLoan } = getPurchaseQuote(listInn(destinationId), 240, context);
        return price * 1.07 - maxLoan * SENSIBLE_LOAN_SHARE;
      });
    const average =
      contributions.reduce((total, value) => total + value, 0) / contributions.length;
    expect(getStarterBudget(founder())).toBeCloseTo(average, 6);
  });

  it('permet vraiment d’acheter une première auberge avec ce budget', () => {
    let affordable = 0;
    for (let seed = 0; seed < 60; seed++) {
      const state = founder({
        cash: 500_000,
        randomStates: { market: 1, life: 1, hotels: seed },
      });
      const after = stateAfter(foundHotelGroup(state, 'A', getStarterBudget(state) * 1.1));
      const canBuy = groupOf(after).listings.some((listing) => {
        const { maxLoan } = getPurchaseQuote(listing, 240, contextOf(after));
        const financing = { borrowed: maxLoan * SENSIBLE_LOAN_SHARE, durationMonths: 240 };
        return buyHotel(after, listing.id, financing).ok;
      });
      affordable += canBuy ? 1 : 0;
    }
    expect(affordable / 60).toBeGreaterThan(0.5);
  });

  it('conseille un crédit qui survit à une récession, contrairement au maximum', () => {
    const context = createNeutralContext(1, data);
    for (const { id: destinationId } of data.destinations.filter((city) => city.unlockLevel === 5)) {
      const listing = listInn(destinationId);
      /** La banque reste-t-elle calme au creux d'une récession, avec cette part du crédit maximal ? */
      const isSafe = (share: number): boolean => {
        const { price, fees, maxLoan } = getPurchaseQuote(listing, 240, context);
        const borrowed = maxLoan * share;
        const state = createOwner({
          cash: Math.ceil(price + fees - borrowed),
          hotels: [],
          listings: [listing],
        });
        const financing = { borrowed, durationMonths: 240 };
        const after = groupOf(stateAfter(buyHotel(state, listing.id, financing)));
        return getBankConcern(after, getRecessionContext(context)) === null;
      };
      expect(isSafe(SENSIBLE_LOAN_SHARE), destinationId).toBe(true);
      expect(isSafe(0.8), destinationId).toBe(false);
      expect(isSafe(1), destinationId).toBe(false);
    }
  });
});

describe('sans groupe ou après une faillite', () => {
  const withoutGroup = createInitialState(1, PLAYER, quietData);
  const actions: [string, (state: GameState) => ActionResult][] = [
    ['verser', (state) => contributeToGroup(state, 10)],
    ['retirer', (state) => withdrawFromGroup(state, 10)],
    ['auditer', (state) => auditListing(state, 'hotel-7')],
    ['négocier', (state) => negotiateListing(state, 'hotel-7', 0.05)],
    ['acheter', (state) => buyHotel(state, 'hotel-7', CASH_ONLY)],
    ['renommer', (state) => renameHotel(state, 'hotel-1', 'X')],
    ['régler', (state) => setHotelPolicies(state, ['hotel-1'], standardPolicies)],
    ['rénover', (state) => startHotelWork(state, 'hotel-1', { kind: 'extension', rooms: 1 })],
    ['financer', (state) => refinanceHotel(state, 'hotel-1', CASH_ONLY)],
    ['vendre', (state) => sellHotel(state, 'hotel-1')],
    ['recruter', (state) => hireTalent(state, 'revenue')],
    ['renvoyer', (state) => dismissTalent(state, 'revenue')],
  ];

  it.each(actions)('refuse de %s', (_label, act) => {
    expect(act(withoutGroup)).toEqual(refusal('no-hotel-group'));
    expect(act(createOwner({}, { status: 'bankrupt' }))).toEqual(refusal('game-over'));
  });

  it.each(actions.slice(2, 10))('refuse de %s un hôtel inconnu', (_label, act) => {
    expect(act(createOwner({ hotels: [], listings: [] }))).toEqual(refusal('unknown-hotel'));
  });
});

describe('trésorerie', () => {
  it('verse et reprend ses apports sans impôt ni perte', () => {
    const state = createOwner();
    const richer = stateAfter(contributeToGroup(state, 20_000));
    expect(richer.cash).toBe(30_000);
    expect(groupOf(richer)).toMatchObject({ cash: 220_000, shareholderLoan: 120_000 });
    const back = stateAfter(withdrawFromGroup(richer, 20_000));
    expect(back.cash).toBe(50_000);
    expect(groupOf(back)).toEqual(groupOf(state));
  });

  it('impose à 31,4 % ce qui dépasse les apports', () => {
    const after = stateAfter(withdrawFromGroup(createOwner(), 150_000));
    expect(after.cash).toBeCloseTo(50_000 + 100_000 + 50_000 * (1 - 0.314), 6);
    expect(groupOf(after)).toMatchObject({ cash: 50_000, shareholderLoan: 0 });
  });

  it('note chaque mouvement dans les comptes du joueur, impôt compris', () => {
    const flowsOf = ({ ledger }: GameState) => ledger.flows['hotel-group'] ?? 0;
    const state = createOwner();
    const paid = stateAfter(contributeToGroup(state, 20_000));
    expect(flowsOf(paid) - flowsOf(state)).toBeCloseTo(-20_000, 8);
    // 120 000 € d'apports sans impôt, puis 50 000 € de dividendes.
    const back = stateAfter(withdrawFromGroup(paid, 170_000));
    expect(back.ledger.taxes - paid.ledger.taxes).toBeCloseTo(50_000 * 0.314, 8);
    expect(flowsOf(back) - flowsOf(paid)).toBeCloseTo(170_000 - 50_000 * 0.314, 8);

    const founded = stateAfter(
      foundHotelGroup(
        { ...createInitialState(1, PLAYER, quietData), cash: 90_000, unlockedLevel: 5 },
        'A',
        80_000,
      ),
    );
    expect(flowsOf(founded)).toBe(-80_000);
  });

  it('refuse les montants impossibles', () => {
    for (const amount of [0, -1, NaN]) {
      expect(contributeToGroup(createOwner(), amount)).toEqual(refusal('invalid-amount'));
      expect(withdrawFromGroup(createOwner(), amount)).toEqual(refusal('invalid-amount'));
    }
    expect(contributeToGroup(createOwner(), 50_001)).toEqual(refusal('insufficient-funds'));
    expect(withdrawFromGroup(createOwner(), 200_001)).toEqual(refusal('insufficient-group-funds'));
    expect(withdrawFromGroup(createOwner({ cash: -10 }), 1)).toEqual(
      refusal('insufficient-group-funds'),
    );
  });
});

describe('étudier une annonce', () => {
  const listing = createTestListing({ condition: 0.4, claimedCondition: 0.7 });
  const buyer = (group: Partial<HotelGroup> = {}) => createOwner({ listings: [listing], ...group });

  it('paie l’expert et révèle l’état réel, une seule fois', () => {
    const state = buyer();
    const cost = getAuditCost(listing, contextOf(state));
    const after = stateAfter(auditListing(state, listing.id));
    expect(groupOf(after).cash).toBeCloseTo(200_000 - cost, 8);
    expect(groupOf(after).listings).toEqual([{ ...listing, isAudited: true }]);
    // L'expertise est une charge : elle réduit l'impôt de l'année.
    expect(groupOf(after).currentYear.taxableProfit).toBeCloseTo(-cost, 8);
    expect(auditListing(after, listing.id)).toEqual(refusal('already-audited'));
    expect(auditListing(buyer({ cash: cost - 1 }), listing.id)).toEqual(
      refusal('insufficient-group-funds'),
    );
  });

  it('négocie une seule fois, avec les remises prévues', () => {
    const state = buyer();
    const after = stateAfter(negotiateListing(state, listing.id, 0.05));
    const [answered] = groupOf(after).listings;
    expect(answered.negotiation?.discount).toBe(0.05);
    expect(after.randomStates.hotels).not.toBe(state.randomStates.hotels);
    expect(negotiateListing(after, listing.id, 0.05)).toEqual(refusal('price-is-final'));
    expect(negotiateListing(state, listing.id, 0.5)).toEqual(refusal('unknown-option'));
    // La même demande donne toujours la même réponse : recharger la page n'aide pas.
    expect(negotiateListing(state, listing.id, 0.05)).toEqual(negotiateListing(state, listing.id, 0.05));
  });
});

describe('acheter un hôtel', () => {
  const listing = createTestListing();
  const buyer = (cash = 1_000_000, overrides: Partial<GameState> = {}) =>
    createOwner({ cash, listings: [listing], hotels: [] }, overrides);

  it('paie comptant le prix et 7 % de frais', () => {
    const after = stateAfter(buyHotel(buyer(), listing.id, CASH_ONLY));
    const group = groupOf(after);
    expect(group.cash).toBeCloseTo(1_000_000 - 700_000 * 1.07, 6);
    expect(group.listings).toEqual([]);
    expect(group.hotels).toHaveLength(1);
    expect(group.hotels[0]).toMatchObject({
      id: listing.id,
      name: listing.name,
      rating: listing.rating,
      loan: null,
      openingMonth: 0,
      policies: standardPolicies,
    });
    expect(group.hotels[0].costBasis).toBeCloseTo(749_000, 6);
    expect(group.hotels[0].bookValue).toBeCloseTo(749_000, 6);
    // Le compte personnel n'est pas touché.
    expect(after.cash).toBe(50_000);
    expect(after.journal).toEqual([
      {
        month: 0,
        kind: 'hotel-opened',
        isNew: false,
        hotelName: listing.name,
        destinationId: 'lyon',
        stars: 3,
        rooms: 20,
        amount: 700_000,
      },
    ]);
  });

  it('achète l’hôtel réel, pas celui du vendeur', () => {
    const embellished = { ...listing, condition: 0.3, claimedCondition: 0.6 };
    const state = createOwner({ cash: 1e6, listings: [embellished] });
    const [, hotel] = groupOf(stateAfter(buyHotel(state, listing.id, CASH_ONLY))).hotels;
    expect(hotel.condition).toBe(0.3);
    for (const key of ['price', 'claimedCondition', 'sellerId', 'negotiation', 'lastMonth']) {
      expect(hotel).not.toHaveProperty(key);
    }
  });

  it('emprunte au plus ce que la banque accepte', () => {
    const state = buyer();
    const { maxLoan, fees } = getPurchaseQuote(listing, 240, contextOf(state));
    expect(fees).toBeCloseTo(49_000, 8);
    expect(maxLoan).toBeLessThanOrEqual(700_000 * 0.7);
    const buy = (borrowed: number, durationMonths = 240) =>
      buyHotel(state, listing.id, { borrowed, durationMonths });
    const group = groupOf(stateAfter(buy(maxLoan)));
    expect(group.cash).toBeCloseTo(1_000_000 - 749_000 + maxLoan, 6);
    expect(getHotelDebt(group.hotels[0])).toBeCloseTo(maxLoan, 6);
    expect(buy(maxLoan + 1)).toEqual(refusal('loan-too-large'));
    expect(buy(-1)).toEqual(refusal('invalid-amount'));
    expect(buy(NaN)).toEqual(refusal('invalid-amount'));
    expect(buy(1_000, 120)).toEqual(refusal('invalid-loan-duration'));
  });

  it('ne laisse pas la banque financer un prix trop élevé', () => {
    const fair = getPurchaseQuote(listing, 240, contextOf(buyer()));
    const overpriced = getPurchaseQuote({ ...listing, price: 5e6 }, 240, contextOf(buyer()));
    expect(overpriced.maxLoan).toBeLessThan(1e6);
    expect(overpriced.maxLoan).toBeGreaterThanOrEqual(fair.maxLoan);
  });

  it('refuse un achat au-dessus de ses moyens, à un euro près', () => {
    expect(buyHotel(buyer(749_000.01), listing.id, CASH_ONLY).ok).toBe(true);
    expect(buyHotel(buyer(748_999), listing.id, CASH_ONLY)).toEqual(
      refusal('insufficient-group-funds'),
    );
  });
});

describe('aperçu d’une décision', () => {
  const listing = createTestListing({ condition: 0.3, claimedCondition: 0.8 });
  const financing = { borrowed: 300_000, durationMonths: 240 };
  const amount = listing.price * 1.07 - financing.borrowed;
  const buy = (state: GameState) => buyHotel(state, listing.id, financing);

  it('montre le groupe après l’achat, sans rien acheter', () => {
    const state = createOwner({ cash: 1e6, listings: [listing] });
    const copy = structuredClone(state);
    const after = previewGroup(state, amount, buy)!;
    expect(after.hotels).toHaveLength(2);
    expect(after.cash).toBeCloseTo(1e6 - amount, 6);
    expect(state).toEqual(copy);
  });

  it('suppose que le joueur apporte ce qui manque', () => {
    const after = previewGroup(createOwner({ cash: 1_000, listings: [listing] }), amount, buy)!;
    expect(after.cash).toBeGreaterThanOrEqual(0);
    expect(after.cash).toBeLessThan(1);
    expect(getHotelDebt(after.hotels[1])).toBe(300_000);
  });

  it('ne trahit pas un défaut que le joueur ignore encore', () => {
    const conditionSeen = (isAudited: boolean) =>
      previewGroup(createOwner({ listings: [{ ...listing, isAudited }] }), amount, buy)!.hotels[1]
        .condition;
    expect(conditionSeen(false)).toBe(0.8);
    expect(conditionSeen(true)).toBe(0.3);
  });

  it('ne montre rien d’une décision impossible', () => {
    const tooMuch = { ...financing, borrowed: 5e6 };
    const state = createOwner({ listings: [listing] });
    expect(previewGroup(state, 0, (s) => buyHotel(s, listing.id, tooMuch))).toBeNull();
    expect(previewGroup({ ...state, hotelGroup: null }, amount, buy)).toBeNull();
  });
});

describe('construire un hôtel', () => {
  const plan: HotelPlan = {
    name: '  Maison  Neuve ',
    destinationId: 'nice',
    stars: 4,
    rooms: 21,
    styleId: 'design',
    amenityIds: ['bar'],
  };

  it('ouvre un chantier de 18 mois payé d’avance', () => {
    const state = createOwner({ cash: 1e7, hotels: [] }, { month: 100 });
    const { cost, maxLoan } = getPlanQuote(plan, 240, contextOf(state));
    const borrowed = maxLoan / 2;
    const after = stateAfter(buildHotel(state, plan, { borrowed, durationMonths: 240 }));
    const group = groupOf(after);
    expect(group.cash).toBeCloseTo(1e7 - cost + borrowed, 6);
    expect(group.nextHotelNumber).toBe(11);
    expect(group.hotels).toHaveLength(1);
    expect(group.hotels[0]).toMatchObject({
      id: 'hotel-10',
      name: 'Maison Neuve',
      rooms: 21,
      maxRooms: 32,
      condition: 1,
      rating: 7.5,
      openingMonth: 118,
      costBasis: cost,
      project: {
        work: { kind: 'construction' },
        cost,
        totalMonths: 18,
        monthsLeft: 18,
        closedShare: 1,
      },
    });
    // L'ouverture s'écrira au journal à la fin du chantier.
    expect(after.journal).toEqual([]);
    expect(getNetWorth(after)).toBeCloseTo(getNetWorth(state), 4);
  });

  it('refuse un projet impossible, trop cher ou trop endetté', () => {
    const state = createOwner({ cash: 1e7 });
    const { cost, maxLoan } = getPlanQuote(plan, 240, contextOf(state));
    expect(buildHotel(state, { ...plan, rooms: 5 }, CASH_ONLY)).toEqual(refusal('invalid-amount'));
    expect(buildHotel({ ...state, unlockedLevel: 5 }, plan, CASH_ONLY)).toEqual(
      refusal('locked-asset'),
    );
    expect(
      buildHotel(state, plan, { borrowed: maxLoan + 1, durationMonths: 240 }),
    ).toEqual(refusal('loan-too-large'));
    expect(buildHotel(createOwner({ cash: cost - 1 }), plan, CASH_ONLY)).toEqual(
      refusal('insufficient-group-funds'),
    );
  });

  it('crée de la valeur dans une ville recherchée, en détruit si le projet est trop luxueux', () => {
    const context = createNeutralContext(1, data);
    const getValuePerEuro = (overrides: Partial<HotelPlan>) => {
      const candidate = { ...plan, rooms: 80, styleId: 'classic', ...overrides };
      const value = getHotelValue(createBuilding(candidate), context);
      return value / getPlanQuote(candidate, 240, context).cost;
    };
    expect(getValuePerEuro({ destinationId: 'paris' })).toBeGreaterThan(1);
    const amenityIds = ['bar', 'spa', 'restaurant'];
    expect(getValuePerEuro({ destinationId: 'perigord', stars: 5, amenityIds })).toBeLessThan(0.6);
  });
});

describe('gérer un hôtel', () => {
  it('renomme un hôtel, sauf avec un nom vide', () => {
    const renamed = stateAfter(renameHotel(createOwner(), 'hotel-1', '  Le   Phare '));
    expect(groupOf(renamed).hotels[0].name).toBe('Le Phare');
    expect(renameHotel(createOwner(), 'hotel-1', ' ')).toEqual(refusal('invalid-name'));
  });

  it('applique les mêmes réglages à plusieurs hôtels, pas aux autres', () => {
    const hotels = ['a', 'b', 'c'].map((id) => createTestHotel({ id }));
    const policies = { ...standardPolicies, serviceId: 'attentive', isClosedOffSeason: true };
    const after = groupOf(
      stateAfter(setHotelPolicies(createOwner({ hotels }), ['a', 'c'], policies)),
    );
    expect(after.hotels.map(({ policies: current }) => current.serviceId)).toEqual([
      'attentive',
      'standard',
      'attentive',
    ]);
    expect(setHotelPolicies(createOwner({ hotels }), ['a', 'z'], policies)).toEqual(
      refusal('unknown-hotel'),
    );
    expect(
      setHotelPolicies(createOwner({ hotels }), ['a'], { ...policies, serviceId: 'robots' }),
    ).toEqual(refusal('unknown-option'));
  });

  it('lance un chantier payé d’avance, qui augmente la valeur investie', () => {
    const state = createOwner({ cash: 500_000 });
    const work: HotelWork = { kind: 'renovation', styleId: 'design', isPhased: true };
    const [hotel] = groupOf(state).hotels;
    const { cost, months } = getProjectQuote(hotel, work, contextOf(state));
    const group = groupOf(stateAfter(startHotelWork(state, hotel.id, work)));
    expect(group.cash).toBeCloseTo(500_000 - cost, 6);
    expect(group.hotels[0]).toMatchObject({
      project: { work, cost, totalMonths: months, monthsLeft: months, closedShare: 0.5 },
      // L'hôtel ne change qu'à la fin des travaux.
      styleId: 'classic',
      condition: 0.8,
    });
    expect(group.hotels[0].costBasis).toBeCloseTo(1_000_000 + cost, 6);
    expect(group.hotels[0].bookValue).toBeCloseTo(1_000_000 + cost, 6);
    // Des travaux ne sont pas une charge immédiate : ils s'amortissent.
    expect(group.currentYear.taxableProfit).toBe(0);
    expect(startHotelWork(createOwner({ cash: cost - 1 }), hotel.id, work)).toEqual(
      refusal('insufficient-group-funds'),
    );
  });

  it('refuse un chantier que les règles interdisent', () => {
    expect(startHotelWork(createOwner(), 'hotel-1', { kind: 'extension', rooms: 99 })).toEqual(
      refusal('no-room-to-extend'),
    );
  });
});

describe('revoir le crédit d’un hôtel', () => {
  const indebted = createTestHotel({ loan: createTestLoan(200_000, 120) });
  const state = createOwner({ hotels: [indebted] });

  it('libère de la trésorerie contre 1 % de frais', () => {
    const after = groupOf(
      stateAfter(refinanceHotel(state, 'hotel-1', { borrowed: 300_000, durationMonths: 180 })),
    );
    expect(after.cash).toBeCloseTo(200_000 + 300_000 - 200_000 - 3_000, 6);
    expect(after.currentYear.taxableProfit).toBeCloseTo(-3_000, 8);
    // Moins de 45 % de la valeur : la marge la plus basse.
    expect(after.hotels[0].loan).toEqual({ balance: 300_000, monthsLeft: 180, margin: 0.01 });
  });

  it('solde le crédit sans frais', () => {
    const after = groupOf(stateAfter(refinanceHotel(state, 'hotel-1', CASH_ONLY)));
    expect(after.cash).toBeCloseTo(0, 6);
    expect(after.hotels[0].loan).toBeNull();
    expect(refinanceHotel(createOwner(), 'hotel-1', CASH_ONLY)).toEqual(refusal('invalid-amount'));
    expect(refinanceHotel(createOwner({ cash: 199_000, hotels: [indebted] }), 'hotel-1', CASH_ONLY)).toEqual(
      refusal('insufficient-group-funds'),
    );
  });

  it('respecte la limite de la banque, nulle pendant une construction', () => {
    const { value, maxLoan } = getRefinancingOffer(indebted, 240, contextOf(state));
    expect(value).toBe(getHotelValue(indebted, contextOf(state)));
    expect(maxLoan).toBeCloseTo(value * 0.7, 6);
    const refinance = (borrowed: number) =>
      refinanceHotel(state, 'hotel-1', { borrowed, durationMonths: 240 });
    // Emprunter le maximum coûte 3 points de plus qu'un crédit prudent.
    const [hotel] = groupOf(stateAfter(refinance(maxLoan))).hotels;
    expect(hotel.loan?.margin).toBeCloseTo(0.04, 10);
    expect(refinance(maxLoan + 1)).toEqual(refusal('loan-too-large'));
    const site: Hotel = { ...indebted, project: { ...works, work: { kind: 'construction' } } };
    expect(getRefinancingOffer(site, 240, contextOf(state)).maxLoan).toBe(0);
  });

  it('ne change presque rien à la dette nette : seuls les frais l’alourdissent', () => {
    const refinanced = stateAfter(
      refinanceHotel(state, 'hotel-1', { borrowed: 500_000, durationMonths: 240 }),
    );
    const netDebt = (game: GameState) =>
      getDebtShare({ ...groupOf(game), cash: groupOf(game).cash - 300_000 }, contextOf(game)) *
      getHotelValue(indebted, contextOf(state));
    expect(netDebt(refinanced) - netDebt(state)).toBeCloseTo(5_000, 4);
  });

  it('reste possible à découvert, puisqu’elle remplit la trésorerie', () => {
    const broke = createOwner({ cash: -50_000 });
    const rescued = groupOf(
      stateAfter(refinanceHotel(broke, 'hotel-1', { borrowed: 40_000, durationMonths: 240 })),
    );
    expect(rescued.cash).toBeCloseTo(-10_400, 6);
    expect(auditListing({ ...broke, hotelGroup: { ...groupOf(broke), listings: [createTestListing()] } }, 'hotel-7')).toEqual(
      refusal('insufficient-group-funds'),
    );
  });
});

describe('vendre un hôtel', () => {
  it('encaisse le prix, frais et crédit déduits, et retient le gain imposable', () => {
    const state = createOwner({ hotels: [createTestHotel({ costBasis: 500_000, bookValue: 400_000 })] });
    const sale = getSaleProceeds(groupOf(state).hotels[0], contextOf(state));
    const after = stateAfter(sellHotel(state, 'hotel-1'));
    expect(groupOf(after).hotels).toEqual([]);
    expect(groupOf(after).cash).toBeCloseTo(200_000 + sale.net, 6);
    expect(groupOf(after).currentYear.taxableProfit).toBeCloseTo(sale.taxableGain, 6);
    expect(after.journal).toEqual([
      { month: 0, kind: 'hotel-sold', hotelName: 'Hôtel Canut', gain: sale.gain, isForced: false },
    ]);
  });

  it('attend la fin d’un chantier', () => {
    const state = createOwner({ hotels: [createTestHotel({ project: works })] });
    expect(sellHotel(state, 'hotel-1')).toEqual(refusal('project-in-progress'));
  });

  it('refuse une vente qui ne rembourse pas le crédit, faute de trésorerie', () => {
    const loan = createTestLoan(2_000_000);
    const sell = (cash: number) =>
      sellHotel(createOwner({ cash, hotels: [createTestHotel({ loan })] }), 'hotel-1');
    expect(sell(10_000)).toEqual(refusal('insufficient-group-funds'));
    expect(sell(2_000_000).ok).toBe(true);
  });

  it('coûte cher de revendre aussitôt : personne ne s’enrichit en changeant d’avis', () => {
    const listing = createTestListing();
    const context = createNeutralContext(1, data);
    const fair = { ...listing, price: getHotelValue(listing, context) };
    const state = createOwner({ cash: 1e7, hotels: [], listings: [fair] });
    const back = stateAfter(sellHotel(stateAfter(buyHotel(state, fair.id, CASH_ONLY)), fair.id));
    expect(groupOf(back).cash / 1e7).toBeLessThan(1);
    expect(1e7 - groupOf(back).cash).toBeCloseTo(fair.price * (0.07 + 0.04), 0);
  });
});

describe('équipe de direction', () => {
  it('coûte une prime de trois mois, et s’arrête sans frais', () => {
    const state = createOwner();
    const cost = getHiringCost(26_000, contextOf(state));
    expect(cost).toBeCloseTo(6_500, 8);
    const hired = stateAfter(hireTalent(state, 'revenue'));
    expect(groupOf(hired)).toMatchObject({ talentIds: ['revenue'], cash: 193_500 });
    expect(groupOf(hired).currentYear.taxableProfit).toBe(-6_500);
    expect(hireTalent(hired, 'revenue')).toEqual(refusal('already-hired'));
    const alone = stateAfter(dismissTalent(hired, 'revenue'));
    expect(groupOf(alone)).toMatchObject({ talentIds: [], cash: 193_500 });
    expect(dismissTalent(alone, 'revenue')).toEqual(refusal('unknown-option'));
  });

  it('attend le niveau 6 et une trésorerie suffisante', () => {
    expect(hireTalent(createOwner({}, { unlockedLevel: 5 }), 'revenue')).toEqual(
      refusal('locked-asset'),
    );
    expect(hireTalent(createOwner({ cash: 6_499 }), 'revenue')).toEqual(
      refusal('insufficient-group-funds'),
    );
    expect(hireTalent(createOwner(), 'magician')).toEqual(refusal('unknown-option'));
  });
});

describe('les décisions ne modifient jamais l’état reçu', () => {
  it('laisse l’ancien état intact', () => {
    const state = createOwner({ cash: 1e7, listings: [createTestListing()] });
    const copy = structuredClone(state);
    const outcomes = [
      auditListing(state, 'hotel-7'),
      negotiateListing(state, 'hotel-7', 0.1),
      buyHotel(state, 'hotel-7', CASH_ONLY),
      startHotelWork(state, 'hotel-1', { kind: 'amenity', amenityId: 'spa' }),
      sellHotel(state, 'hotel-1'),
      hireTalent(state, 'chef'),
      contributeToGroup(state, 5),
      withdrawFromGroup(state, 5),
    ];
    expect(outcomes.every(({ ok }) => ok)).toBe(true);
    expect(state).toEqual(copy);
  });
});
