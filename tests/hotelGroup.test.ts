import { describe, expect, it } from 'vitest';
import { calculateMonthlyPayment } from '../src/core/finance';
import { GAME_DATA } from '../src/core/gameData';
import {
  forecastMonths,
  ALL_YEAR,
  getHotelValue,
  getNormalAnnualProfit,
  getReferencePrice,
} from '../src/core/hotel';
import {
  advanceHotelGroup,
  applyHotelEffect,
  canSellToReassure,
  createHotel,
  createHotelGroup,
  createLoan,
  createNeutralContext,
  getAverageRating,
  getBankConcern,
  getBrand,
  getDebtShare,
  getForcedSales,
  getGroupDebt,
  getGroupHistory,
  getGroupOverdraftLimit,
  getGroupPayments,
  getGroupValue,
  getHotelContext,
  getHotelDebt,
  getLoanCapacity,
  getLoanMargin,
  getLoanPayment,
  getMarketValue,
  getMaxDebtShare,
  getNightValue,
  getOpenedHotels,
  getRanking,
  getRecessionContext,
  getRequiredContribution,
  getSaleProceeds,
  getTalentCost,
  getTalentGain,
  getTaxProvision,
  getYearEndLaurels,
  hasFailed,
  splitWithdrawal,
} from '../src/core/hotelGroup';
import { createRandom } from '../src/core/market';
import type { Hotel, HotelGroup, HotelProject, MarketPhase } from '../src/types';
import { createTestGroup, createTestHotel, createTestLoan, expectCleanNumbers } from './fixtures';

const { hotels: data } = GAME_DATA;
const neutral = createNeutralContext(1, data);

const building: HotelProject = {
  work: { kind: 'construction' },
  cost: 900_000,
  totalMonths: 18,
  monthsLeft: 6,
  closedShare: 1,
};
/** Mensualité à taux fixe sur 20 ans, sauf indication contraire : la référence des calculs. */
const paymentAt = (annualRate: number, principal: number, durationMonths = 240) =>
  calculateMonthlyPayment({ principal, annualRate, durationMonths });

/** Joue le mois `month` dans une économie calme, sauf indication contraire. */
const advance = (
  group: HotelGroup,
  month: number,
  { seed = 1, phase = 'expansion' as MarketPhase, priceLevel = 1 } = {},
) => advanceHotelGroup(group, { month, level: 7, phase, priceLevel }, data, createRandom(seed));

/** Comme `advance`, pour un groupe qui doit survivre. */
function advanceAlive(...args: Parameters<typeof advance>): HotelGroup {
  const { group } = advance(...args);
  if (!group) {
    throw new Error('The group was liquidated');
  }
  return group;
}

/** Hôtel fermé qui ne vit que de sa trésorerie : aucun hasard dans les comptes. */
const closedHotel = (overrides: Partial<Hotel> = {}): Hotel =>
  createTestHotel({ project: { ...building, monthsLeft: 99, cost: 0 }, ...overrides });

describe('lecture du groupe', () => {
  it('pondère la note moyenne par les chambres', () => {
    const hotels = [
      createTestHotel({ rooms: 10, rating: 9 }),
      createTestHotel({ rooms: 30, rating: 7 }),
    ];
    expect(getAverageRating(hotels)).toBeCloseTo(7.5, 12);
    expect(getAverageRating([])).toBe(0);
  });

  it('n’est connu que s’il est à la fois grand et bien noté', () => {
    const brand = (rooms: number, rating: number, talentIds: string[] = []) =>
      getBrand(createTestGroup({ hotels: [createTestHotel({ rooms, rating })], talentIds }), data);
    expect(brand(160, 9.4)).toBeCloseTo(0.5, 12);
    expect(brand(160, 8.3)).toBeCloseTo(0.25, 12);
    expect(brand(160, 7)).toBe(0);
    expect(brand(10, 9.4)).toBeLessThan(0.1);
    expect(brand(160, 8.3, ['brand'])).toBeCloseTo(0.4, 12);
    expect(brand(1e6, 9.9, ['brand'])).toBe(1);
    expect(getBrand(createTestGroup({ hotels: [] }), data)).toBe(0);
  });

  it('ne compte pas un hôtel en construction parmi les hôtels ouverts', () => {
    const open = createTestHotel();
    const site = createTestHotel({ id: 'hotel-2', project: building });
    const closed = createTestHotel({
      id: 'hotel-3',
      project: { ...building, work: { kind: 'renovation', styleId: 'classic', isPhased: false } },
    });
    const group = createTestGroup({ hotels: [open, site, closed] });
    expect(getOpenedHotels(group)).toEqual([open, closed]);
    expect(getHotelContext(group, 1, data).hotelCounts).toEqual({ lyon: 2 });
  });

  it('vaut sa trésorerie et ses hôtels, moins ses dettes et l’impôt à venir', () => {
    const hotel = createTestHotel({ loan: createTestLoan(300_000) });
    const group = createTestGroup({
      hotels: [hotel],
      currentYear: { revenue: 0, operatingProfit: 0, taxableProfit: 40_000 },
    });
    expect(getHotelDebt(hotel)).toBe(300_000);
    expect(getHotelDebt(createTestHotel())).toBe(0);
    expect(getGroupDebt(group)).toBe(300_000);
    expect(getGroupValue(group, 1, data)).toBeCloseTo(
      200_000 + getHotelValue(hotel, neutral) - 300_000 - 6_000,
      4,
    );
  });

  it('compte un chantier pour ce qu’il a coûté, jusqu’à sa fin', () => {
    const site = createTestHotel({ project: building });
    expect(getMarketValue(site, neutral)).toBe(900_000);
    const works = { ...building, work: { kind: 'extension', rooms: 5 } as const, cost: 50_000 };
    const extended = createTestHotel({ project: works });
    expect(getMarketValue(extended, neutral)).toBeCloseTo(
      getHotelValue(createTestHotel(), neutral) + 50_000,
      6,
    );
  });

  it('déduit les anciennes pertes de l’impôt à prévoir', () => {
    const provision = (taxableProfit: number, carriedLoss: number, priceLevel = 1) =>
      getTaxProvision(
        createTestGroup({
          carriedLoss,
          currentYear: { revenue: 0, operatingProfit: 0, taxableProfit },
        }),
        priceLevel,
      );
    expect(provision(100_000, 0)).toBeCloseTo(20_750, 8);
    expect(provision(100_000, 57_500)).toBeCloseTo(6_375, 8);
    expect(provision(100_000, 500_000)).toBe(0);
    expect(provision(-5_000, 0)).toBe(0);
  });

  it('ajoute la valeur du jour à la courbe des mois passés', () => {
    const group = createTestGroup({ history: [{ month: 3, value: 5 }] });
    expect(getGroupHistory(group, 4, 1, data)).toEqual([
      { month: 3, value: 5 },
      { month: 4, value: getGroupValue(group, 1, data) },
    ]);
  });

  it('accorde un découvert d’un demi-mois de recettes, travaux compris', () => {
    const hotel = createTestHotel();
    const limit = (hotels: Hotel[]) =>
      getGroupOverdraftLimit(createTestGroup({ hotels }), neutral);
    expect(limit([hotel])).toBeCloseTo(
      forecastMonths(hotel, ALL_YEAR, neutral).revenue / 24,
      6,
    );
    const works = {
      ...building,
      work: { kind: 'renovation', styleId: 'classic', isPhased: false } as const,
    };
    expect(limit([{ ...hotel, project: works }])).toBeCloseTo(limit([hotel]), 6);
    expect(limit([{ ...hotel, project: building }])).toBe(0);
    expect(limit([])).toBe(0);
  });
});

describe('classement', () => {
  it('place le groupe parmi des concurrents qui grandissent', () => {
    expect(getRanking(0, 0, data).rank).toBe(12);
    expect(getRanking(46, 0, data).rank).toBe(11);
    // À égalité, le concurrent reste devant.
    expect(getRanking(45, 0, data).rank).toBe(12);
    expect(getRanking(1_601, 0, data).rank).toBe(1);
    expect(getRanking(1_601, 600, data).rank).toBeGreaterThan(1);
    const { groups } = getRanking(0, 600, data);
    expect(groups.map(({ rooms }) => rooms)).toEqual(
      [...groups.map(({ rooms }) => rooms)].sort((a, b) => b - a),
    );
  });
});

describe('banque : crédits', () => {
  it('prête au plus 70 % de la valeur', () => {
    const hotel = createTestHotel();
    expect(getLoanCapacity(hotel, 100_000, 240, neutral)).toBeCloseTo(70_000, 8);
  });

  it('fait payer le risque : la marge monte avec la part financée', () => {
    expect(getLoanMargin(0, neutral)).toBe(0.01);
    expect(getLoanMargin(0.45, neutral)).toBe(0.01);
    expect(getLoanMargin(0.55, neutral)).toBeCloseTo(0.022, 12);
    expect(getLoanMargin(0.7, neutral)).toBeCloseTo(0.04, 12);
  });

  it('s’assure que le bénéfice couvre 1,4 fois la mensualité, au taux le plus cher', () => {
    const hotel = createTestHotel();
    const capacity = getLoanCapacity(hotel, 1e9, 240, neutral);
    // 3 % de taux du marché et 4 % de marge pour 70 % de la valeur.
    const annualPayments = paymentAt(0.07, capacity) * 12;
    expect((annualPayments * 1.4) / getNormalAnnualProfit(hotel, neutral)).toBeCloseTo(1, 10);
    // Une durée plus courte ou un taux plus haut alourdissent la mensualité : la banque prête moins.
    expect(getLoanCapacity(hotel, 1e9, 180, neutral)).toBeLessThan(capacity);
    expect(getLoanCapacity(hotel, 1e9, 240, { ...neutral, marketRate: 0.05 })).toBeLessThan(capacity);
  });

  it('fait suivre à la mensualité le taux du marché', () => {
    const loan = createTestLoan(200_000);
    const at = (marketRate: number) => getLoanPayment(loan, { ...neutral, marketRate });
    expect(at(0.03)).toBeCloseTo(paymentAt(0.045, 200_000), 8);
    expect(at(0.06)).toBeCloseTo(paymentAt(0.075, 200_000), 8);
    const hotels = [createTestHotel({ loan }), createTestHotel(), createTestHotel({ loan })];
    expect(getGroupPayments(createTestGroup({ hotels }), neutral)).toBeCloseTo(2 * at(0.03), 8);
    expect(getGroupPayments(createTestGroup(), neutral)).toBe(0);
  });

  it('ne prête rien à un hôtel qui perd de l’argent', () => {
    const hopeless = createTestHotel({ destinationId: 'annecy', stars: 6, rating: 1 });
    expect(getNormalAnnualProfit(hopeless, neutral)).toBeLessThan(0);
    expect(getLoanCapacity(hopeless, 1e6, 240, neutral)).toBe(0);
    expect(getLoanCapacity(createTestHotel(), 0, 240, neutral)).toBe(0);
  });

  it('écoute mieux un groupe qui a un directeur financier', () => {
    const finance = { ...neutral, talents: data.talents.filter(({ id }) => id === 'finance') };
    expect(getLoanMargin(0.4, finance)).toBeCloseTo(0.005, 12);
    expect(getLoanCapacity(createTestHotel(), 100_000, 240, finance)).toBeCloseTo(75_000, 8);
    expect(getMaxDebtShare(neutral)).toBe(0.75);
    expect(getMaxDebtShare(finance)).toBeCloseTo(0.8, 12);
  });

  it('ne crée pas de crédit pour un achat comptant', () => {
    expect(createLoan(0, 100_000, 240, neutral)).toBeNull();
    const risky = createLoan(55_000, 100_000, 180, neutral)!;
    expect(risky).toMatchObject({ balance: 55_000, monthsLeft: 180 });
    expect(risky.margin).toBeCloseTo(0.022, 12);
  });
});

describe('banque : poids de la dette', () => {
  const hotel = createTestHotel();
  const value = getHotelValue(hotel, neutral);
  /** Groupe d'un seul hôtel, qui doit `share` de sa valeur. */
  const owing = (share: number, cash = 0) =>
    createTestGroup({ cash, hotels: [{ ...hotel, loan: createTestLoan(value * share) }] });

  it('déduit la trésorerie, sans jamais descendre sous zéro', () => {
    expect(getDebtShare(owing(0.6), neutral)).toBeCloseTo(0.6, 12);
    expect(getDebtShare(owing(0.6, value * 0.1), neutral)).toBeCloseTo(0.5, 12);
    expect(getDebtShare(owing(0.6, value * -0.1), neutral)).toBeCloseTo(0.7, 12);
    expect(getDebtShare(owing(0.6, value), neutral)).toBe(0);
    expect(getDebtShare(createTestGroup({ hotels: [], cash: -100 }), neutral)).toBe(0);
  });

  it('inquiète la banque au-delà de 75 % de la valeur', () => {
    expect(getBankConcern(owing(0.749), neutral)).toBeNull();
    expect(getBankConcern(owing(0.751), neutral)).toBe('debt');
    // Un petit découvert est permis ; un découvert trop profond passe avant la dette.
    expect(getBankConcern(owing(0.1, -1_000), neutral)).toBeNull();
    expect(getBankConcern(owing(0.8, -200_000), neutral)).toBe('overdraft');
  });

  it('dit exactement combien apporter pour rassurer la banque', () => {
    const required = (group: HotelGroup) => getRequiredContribution(group, neutral);
    const limit = getGroupOverdraftLimit(owing(0), neutral);
    // Dette trop lourde, découvert trop profond, puis les deux à la fois : le pire l'emporte.
    expect(required(owing(0.8, 5_000))).toBeCloseTo(value * 0.05 - 5_000, 4);
    expect(required(owing(0.1, -limit - 7_000))).toBeCloseTo(7_000, 4);
    expect(required(owing(0.8, -limit - 7_000))).toBeCloseTo(value * 0.05 + limit + 7_000, 4);
    expect(required(owing(0.7, -limit - 7_000))).toBeCloseTo(
      Math.max(7_000, limit + 7_000 - value * 0.05),
      4,
    );
    expect(required(owing(0.5))).toBe(0);
    for (const group of [owing(0.8, 5_000), owing(0.1, -200_000), owing(0.8, -200_000)]) {
      const after = (gap: number) => ({ ...group, cash: group.cash + required(group) + gap });
      expect(getBankConcern(after(1), neutral)).toBeNull();
      expect(getBankConcern(after(-1), neutral)).not.toBeNull();
    }
  });

  it('s’alourdit au creux d’une récession, car les hôtels valent moins', () => {
    const recession = getRecessionContext(neutral);
    expect(recession).toEqual({ ...neutral, tourismIndex: 0.8 });
    // 36 % de valeur en moins, avant de déduire les travaux à prévoir.
    const share = getDebtShare(owing(0.4), recession);
    expect(share).toBeGreaterThan(0.4 / 0.64);
    expect(share).toBeLessThan(0.4 / 0.58);
    // En plein krach, la situation est déjà pire.
    expect(getRecessionContext({ ...neutral, tourismIndex: 0.65 }).tourismIndex).toBe(0.65);
  });
});

describe('vente et retraits', () => {
  it('rembourse le crédit et distingue le gain du joueur du gain imposable', () => {
    const hotel = createTestHotel({ costBasis: 500_000, bookValue: 400_000, loan: createTestLoan(100_000) });
    const value = getHotelValue(hotel, neutral);
    const sale = getSaleProceeds(hotel, neutral);
    expect(sale.net).toBeCloseTo(value * 0.96 - 100_000, 6);
    expect(sale.gain).toBeCloseTo(value * 0.96 - 500_000, 6);
    expect(sale.taxableGain).toBeCloseTo(value * 0.96 - 400_000, 6);
    expect(getSaleProceeds(hotel, neutral, 0.2).net).toBeCloseTo(value * 0.8 * 0.96 - 100_000, 6);
  });

  it('rend d’abord les apports, puis verse des dividendes', () => {
    const group = createTestGroup({ shareholderLoan: 1_000 });
    expect(splitWithdrawal(group, 400)).toEqual({ repaid: 400, dividend: 0 });
    expect(splitWithdrawal(group, 1_500)).toEqual({ repaid: 1_000, dividend: 500 });
    expect(splitWithdrawal({ ...group, shareholderLoan: 0 }, 50)).toEqual({
      repaid: 0,
      dividend: 50,
    });
  });
});

describe('événements dans les hôtels', () => {
  const first = createTestHotel();
  const second = createTestHotel({ id: 'hotel-2', stars: 5, rooms: 10 });

  it('compte les montants en nuits, selon la taille et la catégorie', () => {
    expect(getNightValue([first], neutral)).toBe(20 * 104);
    expect(getNightValue([first, second], neutral)).toBe(20 * 104 + 10 * 400);
    expect(getReferencePrice(second, createNeutralContext(2, data))).toBe(800);
    expect(getNightValue([], neutral)).toBe(0);
  });

  it('ne touche que les hôtels concernés et la trésorerie du groupe', () => {
    const lastReport = {
      revenue: 0,
      operatingProfit: 0,
      headquartersCost: 0,
      loanPayments: 0,
      overdraftFees: 0,
      tax: 0,
      eventCash: 100,
      netCashFlow: 500,
      finishedProjects: [],
    };
    const group = createTestGroup({ hotels: [first, second], lastReport });
    const effect = { nights: -2, rating: 0.3, condition: -0.1, demandRate: 0.1, demandMonths: 3 };
    const after = applyHotelEffect(group, [first], effect, 10, neutral);
    const cost = -2 * 20 * 104;
    expect(after.hotels[1]).toBe(second);
    expect(after.hotels[0].rating).toBeCloseTo(8.1, 12);
    expect(after.hotels[0].condition).toBeCloseTo(0.7, 12);
    expect(after.hotels[0].demandBoosts).toEqual([{ lastMonth: 13, rate: 0.1 }]);
    expect(after.cash).toBe(200_000 + cost);
    // Un événement est une charge ou un produit de l'entreprise : il compte pour l'impôt.
    expect(after.currentYear.taxableProfit).toBe(cost);
    expect(after.lastReport).toMatchObject({ eventCash: 100 + cost, netCashFlow: 500 + cost });
  });

  it('garde la note et l’état dans leurs bornes', () => {
    const group = createTestGroup({ hotels: [first] });
    const best = applyHotelEffect(group, [first], { rating: 9, condition: 9 }, 0, neutral);
    expect(best.hotels[0]).toMatchObject({ rating: 9.9, condition: 1, demandBoosts: [] });
    const worst = applyHotelEffect(group, [first], { rating: -20, condition: -9 }, 0, neutral);
    expect(worst.hotels[0]).toMatchObject({ rating: 1, condition: 0 });
    expect(worst.lastReport).toBeNull();
  });
});

describe('lauriers du guide', () => {
  const judge = (rating: number, laurels = 0, openingMonth = 0) =>
    getYearEndLaurels(createTestHotel({ rating, laurels, openingMonth }), 23);

  it('récompense les notes de 8,7, 9,1 et 9,5', () => {
    expect([8.69, 8.7, 9.09, 9.1, 9.5].map((rating) => judge(rating))).toEqual([0, 1, 1, 2, 3]);
  });

  it('laisse une petite marge avant de retirer un laurier', () => {
    expect(judge(8.56, 1)).toBe(1);
    expect(judge(8.54, 1)).toBe(0);
    expect(judge(8.96, 2)).toBe(2);
    // La marge ne sert qu'à garder un laurier, jamais à en gagner un.
    expect(judge(8.96, 1)).toBe(1);
  });

  it('attend un an avant de juger un hôtel', () => {
    expect(judge(9.8, 0, 12)).toBe(0);
    expect(judge(9.8, 0, 11)).toBe(3);
  });
});

describe('création du groupe', () => {
  const create = (phase: MarketPhase, seed = 1) =>
    createHotelGroup(
      'Maison',
      80_000,
      { month: 90, level: 5, phase, priceLevel: 1.2 },
      data,
      createRandom(seed),
    );

  it('commence avec l’apport du joueur, aucune dette et des annonces à étudier', () => {
    const group = create('expansion');
    expect(group).toMatchObject({
      name: 'Maison',
      foundedMonth: 90,
      cash: 80_000,
      shareholderLoan: 80_000,
      hotels: [],
      talentIds: [],
      nextHotelNumber: 4,
      bestRank: 12,
    });
    expect(group.listings).toHaveLength(3);
    expect(getGroupValue(group, 1.2, data)).toBe(80_000);
    expect(create('expansion')).toEqual(group);
  });

  it('suit la conjoncture du moment', () => {
    const expansion = create('expansion');
    expect(expansion.marketRate).toBeCloseTo(0.033, 12);
    for (const phase of ['crash', 'recession', 'recovery'] as const) {
      expect(create(phase).tourismIndex).toBeLessThan(expansion.tourismIndex);
      expect(create(phase).marketRate).toBeCloseTo(0.025, 12);
      // Fonder son groupe en pleine crise est une bonne affaire, pas une braderie.
      expect(create(phase).tourismIndex).toBeGreaterThan(0.85);
    }
  });

  it('prépare un hôtel acheté avec des réglages standards', () => {
    const { id, name, destinationId, stars, rooms, maxRooms } = createTestHotel();
    const plain = { id, name, destinationId, stars, rooms, maxRooms };
    const hotel = createHotel(
      { ...plain, styleId: 'classic', amenityIds: [], condition: 0.5, rating: 7 },
      { openingMonth: 12, cost: 500_000, loan: null },
      data,
    );
    expect(hotel).toMatchObject({
      openingMonth: 12,
      costBasis: 500_000,
      bookValue: 500_000,
      laurels: 0,
      policies: data.rules.standardPolicies,
    });
  });
});

describe('équipe de direction', () => {
  it('coûte un salaire fixe et une part des recettes', () => {
    const [talent] = data.talents;
    expect(getTalentCost(talent, 100_000, 1)).toBeCloseTo(26_000 / 12 + 600, 8);
    expect(getTalentCost(talent, 0, 2)).toBeCloseTo(26_000 / 6, 8);
  });

  it('estime le même gain avant et après l’embauche', () => {
    const group = createTestGroup({
      hotels: [createTestHotel({ rooms: 40 }), createTestHotel({ id: 'hotel-2', destinationId: 'nice' })],
      talentIds: ['housekeeping'],
    });
    const before = getTalentGain(group, 'revenue', 1, data);
    const after = getTalentGain(
      { ...group, talentIds: ['revenue', 'housekeeping'] },
      'revenue',
      1,
      data,
    );
    expect(before).toBeGreaterThan(0);
    expect(after).toBeCloseTo(before, 6);
  });

  it('ne promet rien à un groupe sans hôtel ouvert, ni un chef sans restaurant', () => {
    expect(getTalentGain(createTestGroup({ hotels: [] }), 'revenue', 1, data)).toBe(0);
    expect(getTalentGain(createTestGroup(), 'chef', 1, data)).toBe(0);
    const fed = createTestGroup({ hotels: [createTestHotel({ amenityIds: ['restaurant'] })] });
    expect(getTalentGain(fed, 'chef', 1, data)).toBeGreaterThan(0);
  });
});

describe('advanceHotelGroup : les comptes du mois', () => {
  it('fait correspondre la trésorerie, le bilan et les comptes de l’année', () => {
    const group = createTestGroup({
      hotels: [
        createTestHotel({ loan: createTestLoan(300_000) }),
        createTestHotel({ id: 'hotel-2', destinationId: 'nice', loan: createTestLoan(200_000, 100) }),
      ],
      talentIds: ['revenue', 'housekeeping'],
    });
    const after = advanceAlive(group, 15);
    const report = after.lastReport!;
    expect(after.cash - group.cash).toBeCloseTo(report.netCashFlow, 6);
    expect(report.netCashFlow).toBeCloseTo(
      report.operatingProfit -
        report.headquartersCost -
        report.loanPayments -
        report.overdraftFees -
        report.tax,
      6,
    );
    const payments = [paymentAt(0.045, 300_000), paymentAt(0.045, 200_000, 100)];
    expect(report.loanPayments).toBeCloseTo(payments[0] + payments[1], 6);
    expect(report.headquartersCost).toBeCloseTo(
      48_000 / 12 + (0.006 + 0.012) * report.revenue,
      6,
    );
    expect(after.currentYear.revenue).toBeCloseTo(report.revenue, 8);
    // Le capital remboursé ne réduit pas l'impôt ; les intérêts et l'amortissement, si.
    const interest = (500_000 * 0.045) / 12;
    const repaid = report.loanPayments - interest;
    expect(getGroupDebt(group) - getGroupDebt(after)).toBeCloseTo(repaid, 6);
    const depreciation = (2 * 1_000_000 * 0.04) / 12;
    expect(after.currentYear.taxableProfit).toBeCloseTo(
      report.operatingProfit - report.headquartersCost - interest - depreciation,
      4,
    );
  });

  it('n’ajoute pas de frais à zéro, mais facture le découvert', () => {
    const at = (cash: number) => advanceAlive(createTestGroup({ cash, hotels: [closedHotel()] }), 3);
    expect(at(1_000).cash).toBe(1_000);
    expect(at(0).cash).toBe(0);
    expectCleanNumbers(at(0));
    // 9 % par an, en taux mensuel composé, prélevés sur la trésorerie et déduits du bénéfice.
    const fees = 1_000 * (1.09 ** (1 / 12) - 1);
    const overdrawn = at(-1_000);
    expect(overdrawn.lastReport!.overdraftFees).toBeCloseTo(fees, 8);
    expect(overdrawn.cash).toBeCloseTo(-1_000 - fees, 8);
    const getTaxableProfit = (cash: number) => at(cash).currentYear.taxableProfit;
    expect(getTaxableProfit(0) - getTaxableProfit(-1_000)).toBeCloseTo(fees, 8);
  });

  it('éteint le crédit après la dernière mensualité', () => {
    const almostPaid = closedHotel({ loan: createTestLoan(60_000, 2) });
    const once = advanceAlive(createTestGroup({ hotels: [almostPaid] }), 3);
    expect(once.hotels[0].loan).toMatchObject({ monthsLeft: 1, margin: 0.015 });
    const twice = advanceAlive(once, 4);
    expect(twice.hotels[0].loan).toBeNull();
    expect(advanceAlive(twice, 5).lastReport!.loanPayments).toBe(0);
  });

  it('rembourse tout à la date prévue, même si le taux change chaque mois', () => {
    let group = createTestGroup({
      cash: 1e6,
      hotels: [closedHotel({ loan: createTestLoan(100_000, 60) })],
    });
    let repaid = 0;
    const payments = new Set<number>();
    for (let month = 12; month < 72; month++) {
      const before = getGroupDebt(group);
      group = advanceAlive(group, month, { seed: month });
      repaid += before - getGroupDebt(group);
      payments.add(group.lastReport!.loanPayments);
    }
    expect(group.hotels[0].loan).toBeNull();
    expect(repaid).toBeCloseTo(100_000, 4);
    expect(payments.size).toBeGreaterThan(30);
  });

  it('enregistre la valeur du groupe à la fin du mois précédent', () => {
    const group = createTestGroup();
    expect(advanceAlive(group, 8).history).toEqual([
      { month: 7, value: getGroupValue(group, 1, data) },
    ]);
  });

  it('ne modifie pas le groupe reçu', () => {
    const group = createTestGroup({ listings: [] });
    const copy = structuredClone(group);
    advance(group, 11);
    expect(group).toEqual(copy);
  });

  it('annonce les chantiers terminés, les nouvelles étoiles et les ouvertures', () => {
    const last = { ...building, monthsLeft: 1 };
    const group = createTestGroup({
      hotels: [
        createTestHotel({ project: { ...last, work: { kind: 'amenity', amenityId: 'spa' } } }),
        createTestHotel({
          id: 'hotel-2',
          name: 'Le Second',
          project: { ...last, work: { kind: 'upgrade', styleId: 'design' } },
        }),
        createTestHotel({ id: 'hotel-3', name: 'Le Neuf', project: last }),
      ],
      bestRank: 1,
    });
    const { group: after, events } = advance(group, 4);
    expect(after!.lastReport!.finishedProjects).toEqual([
      { hotelId: 'hotel-1', work: { kind: 'amenity', amenityId: 'spa' } },
      { hotelId: 'hotel-2', work: { kind: 'upgrade', styleId: 'design' } },
      { hotelId: 'hotel-3', work: { kind: 'construction' } },
    ]);
    expect(events).toEqual([
      { kind: 'hotel-upgraded', hotelName: 'Le Second', stars: 4 },
      {
        kind: 'hotel-opened',
        isNew: true,
        hotelName: 'Le Neuf',
        destinationId: 'lyon',
        stars: 3,
        rooms: 20,
        amount: 1_000_000,
      },
    ]);
  });
});

describe('clôture de l’année, en décembre', () => {
  const withProfit = (taxableProfit: number, carriedLoss = 0, overrides: Partial<HotelGroup> = {}) =>
    createTestGroup({
      hotels: [closedHotel({ bookValue: 0 })],
      carriedLoss,
      currentYear: { revenue: 700_000, operatingProfit: 150_000, taxableProfit },
      ...overrides,
    });

  it('paie l’impôt sur les sociétés et repart de zéro', () => {
    const after = advanceAlive(withProfit(100_000), 11);
    expect(after.lastReport!.tax).toBeCloseTo(20_750, 8);
    expect(after.cash).toBeCloseTo(200_000 - 20_750, 6);
    expect(after.currentYear).toEqual({ revenue: 0, operatingProfit: 0, taxableProfit: 0 });
    expect(after.years).toEqual([
      { month: 11, revenue: 700_000, operatingProfit: 150_000, tax: 20_750, rooms: 0, rating: 0 },
    ]);
  });

  it('ne paie rien les autres mois', () => {
    for (const month of [10, 12, 22]) {
      const after = advanceAlive(withProfit(100_000), month);
      expect(after.lastReport!.tax).toBe(0);
      expect(after.years).toEqual([]);
    }
  });

  it('reporte les pertes, puis les déduit des bénéfices suivants', () => {
    const loss = advanceAlive(withProfit(-30_000, 10_000), 11);
    expect(loss.lastReport!.tax).toBe(0);
    expect(loss.carriedLoss).toBe(40_000);
    const partial = advanceAlive(withProfit(25_000, 40_000), 23);
    expect(partial.lastReport!.tax).toBe(0);
    expect(partial.carriedLoss).toBe(15_000);
    const profit = advanceAlive(withProfit(25_000, 15_000), 35);
    expect(profit.lastReport!.tax).toBeCloseTo(1_500, 8);
    expect(profit.carriedLoss).toBe(0);
  });

  it('regroupe les verdicts du guide : une annonce pour les gains, une pour les pertes', () => {
    const rated = (id: string, rating: number, laurels: number) =>
      createTestHotel({
        id,
        name: id,
        rating,
        laurels,
        // Toujours fermé : la note du jour est celle que le guide juge.
        project: { ...building, monthsLeft: 9, work: { kind: 'extension', rooms: 1 } },
      });
    const group = createTestGroup({
      hotels: [rated('A', 9.7, 0), rated('B', 8.8, 1), rated('C', 6, 2), rated('D', 9.2, 0)],
      bestRank: 1,
    });
    const { group: after, events } = advance(group, 23);
    expect(after!.hotels.map(({ laurels }) => laurels)).toEqual([3, 1, 0, 2]);
    expect(events).toEqual([
      {
        kind: 'laurels',
        isGain: true,
        hotels: [
          { name: 'A', laurels: 3 },
          { name: 'D', laurels: 2 },
        ],
      },
      { kind: 'laurels', isGain: false, hotels: [{ name: 'C', laurels: 0 }] },
    ]);
  });
});

describe('banque : découvert prolongé', () => {
  const small = createTestHotel({ id: 'small', name: 'Le Petit', rooms: 10 });
  const big = createTestHotel({ id: 'big', name: 'Le Grand', rooms: 40 });
  /** Trou trop profond pour être comblé par les recettes du mois. */
  const inTrouble = (cash: number, overrides: Partial<HotelGroup> = {}) =>
    createTestGroup({ cash, hotels: [big, small], bestRank: 1, ...overrides });

  it('patiente deux mois, puis vend un hôtel au troisième', () => {
    let group = inTrouble(-150_000);
    for (const monthsOverLimit of [1, 2]) {
      const step = advance(group, 2 + monthsOverLimit);
      expect(step.group!.monthsOverLimit).toBe(monthsOverLimit);
      expect(step.events).toEqual([]);
      group = { ...step.group!, cash: -150_000 };
    }
    const { group: after, events } = advance(group, 5);
    // Le plus petit suffit : la banque n'en prend pas plus.
    expect(events).toEqual([
      { kind: 'hotel-sold', hotelName: 'Le Petit', gain: expect.any(Number), isForced: true },
    ]);
    expect(after!.hotels.map(({ id }) => id)).toEqual(['big']);
    expect(after!.monthsOverLimit).toBe(0);
    expect(after!.cash).toBeGreaterThan(-150_000);
  });

  it('oublie l’alerte dès que le découvert redevient acceptable', () => {
    const { group } = advance(inTrouble(-1_000, { monthsOverLimit: 2 }), 5);
    expect(group!.monthsOverLimit).toBe(0);
    expect(group!.hotels).toHaveLength(2);
  });

  it('vend le plus gros quand le petit ne suffit pas', () => {
    const { events } = advance(inTrouble(-700_000, { monthsOverLimit: 2 }), 5);
    expect(events).toMatchObject([{ kind: 'hotel-sold', hotelName: 'Le Grand' }]);
  });

  it('veut un compte positif, pas seulement un découvert plus petit', () => {
    // La vente du petit hôtel ramènerait le découvert dans la limite, sans le combler.
    const { net } = getSaleProceeds(small, neutral, 0.2);
    const group = inTrouble(-net - 40_000, { monthsOverLimit: 2 });
    const { group: after, events } = advance(group, 5);
    const withoutSmall = group.cash + after!.lastReport!.netCashFlow + net;
    const limit = getGroupOverdraftLimit({ ...group, hotels: [big] }, neutral);
    expect(withoutSmall).toBeLessThan(0);
    expect(withoutSmall).toBeGreaterThan(-limit);
    expect(events).toMatchObject([{ kind: 'hotel-sold', hotelName: 'Le Grand' }]);
    expect(after!.cash).toBeGreaterThan(0);
  });

  it('vend à prix cassé, moins cher qu’une vente choisie', () => {
    const group = inTrouble(-150_000, { monthsOverLimit: 2 });
    const { group: after } = advance(group, 5);
    const received = after!.cash - group.cash - after!.lastReport!.netCashFlow;
    const chosen = getSaleProceeds(small, neutral).net;
    expect(received / chosen).toBeGreaterThan(0.75);
    expect(received / chosen).toBeLessThan(0.85);
  });

  it('ne tire d’un chantier inachevé que ce qu’on y a mis', () => {
    const site = createTestHotel({ id: 'site', project: { ...building, cost: 300_000 } });
    const group = createTestGroup({ cash: -100_000, hotels: [site], monthsOverLimit: 2 });
    const { group: after } = advance(group, 5);
    const received = after!.cash - group.cash - after!.lastReport!.netCashFlow;
    expect(received).toBeCloseTo(300_000 * 0.8 * 0.96, 4);
  });

  it('liquide le groupe quand plus rien ne vaut son crédit', () => {
    const ruined = createTestHotel({ loan: createTestLoan(9_000_000) });
    const group = createTestGroup({
      cash: -500_000,
      hotels: [ruined],
      monthsOverLimit: 2,
      shareholderLoan: 40_000,
    });
    const { group: after, events } = advance(group, 5);
    expect(after).toBeNull();
    expect(events).toEqual([{ kind: 'group-failed', name: 'Maison Camille', loss: 40_000 }]);
  });
});

describe('banque : dette excessive', () => {
  /** Chantier : il vaut exactement ce qu'il a coûté, et ne gagne rien en attendant. */
  const site = (id: string, cost: number, borrowed: number) =>
    createTestHotel({
      id,
      name: id,
      project: { ...building, cost, monthsLeft: 99 },
      loan: createTestLoan(borrowed),
    });
  const sale = (hotelName: string) => ({
    kind: 'hotel-sold',
    hotelName,
    gain: expect.any(Number),
    isForced: true,
  });
  const indebted = (overrides: Partial<HotelGroup> = {}) =>
    createTestGroup({
      cash: 50_000,
      hotels: [site('Sain', 1e6, 500_000), site('Noyé', 1e6, 1.1e6)],
      ...overrides,
    });

  it('patiente deux mois, puis vend un hôtel par mois tant que la dette reste trop lourde', () => {
    const first = advance(indebted(), 1);
    expect(first.events).toEqual([]);
    expect(first.group!.monthsOverLimit).toBe(1);
    const second = advance(first.group!, 2);
    expect(second.events).toEqual([]);
    expect(second.group!.monthsOverLimit).toBe(2);
    // Vendre l'hôtel noyé coûterait plus qu'il ne rapporte : la banque prend l'autre.
    const third = advance(second.group!, 3);
    expect(third.events).toEqual([sale('Sain')]);
    // Toujours pas rassurée, elle n'attend pas trois mois de plus.
    expect(third.group!.monthsOverLimit).toBe(3);
    const fourth = advance(third.group!, 4);
    expect(fourth.group).toBeNull();
    expect(fourth.events).toEqual([
      { kind: 'group-failed', name: 'Maison Camille', loss: 100_000 },
    ]);
  });

  it('prend le plus petit hôtel qui la rassure', () => {
    // La dette dépasse la limite de peu : vendre « Petit » ne suffirait pas, vendre « Grand »
    // rapporterait davantage, mais « Moyen » suffit.
    const hotels = [
      site('Grand', 3e6, 2_265_000),
      site('Petit', 400_000, 302_000),
      site('Moyen', 1e6, 760_000),
    ];
    const group = indebted({ cash: 27_000, hotels, monthsOverLimit: 2 });
    expect(getDebtShare(group, neutral)).toBeCloseTo(0.75, 2);
    const { group: after, events } = advance(group, 5);
    expect(events).toEqual([sale('Moyen')]);
    expect(after!.monthsOverLimit).toBe(0);
    expect(getDebtShare(after!, neutral)).toBeLessThan(0.75);
  });

  it('vend tout quand plus aucun hôtel ne vaut son crédit', () => {
    // Vendu 768 000 € après la décote et les frais, l'hôtel laisse près de 30 000 € à rembourser.
    const last = (cash: number) =>
      advance(indebted({ cash, hotels: [site('Seul', 1e6, 800_000)], monthsOverLimit: 2 }), 5);
    const saved = last(40_000);
    expect(saved.events).toEqual([sale('Seul')]);
    expect(saved.group).toMatchObject({ hotels: [], monthsOverLimit: 0 });
    expect(saved.group!.cash).toBeGreaterThan(0);
    expect(saved.group!.cash).toBeLessThan(10_000);
    expect(last(30_000)).toEqual({
      group: null,
      events: [{ kind: 'group-failed', name: 'Maison Camille', loss: 100_000 }],
    });
  });

  it('oublie l’alerte dès que la dette redevient supportable', () => {
    const rescued = indebted({ cash: 200_000, monthsOverLimit: 2 });
    const { group, events } = advance(rescued, 5);
    expect(group!.monthsOverLimit).toBe(0);
    expect(events).toEqual([]);
  });
});

describe('banque : annonce de la vente forcée', () => {
  const site = (id: string, cost: number, borrowed: number) =>
    closedHotel({
      id,
      name: id,
      project: { ...building, cost, monthsLeft: 99 },
      loan: createTestLoan(borrowed),
    });
  const names = ({ sales }: ReturnType<typeof getForcedSales>) =>
    sales.map(({ hotel }) => hotel.name);

  it('nomme d’avance l’hôtel que la banque vendra', () => {
    const groups = [
      // « Petit » ne suffit pas à rassurer la banque, « Moyen » suffit : elle épargne « Grand ».
      [site('Grand', 3e6, 2_274_000), site('Petit', 400_000, 320_000), site('Moyen', 2e6, 1.53e6)],
      // Aucune vente ne suffit : elle prend celle qui rapporte.
      [site('Sain', 1e6, 500_000), site('Noyé', 1e6, 1.4e6)],
      // Plus aucun hôtel ne vaut son crédit : elle prend tout, et il reste une dette.
      [site('Seul', 1e6, 850_000)],
      [site('Un', 1e6, 900_000), site('Deux', 1e6, 950_000)],
    ].map((hotels) => createTestGroup({ cash: 60_000, hotels, monthsOverLimit: 2 }));
    const announced = groups.map((group) => getForcedSales(group, neutral));
    expect(announced.map(names)).toEqual([['Moyen'], ['Sain'], ['Seul'], ['Deux', 'Un']]);
    expect(announced.map(({ after }) => hasFailed(after))).toEqual([false, false, true, true]);
    groups.forEach((group, index) => {
      const { group: after, events } = advance(group, 5);
      if (hasFailed(announced[index].after)) {
        expect(after).toBeNull();
        expect(events).toMatchObject([{ kind: 'group-failed' }]);
      } else {
        expect(events).toMatchObject(
          names(announced[index]).map((hotelName) => ({ kind: 'hotel-sold', hotelName })),
        );
      }
    });
  });

  it('ne modifie pas le groupe, et compte la décote et les frais', () => {
    const group = createTestGroup({ cash: 1_000, hotels: [site('Seul', 1e6, 700_000)] });
    const before = structuredClone(group);
    const { after } = getForcedSales(group, neutral);
    expect(after.cash).toBeCloseTo(1_000 + 1e6 * 0.8 * 0.96 - 700_000, 6);
    expect(after.hotels).toEqual([]);
    expect(group).toEqual(before);
  });

  it('dit si le joueur peut se tirer d’affaire en vendant lui-même', () => {
    const canSell = (cash: number, hotels: Hotel[]) =>
      canSellToReassure(createTestGroup({ cash, hotels }), neutral);
    const value = getHotelValue(createTestHotel(), neutral);
    const open = (id: string, share: number, overrides: Partial<Hotel> = {}) =>
      createTestHotel({ id, loan: createTestLoan(value * share), ...overrides });
    // Le prix d'un hôtel rembourse son crédit, et une part de l'autre.
    expect(canSell(0, [open('a', 0.95), open('b', 0.6)])).toBe(true);
    expect(canSell(0, [open('a', 0.8)])).toBe(true);
    // Un hôtel qui vaut moins que son crédit coûte de l'argent : il en faut dans la trésorerie.
    expect(canSell(0, [open('a', 1.2)])).toBe(false);
    expect(canSell(value * 0.3, [open('a', 1.2)])).toBe(true);
    // En travaux, un hôtel ne se vend pas.
    const work = { kind: 'upgrade', styleId: 'classic' } as const;
    const project: HotelProject = { ...building, work, cost: 0 };
    expect(canSell(0, [open('a', 0.8, { project })])).toBe(false);
    expect(canSell(0, [open('a', 0.95, { project }), open('b', 0.6)])).toBe(true);
    // Une banque qui ne réclame rien n'a pas besoin d'être rassurée.
    expect(canSell(0, [open('a', 0.5)])).toBe(false);
    // À découvert, il faut que la vente rapporte.
    expect(canSell(-500_000, [open('a', 0.5)])).toBe(true);
    expect(canSell(-500_000, [open('a', 1.1)])).toBe(false);
    // Sans cet hôtel, la banque accepterait un découvert plus petit : la vente rapporterait trop peu.
    const hotels = [open('a', 0.955), open('b', 0, { project })];
    const limit = getGroupOverdraftLimit(createTestGroup({ hotels }), neutral);
    expect(getSaleProceeds(hotels[0], neutral).net).toBeGreaterThan(0);
    expect(canSell(-limit - 1_000, hotels)).toBe(false);
  });

  it('ne met pas en faillite un groupe sans hôtel, sans argent et sans dette', () => {
    const empty = createTestGroup({ cash: 0, hotels: [] });
    expect(hasFailed(empty)).toBe(false);
    expect(advance(empty, 1).group).toMatchObject({ cash: 0, hotels: [] });
    expect(advance({ ...empty, cash: -1 }, 1).group).toBeNull();
  });
});

describe('risque : ce qu’un groupe supporte selon sa dette', () => {
  const buildings = [
    createTestHotel(),
    createTestHotel({ id: 'hotel-2', destinationId: 'nice', rooms: 25 }),
    createTestHotel({ id: 'hotel-3', destinationId: 'annecy', stars: 2, rooms: 12 }),
  ];
  /** Trois hôtels financés à crédit, un peu de trésorerie, et personne pour réagir aux alertes. */
  const leveraged = (share: number, marketRate = neutral.marketRate): HotelGroup =>
    createTestGroup({
      cash: 40_000,
      bestRank: 1,
      marketRate,
      hotels: buildings.map((hotel) => {
        const value = getHotelValue(hotel, neutral);
        const loan = createLoan(value * share, value, 240, neutral);
        return { ...hotel, costBasis: value, bookValue: value, loan };
      }),
    });

  /** Sort de vingt groupes identiques : parties où tout est gardé, et faillites. */
  function play(group: HotelGroup, phases: MarketPhase[]): { intact: number; failed: number } {
    const outcomes = Array.from({ length: 20 }, (_, seed) => {
      const random = createRandom(seed);
      let current: HotelGroup | null = group;
      for (let month = 1; month <= phases.length && current; month++) {
        const phase = phases[month - 1];
        const conditions = { month, level: 7, phase, priceLevel: 1 } as const;
        ({ group: current } = advanceHotelGroup(current, conditions, data, random));
      }
      return current;
    });
    return {
      intact: outcomes.filter((outcome) => outcome?.hotels.length === 3).length,
      failed: outcomes.filter((outcome) => outcome === null).length,
    };
  }
  const months = (phase: MarketPhase, count: number): MarketPhase[] => Array(count).fill(phase);

  it('un retournement de cycle épargne la prudence et coule l’endettement maximal', () => {
    const recession = [...months('recession', 12), ...months('recovery', 12)];
    expect(play(leveraged(0.42), recession)).toEqual({ intact: 20, failed: 0 });
    expect(play(leveraged(0.7), recession).failed).toBeGreaterThanOrEqual(18);
  });

  it('une hausse de quatre points des taux suffit aussi, sans aucune crise', () => {
    const expansion = months('expansion', 24);
    expect(play(leveraged(0.42, 0.07), expansion)).toEqual({ intact: 20, failed: 0 });
    expect(play(leveraged(0.7, 0.07), expansion).failed).toBeGreaterThanOrEqual(18);
    // Sans cette hausse, le même groupe ne coule pas : c'est bien elle qui le condamne.
    expect(play(leveraged(0.7), expansion).failed).toBeLessThan(10);
  });
});

describe('conjoncture et concurrence', () => {
  /** Conjoncture du tourisme après plusieurs mois dans la même phase. */
  function tourismAfter(phase: MarketPhase, months: number): number {
    let group = createTestGroup({ hotels: [] });
    for (let month = 1; month <= months; month++) {
      group = advanceAlive(group, month, { phase, seed: month });
    }
    return group.tourismIndex;
  }

  it('s’effondre pendant un krach et se remet peu à peu', () => {
    expect(tourismAfter('crash', 1)).toBeCloseTo(1 - 0.4 * 0.18, 10);
    expect(tourismAfter('crash', 60)).toBeCloseTo(0.6, 3);
    expect(tourismAfter('expansion', 60)).toBeCloseTo(1.02, 3);
    expect(tourismAfter('recession', 60)).toBeCloseTo(0.8, 3);
  });

  it('fait varier les taux sur plusieurs années, sans les laisser s’échapper', () => {
    /** Taux de chaque mois pendant un siècle passé dans la même phase. */
    const ratesIn = (phase: MarketPhase): number[] => {
      const random = createRandom(5);
      let group = createTestGroup({ hotels: [] });
      return Array.from({ length: 1_200 }, (_, month) => {
        const conditions = { month, level: 7, phase, priceLevel: 1 } as const;
        group = advanceHotelGroup(group, conditions, data, random).group!;
        return group.marketRate;
      });
    };
    const average = (values: number[]) =>
      values.reduce((total, value) => total + value, 0) / values.length;
    const rates = ratesIn('expansion');
    expect(Math.min(...rates)).toBeGreaterThanOrEqual(0.005);
    expect(Math.max(...rates)).toBeLessThanOrEqual(0.12);
    expect(Math.max(...rates) - Math.min(...rates)).toBeGreaterThan(0.04);
    expect(average(rates)).toBeGreaterThan(0.025);
    expect(average(rates)).toBeLessThan(0.042);
    // D'un mois à l'autre, le taux bouge peu : une hausse laisse le temps de réagir.
    const steps = rates.slice(1).map((rate, index) => Math.abs(rate - rates[index]));
    expect(Math.max(...steps)).toBeLessThan(0.02);
    // La banque centrale soutient une économie en crise.
    expect(average(ratesIn('recession'))).toBeLessThan(average(rates));
  });

  it('fait passer les villes de mode sans jamais les perdre', () => {
    let group = createTestGroup({ hotels: [] });
    const seen: number[] = [];
    const random = createRandom(9);
    for (let month = 1; month <= 1_200; month++) {
      const { group: next } = advanceHotelGroup(
        group,
        { month, level: 7, phase: 'expansion', priceLevel: 1 },
        data,
        random,
      );
      group = next!;
      seen.push(...Object.values(group.trends));
    }
    expect(Object.keys(group.trends)).toHaveLength(data.destinations.length);
    const mean = seen.reduce((total, value) => total + value, 0) / seen.length;
    const deviation = Math.sqrt(
      seen.reduce((total, value) => total + (value - mean) ** 2, 0) / seen.length,
    );
    expect(Math.abs(mean)).toBeLessThan(0.03);
    expect(deviation).toBeGreaterThan(0.08);
    expect(deviation).toBeLessThan(0.14);
    expect(Math.min(...seen)).toBeGreaterThan(-0.7);
  });

  it('ne compte pas un chantier au classement avant son ouverture', () => {
    const site = createTestHotel({ rooms: 60, project: { ...building, monthsLeft: 2 } });
    const started = advance(createTestGroup({ hotels: [site] }), 1);
    expect(started.events).toEqual([]);
    expect(advance(started.group!, 2).events).toMatchObject([
      { kind: 'hotel-opened', rooms: 60 },
      { kind: 'group-rank', rank: 11 },
    ]);
  });

  it('numérote chaque annonce une seule fois', () => {
    const random = createRandom(4);
    let group = createTestGroup({ hotels: [], listings: [] });
    const firstNumber = group.nextHotelNumber;
    const seen = new Set<string>();
    for (let month = 1; month <= 120; month++) {
      const conditions = { month, level: 7, phase: 'expansion', priceLevel: 1 } as const;
      group = advanceHotelGroup(group, conditions, data, random).group!;
      const ids = group.listings.map(({ id }) => id);
      expect(new Set(ids).size).toBe(ids.length);
      ids.forEach((id) => seen.add(id));
    }
    expect(seen.size).toBeGreaterThan(20);
    expect(group.nextHotelNumber).toBe(firstNumber + seen.size);
  });

  it('ne propose jamais un hôtel qui porte le nom d’un des siens', () => {
    // Le groupe a déjà pris tous les noms prévus, sauf le premier de chaque ville.
    const hotels = data.destinations.flatMap(({ id: destinationId, hotelNames }) =>
      hotelNames.slice(1).map((name) => closedHotel({ id: name, name, destinationId })),
    );
    const freeNames = data.destinations.map(({ hotelNames }) => hotelNames[0]);
    const names = Array.from({ length: 40 }, (_, seed) =>
      advanceAlive(createTestGroup({ hotels, listings: [] }), 3, { seed }),
    ).flatMap(({ listings }) => listings.map(({ name }) => name));
    expect(names.length).toBeGreaterThan(5);
    names.forEach((name) => expect(freeNames).toContain(name));
  });

  it('ne fête chaque place gagnée au classement qu’une fois', () => {
    const group = createTestGroup({ hotels: [createTestHotel({ rooms: 60 })] });
    const first = advance(group, 1);
    expect(first.events).toEqual([{ kind: 'group-rank', rank: 11 }]);
    expect(first.group!.bestRank).toBe(11);
    expect(advance(first.group!, 2).events).toEqual([]);
  });
});
