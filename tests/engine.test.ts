import { describe, expect, it } from 'vitest';
import { getCareerOptions, makeCareerMove } from '../src/core/career';
import { getMonthlySalary } from '../src/core/work';
import { getMarketSalary } from '../src/core/common';
import {
  advanceMonth,
  advanceToNextNews,
  buyProperty,
  chooseLifeGoal,
  createInitialState,
  getLaunchReserve,
  isBankAlarmed,
  sellBusiness,
  sellProperty,
  startBusiness,
} from '../src/core/engine';
import { chooseEventOption, getAvailableChoices, getEventNightValue } from '../src/core/events';
import {
  annualToMonthlyRate,
  calculateMonthlyPayment,
  calculateMonthlyTax,
} from '../src/core/finance';
import { GAME_DATA } from '../src/core/gameData';
import { getHotelValue } from '../src/core/hotel';
import {
  auditListing,
  buildHotel,
  buyHotel,
  contributeToGroup,
  dismissTalent,
  foundHotelGroup,
  getPlanQuote,
  getPurchaseQuote,
  hireTalent,
  negotiateListing,
  refinanceHotel,
  sellHotel,
  setHotelPolicies,
  startHotelWork,
  withdrawFromGroup,
} from '../src/core/hotelActions';
import {
  createNeutralContext,
  getGroupValue,
  getHotelContext,
  getTaxProvision,
} from '../src/core/hotelGroup';
import { createRandom, type RandomGenerator } from '../src/core/market';
import { depositToSavings, withdrawFromSavings } from '../src/core/savings';
import {
  buyInPea,
  buySecurity,
  closePea,
  openPea,
  sellInPea,
  sellSecurity,
  withdrawFromPea,
} from '../src/core/securities';
import {
  getHistory,
  getMonthlyExpenses,
  getNetWorth,
  getPeaValue,
  getPlayerMetrics,
  getRemainingDebt,
  getSaleResult,
} from '../src/core/wealth';
import type {
  ActionResult,
  BusinessCommitment,
  EventEffect,
  EventOutcome,
  GameData,
  GameState,
  HotelGroup,
  HotelPlan,
  HotelProject,
  HotelWork,
  LifeEvent,
  RealEstateAsset,
} from '../src/types';
import {
  createOwner,
  createTestGroup,
  createTestHotel,
  createTestLoan,
  expectCleanNumbers,
  PLAYER,
  quietData,
  refusal,
  unwrap,
  withBusinessPlan,
} from './fixtures';

const SAVINGS = 'regulated-savings';
const ETF = 'world-etf';
const FLAT = 'rental-apartment';
const CRYPTO = 'crypto';
const COMPANY = 'own-company';

const start = (overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialState(123, PLAYER, quietData),
  ...overrides,
});

const withPrices = (state: GameState, prices: Record<string, number>): GameState => ({
  ...state,
  market: { ...state.market, prices: { ...state.market.prices, ...prices } },
});

const play = (state: GameState, months: number, data = quietData): GameState => {
  let current = state;
  for (let i = 0; i < months; i++) {
    current = unwrap(advanceMonth(current, data)).state;
  }
  return current;
};

/** Données de jeu avec un seul événement dont chaque choix a une issue certaine. */
const dataWithEvent = (effects: EventEffect[], event: Partial<LifeEvent> = {}): GameData => ({
  ...quietData,
  events: [
    {
      id: 'test-event',
      title: 'Test',
      description: 'Test',
      tone: 'routine',
      category: 'work',
      weight: 1,
      cooldownMonths: null,
      choices: [
        { id: 'yes', label: 'Oui', outcomes: [{ probability: 1, text: 'Fait', effects }] },
        { id: 'no', label: 'Non', outcomes: [{ probability: 1, text: 'Rien', effects: [] }] },
      ],
      ...event,
    },
  ],
});

/** Applique tout de suite les effets donnés, comme un choix d'événement. */
const applyChoice = (state: GameState, effects: EventEffect[]): GameState =>
  unwrap(
    chooseEventOption({ ...state, pendingEventId: 'test-event' }, 'yes', dataWithEvent(effects)),
  ).state;

describe('createInitialState', () => {
  it('démarre au niveau 1 avec un capital modeste et aucune dette', () => {
    const state = start();
    expect(state.month).toBe(0);
    expect(state.unlockedLevel).toBe(1);
    expect(state.cash).toBeGreaterThan(0);
    expect(state.cash).toBeLessThan(5_000);
    expect(getNetWorth(state)).toBe(state.cash);
  });

  it('peut être sauvegardé en JSON et repris à l’identique', () => {
    const state = play(start(), 1);
    const restored: GameState = JSON.parse(JSON.stringify(state));
    expect(restored).toEqual(state);
    expect(advanceMonth(restored, quietData)).toEqual(advanceMonth(state, quietData));
  });
});

describe('advanceMonth : budget mensuel', () => {
  it('verse le salaire, puis retire l’impôt et les dépenses', () => {
    const before = start({ cash: 1_000, baseSalary: 1_800, baseExpenses: 1_300 });
    const after = play(before, 1);
    const tax = calculateMonthlyTax(1_800, 0);
    expect(after.month).toBe(1);
    expect(after.cash).toBeCloseTo(1_000 + 1_800 - 1_300 - tax, 8);
    expect(after.lastReport).toMatchObject({ salary: 1_800, livingExpenses: 1_300, tax });
  });

  it('augmente les dépenses avec l’inflation, mais pas le salaire', () => {
    const before = start();
    const after = play(before, 24);
    const ratio = after.baseExpenses / before.baseExpenses;
    expect(ratio).toBeGreaterThan(1.02);
    expect(ratio).toBeCloseTo(after.market.priceLevel, 10);
    expect(after.baseSalary).toBe(before.baseSalary);
  });

  it('laisse un compte courant et un budget à 0 à exactement 0', () => {
    const after = play(start({ cash: 0, baseSalary: 0, baseExpenses: 0 }), 12);
    expect(after.cash).toBe(0);
    expect(after.status).toBe('playing');
  });

  it('ne modifie pas l’état reçu', () => {
    const before = start({ savings: { [SAVINGS]: 100 } });
    const snapshot = structuredClone(before);
    advanceMonth(before, quietData);
    expect(before).toEqual(snapshot);
  });

  it('donne le même marché quels que soient les choix du joueur', () => {
    const passive = play(start({ cash: 80_000, unlockedLevel: 3 }), 60);
    const investor = play(
      unwrap(
        buyProperty(
          start({ cash: 80_000, unlockedLevel: 3 }),
          FLAT,
          { downPayment: 60_000, durationMonths: 240 },
          quietData,
        ),
      ).state,
      60,
    );
    expect(investor.market).toEqual(passive.market);
  });
});

describe('découvert et faillite', () => {
  it('facture des agios et fait baisser le moral', () => {
    const after = play(start({ cash: -500, baseSalary: 0, baseExpenses: 0, morale: 60 }), 1);
    expect(after.lastReport!.overdraftFees).toBeCloseTo(500 * annualToMonthlyRate(0.16), 8);
    expect(after.cash).toBeLessThan(-500);
    expect(after.morale).toBe(56);
    expect(after.status).toBe('playing');
  });

  it('met fin à la partie quand le découvert autorisé est dépassé sans rien à vendre', () => {
    const after = play(start({ cash: -700, baseSalary: 0, baseExpenses: 500 }), 1);
    expect(after.status).toBe('bankrupt');
    expect(advanceMonth(after, quietData)).toEqual(refusal('game-over'));
    expect(depositToSavings(after, SAVINGS, 10)).toEqual(refusal('game-over'));
  });

  it('laisse une chance au joueur qui a encore de quoi rembourser', () => {
    const inTrouble = { cash: -700, baseSalary: 0, baseExpenses: 500 };
    const after = play(start({ ...inTrouble, savings: { [SAVINGS]: 5_000 } }), 1);
    expect(after.cash).toBeLessThan(-800);
    expect(after.status).toBe('playing');
    expect(unwrap(withdrawFromSavings(after, SAVINGS, 4_000)).state.cash).toBeGreaterThan(0);
  });
});

describe('livret réglementé', () => {
  it('transfère l’argent dans les deux sens sans rien perdre', () => {
    const deposited = unwrap(depositToSavings(start({ cash: 1_000 }), SAVINGS, 400)).state;
    expect(deposited.cash).toBe(600);
    expect(deposited.savings[SAVINGS]).toBe(400);
    const withdrawn = unwrap(withdrawFromSavings(deposited, SAVINGS, 400)).state;
    expect(withdrawn.cash).toBe(1_000);
    expect(withdrawn.savings[SAVINGS]).toBe(0);
  });

  it('rapporte 1,7 % par an, sans impôt', () => {
    const after = play(start({ savings: { [SAVINGS]: 10_000 } }), 12);
    expect(after.savings[SAVINGS]).toBeCloseTo(10_170, 6);
  });

  it('accepte un versement pile au plafond et refuse un euro de plus', () => {
    const state = start({ cash: 30_000 });
    expect(depositToSavings(state, SAVINGS, 22_950).ok).toBe(true);
    expect(depositToSavings(state, SAVINGS, 22_951)).toEqual(refusal('deposit-cap-exceeded'));
  });

  it('laisse les intérêts dépasser le plafond, mais plus aucun versement', () => {
    const after = play(start({ cash: 5_000, savings: { [SAVINGS]: 22_950 } }), 1);
    expect(after.savings[SAVINGS]).toBeGreaterThan(22_950);
    expect(depositToSavings(after, SAVINGS, 1)).toEqual(refusal('deposit-cap-exceeded'));
  });

  it('refuse les montants impossibles', () => {
    const state = start({ cash: 100, savings: { [SAVINGS]: 50 } });
    expect(depositToSavings(state, SAVINGS, 101)).toEqual(refusal('insufficient-funds'));
    expect(depositToSavings(state, 'inconnu', 10)).toEqual(refusal('unknown-asset'));
    expect(withdrawFromSavings(state, SAVINGS, 51)).toEqual(refusal('insufficient-holdings'));
    for (const amount of [0, -10, NaN, Infinity]) {
      expect(depositToSavings(state, SAVINGS, amount)).toEqual(refusal('invalid-amount'));
      expect(withdrawFromSavings(state, SAVINGS, amount)).toEqual(refusal('invalid-amount'));
    }
  });
});

describe('titres (ETF et action)', () => {
  const investor = () => start({ cash: 10_000, unlockedLevel: 2 });

  it('reste verrouillé au niveau 1', () => {
    expect(buySecurity(start(), ETF, 100)).toEqual(refusal('locked-asset'));
  });

  it('prélève les frais de courtage à l’achat', () => {
    const state = unwrap(buySecurity(investor(), ETF, 1_000)).state;
    expect(state.cash).toBe(9_000);
    expect(state.holdings[ETF]).toEqual({ units: 9.98, costBasis: 1_000 });
    expect(getNetWorth(state)).toBeCloseTo(9_998, 8);
  });

  it('impose la plus-value à la vente seulement', () => {
    const bought = unwrap(buySecurity(investor(), ETF, 1_000)).state;
    const doubled = withPrices(bought, { [ETF]: 200 });
    const sold = unwrap(sellSecurity(doubled, ETF, 9.98)).state;
    const received = 9.98 * 200 * 0.998;
    expect(sold.cash).toBeCloseTo(9_000 + received - (received - 1_000) * 0.314, 8);
    expect(sold.holdings).toEqual({});
  });

  it('n’impose pas une vente à perte après un krach', () => {
    const bought = unwrap(buySecurity(investor(), ETF, 1_000)).state;
    const crashed = withPrices(bought, { [ETF]: 50 });
    const sold = unwrap(sellSecurity(crashed, ETF, 9.98)).state;
    expect(sold.cash).toBeCloseTo(9_000 + 9.98 * 50 * 0.998, 8);
  });

  it('répartit le prix d’achat lors d’une vente partielle', () => {
    const bought = unwrap(buySecurity(investor(), ETF, 1_000)).state;
    const half = unwrap(sellSecurity(bought, ETF, 4.99)).state;
    expect(half.holdings[ETF].units).toBeCloseTo(4.99, 10);
    expect(half.holdings[ETF].costBasis).toBeCloseTo(500, 8);
  });

  it('refuse de vendre plus que ce que le joueur détient', () => {
    const bought = unwrap(buySecurity(investor(), ETF, 1_000)).state;
    expect(sellSecurity(bought, ETF, 10)).toEqual(refusal('insufficient-holdings'));
    expect(sellSecurity(investor(), ETF, 1)).toEqual(refusal('insufficient-holdings'));
    expect(sellSecurity(bought, ETF, 0)).toEqual(refusal('invalid-amount'));
    expect(buySecurity(investor(), ETF, 10_001)).toEqual(refusal('insufficient-funds'));
  });
});

describe('immobilier locatif', () => {
  const buyer = (overrides: Partial<GameState> = {}) =>
    start({ cash: 25_000, unlockedLevel: 3, ...overrides });
  const plan = { downPayment: 11_000, durationMonths: 240 };

  it('retire l’apport et les frais de notaire, et emprunte le reste', () => {
    const state = unwrap(buyProperty(buyer(), FLAT, plan)).state;
    expect(state.cash).toBeCloseTo(25_000 - 11_000 - 8_800, 8);
    expect(getRemainingDebt(state.properties[0].loan)).toBe(99_000);
    // Acheter coûte immédiatement les frais de notaire en patrimoine.
    expect(getNetWorth(state)).toBeCloseTo(25_000 - 8_800, 8);
  });

  it('refuse un dossier que la banque refuserait', () => {
    expect(buyProperty(start(), FLAT, plan)).toEqual(refusal('locked-asset'));
    expect(buyProperty(buyer({ cash: 19_000 }), FLAT, plan)).toEqual(
      refusal('insufficient-funds'),
    );
    expect(buyProperty(buyer(), FLAT, { ...plan, downPayment: 10_999 })).toEqual(
      refusal('down-payment-too-low'),
    );
    expect(buyProperty(buyer(), FLAT, { ...plan, durationMonths: 301 })).toEqual(
      refusal('invalid-loan-duration'),
    );
    expect(buyProperty(buyer({ baseSalary: 1_000 }), FLAT, plan)).toEqual(
      refusal('debt-ratio-exceeded'),
    );
    expect(buyProperty(buyer(), FLAT, { ...plan, downPayment: NaN })).toEqual(
      refusal('invalid-amount'),
    );
  });

  it('compte les crédits en cours dans le taux d’endettement', () => {
    const rich = buyer({ cash: 100_000 });
    const first = unwrap(buyProperty(rich, FLAT, plan)).state;
    expect(buyProperty(first, FLAT, plan)).toEqual(refusal('debt-ratio-exceeded'));
  });

  it('encaisse le loyer et paie la mensualité, les charges et l’impôt', () => {
    const bought = unwrap(buyProperty(buyer(), FLAT, plan)).state;
    const after = play(bought, 1);
    const report = after.lastReport!;
    expect([0, 580]).toContain(report.rent);
    expect(report.propertyCharges).toBe(130);
    expect(report.loanPayments).toBeCloseTo(
      calculateMonthlyPayment(bought.properties[0].loan!.terms),
      6,
    );
    expect(getRemainingDebt(after.properties[0].loan)).toBeLessThan(99_000);
  });

  it('connaît des mois sans locataire, à peu près au taux prévu', () => {
    let state = unwrap(
      buyProperty(buyer({ cash: 500_000, baseExpenses: 0 }), FLAT, {
        downPayment: 110_000,
        durationMonths: 0,
      }),
    ).state;
    expect(state.properties[0].loan).toBeNull();
    let vacantMonths = 0;
    for (let i = 0; i < 1_000; i++) {
      state = play(state, 1);
      vacantMonths += state.lastReport!.rent === 0 ? 1 : 0;
    }
    expect(vacantMonths).toBeGreaterThan(30);
    expect(vacantMonths).toBeLessThan(90);
  });

  it('éteint le crédit après la dernière mensualité', () => {
    const bought = unwrap(
      buyProperty(buyer({ cash: 120_000 }), FLAT, { downPayment: 100_000, durationMonths: 24 }),
    ).state;
    const beforeLast = play(bought, 23);
    expect(beforeLast.properties[0].loan).not.toBeNull();
    const paidOff = play(beforeLast, 1);
    expect(paidOff.properties[0].loan).toBeNull();
    expect(play(paidOff, 1).lastReport!.loanPayments).toBe(0);
  });

  it('fait perdre de l’argent en cas de revente immédiate', () => {
    const before = buyer();
    const bought = unwrap(buyProperty(before, FLAT, plan)).state;
    const sold = unwrap(sellProperty(bought, 'property-1')).state;
    expect(sold.properties).toEqual([]);
    // Notaire (8 %) et agence (5 %) perdus, aucun impôt puisqu'il n'y a pas de gain.
    expect(sold.cash).toBeCloseTo(before.cash - 110_000 * 0.13, 6);
  });

  it('refuse une vente qui ne rembourse pas le crédit après un krach', () => {
    const bought = unwrap(buyProperty(buyer(), FLAT, plan)).state;
    const crashed = withPrices(bought, { [FLAT]: 70_000 });
    expect(sellProperty(crashed, 'property-1')).toEqual(refusal('insufficient-funds'));
    expect(sellProperty(crashed, 'inconnu')).toEqual(refusal('insufficient-holdings'));
  });
});

describe('cryptomonnaie', () => {
  const trader = () => start({ cash: 10_000, unlockedLevel: 4 });

  it('reste verrouillée jusqu’au niveau 4', () => {
    expect(buySecurity(start({ cash: 10_000, unlockedLevel: 3 }), CRYPTO, 100)).toEqual(
      refusal('locked-asset'),
    );
    expect(buySecurity(trader(), CRYPTO, 100).ok).toBe(true);
  });

  it('prend 1 % de frais et impose le gain à la revente', () => {
    const bought = unwrap(buySecurity(trader(), CRYPTO, 1_000)).state;
    expect(bought.holdings[CRYPTO].units).toBeCloseTo(0.99, 10);
    const tripled = withPrices(bought, { [CRYPTO]: 3_000 });
    const sold = unwrap(sellSecurity(tripled, CRYPTO, bought.holdings[CRYPTO].units)).state;
    const received = 0.99 * 3_000 * 0.99;
    expect(sold.cash).toBeCloseTo(9_000 + received - (received - 1_000) * 0.314, 6);
  });

  it('peut perdre presque toute sa valeur sans jamais devenir négative', () => {
    const bought = unwrap(buySecurity(trader(), CRYPTO, 10_000)).state;
    const ruined = withPrices(bought, { [CRYPTO]: 0.01 });
    const sold = unwrap(sellSecurity(ruined, CRYPTO, bought.holdings[CRYPTO].units)).state;
    expect(sold.cash).toBeGreaterThan(0);
    expect(sold.cash).toBeLessThan(1);
  });
});

describe('création d’entreprise', () => {
  /** Données du jeu où l'entreprise ferme à coup sûr (1) ou jamais (0), sans autre hasard. */
  const dataWithFailureRate = (monthlyFailureRate: number): GameData => {
    const stage = { annualGrowth: 0, annualVolatility: 0, monthlyFailureRate };
    return withBusinessPlan(
      {
        profitVolatility: 0,
        launchProfitRatio: -1,
        earlyStage: { ...stage, durationMonths: 36 },
        matureStage: stage,
      },
      { marketSensitivity: 0 },
    );
  };
  const safeData = dataWithFailureRate(0);
  const doomedData = dataWithFailureRate(1);

  const founder = (overrides: Partial<GameState> = {}) =>
    start({ cash: 60_000, unlockedLevel: 4, ...overrides });
  const launched = (
    overrides: Partial<GameState> = {},
    commitment: BusinessCommitment = 'side',
  ) => unwrap(startBusiness(founder(overrides), COMPANY, commitment)).state;
  /** Remplace l'entreprise par une version déjà bien établie. */
  const established = (
    normalMonthlyProfit: number,
    commitment: BusinessCommitment = 'side',
    overrides: Partial<GameState> = {},
  ) => {
    const state = launched(overrides, commitment);
    const [business] = state.businesses;
    return { ...state, businesses: [{ ...business, monthsActive: 60, normalMonthlyProfit }] };
  };

  it('coûte l’investissement initial, ajusté à l’inflation', () => {
    const state = launched();
    expect(state.cash).toBe(20_000);
    expect(state.businesses).toEqual([
      {
        id: 'business-1',
        assetId: COMPANY,
        costBasis: 40_000,
        monthsActive: 0,
        normalMonthlyProfit: 1_000,
        commitment: 'side',
      },
    ]);
    const later = founder();
    later.market = { ...later.market, priceLevel: 1.25 };
    expect(unwrap(startBusiness(later, COMPANY, 'side')).state.cash).toBe(10_000);
  });

  it('refuse un projet verrouillé, trop cher ou en double', () => {
    const attempt = (state: GameState, assetId = COMPANY) =>
      startBusiness(state, assetId, 'full-time');
    expect(attempt(founder({ unlockedLevel: 3 }))).toEqual(refusal('locked-asset'));
    expect(attempt(founder({ cash: 39_999 }))).toEqual(refusal('insufficient-funds'));
    expect(attempt(founder(), 'inconnu')).toEqual(refusal('unknown-asset'));
    expect(attempt({ ...launched(), cash: 90_000 })).toEqual(refusal('business-limit-reached'));
    expect(attempt(founder({ status: 'bankrupt' }))).toEqual(refusal('game-over'));
  });

  it('fait payer ses pertes de démarrage au joueur, sans impôt', () => {
    const after = play(launched(), 1, safeData);
    const report = after.lastReport!;
    expect(report.businessProfit).toBe(-1_000);
    // Le lancement prend un jour de travail par semaine : le salaire tombe à 80 %.
    expect(report.salary).toBeCloseTo(1_440, 8);
    expect(report.tax).toBeCloseTo(calculateMonthlyTax(1_440, 0), 8);
    expect(after.cash).toBeCloseTo(20_000 + report.netCashFlow, 8);
  });

  it('verse ses bénéfices une fois lancée, imposés à 31,4 %', () => {
    const report = play(established(2_000), 1, safeData).lastReport!;
    expect(report.businessProfit).toBe(2_000);
    expect(report.tax).toBeCloseTo(calculateMonthlyTax(1_800, 0) + 628, 8);
  });

  it('peut mettre le compte à découvert si le joueur n’a pas de réserve', () => {
    const after = play(launched({ cash: 40_100, baseSalary: 1_300 }), 1, safeData);
    expect(after.cash).toBeLessThan(0);
    // L'entreprise a encore une valeur de revente : la partie continue.
    expect(after.status).toBe('playing');
  });

  it('fait perdre la mise et du moral en cas d’échec, sans dette', () => {
    const before = launched({ morale: 60 });
    const after = play(before, 1, doomedData);
    expect(after.businesses).toEqual([]);
    expect(after.lastReport!.failedBusinesses).toEqual(before.businesses);
    expect(after.lastReport!.businessProfit).toBe(0);
    expect(after.morale).toBe(40.5);
    expect(getNetWorth(after)).toBe(after.cash);
    // L'échec n'est annoncé qu'une fois, et le joueur peut recommencer.
    expect(play(after, 1, doomedData).lastReport!.failedBusinesses).toEqual([]);
    const again = unwrap(startBusiness({ ...after, cash: 50_000 }, COMPANY, 'side')).state;
    expect(again.businesses[0].id).toBe('business-2');
  });

  it('compte dans le patrimoine à sa valeur de revente', () => {
    const state = launched();
    // 1 000 € × 12 mois × 4 ans × 30 % au lancement
    expect(getNetWorth(state)).toBeCloseTo(20_000 + 14_400, 8);
  });

  it('impose la plus-value d’une belle revente', () => {
    const state = established(5_000);
    const sold = unwrap(sellBusiness(state, 'business-1')).state;
    const received = 5_000 * 12 * 4 * 0.95;
    expect(sold.businesses).toEqual([]);
    expect(sold.cash).toBeCloseTo(20_000 + received - (received - 40_000) * 0.314, 6);
  });

  it('revend à perte sans impôt pendant le lancement', () => {
    const sold = unwrap(sellBusiness(launched(), 'business-1')).state;
    expect(sold.cash).toBeCloseTo(20_000 + 14_400 * 0.95, 6);
    expect(sellBusiness(sold, 'business-1')).toEqual(refusal('insufficient-holdings'));
  });

  it('ne change pas l’évolution du marché', () => {
    const passive = play(founder(), 60, safeData);
    const active = play(launched(), 60, safeData);
    expect(active.market).toEqual(passive.market);
  });

  describe('réserve à prévoir pour le lancement', () => {
    const reserve = (state: GameState, commitment: BusinessCommitment) =>
      getLaunchReserve(state, COMPANY, commitment, safeData);

    it('annonce le creux du compte courant, au centime près sans hasard', () => {
      for (const commitment of ['side', 'full-time'] as const) {
        // Un salaire trop juste pour absorber les premières pertes.
        const state = founder({ cash: 100_000, baseSalary: 1_300 });
        let current = unwrap(startBusiness(state, COMPANY, commitment, safeData)).state;
        const startingCash = current.cash;
        let lowest = startingCash;
        for (let month = 0; month < 24; month++) {
          // Les dépenses restent au prix du départ : l'estimation ignore l'inflation à venir.
          current = play({ ...current, baseExpenses: state.baseExpenses }, 1, safeData);
          lowest = Math.min(lowest, current.cash);
        }
        expect(reserve(state, commitment)).toBeGreaterThan(1_000);
        expect(reserve(state, commitment) / (startingCash - lowest), commitment).toBeCloseTo(1, 1);
      }
    });

    it('est bien plus grande à plein temps, et nulle avec un bon salaire', () => {
      const state = founder();
      expect(reserve(state, 'full-time')).toBeGreaterThan(5 * reserve(state, 'side'));
      expect(reserve(founder({ baseSalary: 9_000 }), 'side')).toBe(0);
    });

    it('suit les prix', () => {
      const state = founder();
      const { market } = state;
      const later = {
        ...state,
        market: { ...market, priceLevel: 2 },
        baseSalary: state.baseSalary * 2,
        baseExpenses: state.baseExpenses * 2,
      };
      expect(reserve(later, 'full-time')).toBeCloseTo(2 * reserve(state, 'full-time'), 6);
    });
  });

  describe('à côté de son travail', () => {
    it('rend tout son salaire au joueur une fois lancée', () => {
      const report = play(established(900), 1, safeData).lastReport!;
      expect(report.salary).toBe(1_800);
    });

    it('fatigue pendant le lancement, un peu moins ensuite', () => {
      const tired = play(launched({ morale: 60 }), 1, safeData);
      expect(tired.morale).toBe(59.5);
      const settle = (state: GameState) => play({ ...state, cash: 200_000 }, 90, safeData).morale;
      expect(settle(established(900))).toBeCloseTo(56, 8);
    });
  });

  describe('à plein temps', () => {
    const quit = (overrides: Partial<GameState> = {}) => launched(overrides, 'full-time');

    it('remplace le salaire par un projet plus ambitieux', () => {
      const state = quit();
      expect(state).toMatchObject({ workStatus: 'founder', cash: 20_000 });
      expect(state.businesses[0]).toMatchObject({
        commitment: 'full-time',
        formerWorkStatus: 'employee',
      });
      expect(state.businesses[0].normalMonthlyProfit).toBeGreaterThan(2_000);
      expect(state.journal.at(-1)).toEqual({ month: 0, kind: 'job-quit', assetId: COMPANY });
      expect(getMonthlySalary(state)).toBe(0);
      expect(play(state, 1, safeData).lastReport).toMatchObject({ salary: 0, tax: 0 });
    });

    it('ne donne plus droit au crédit', () => {
      const plan = { downPayment: 15_000, durationMonths: 240 };
      const rich = { cash: 90_000, baseSalary: 6_000 };
      expect(buyProperty(launched(rich), FLAT, plan).ok).toBe(true);
      expect(buyProperty(quit(rich), FLAT, plan)).toEqual(refusal('debt-ratio-exceeded'));
    });

    it('gagne moins pendant une maladie ou un congé', () => {
      const modifiers = [{ lastMonth: 12, salaryRate: -0.25, monthlyExpenses: 0 }];
      const slowed = { ...established(2_000, 'full-time'), modifiers };
      expect(play(slowed, 1, safeData).lastReport!.businessProfit).toBeCloseTo(1_500, 8);
      // À côté du travail, c'est le salaire qui baisse, pas le bénéfice.
      const employed = play({ ...established(2_000), modifiers }, 1, safeData).lastReport!;
      expect(employed).toMatchObject({ businessProfit: 2_000, salary: 1_350 });
      // Une perte ne diminue pas quand on travaille moins.
      const launching = { ...quit(), modifiers };
      expect(play(launching, 1, safeData).lastReport!.businessProfit).toBe(
        -launching.businesses[0].normalMonthlyProfit,
      );
    });

    it('rend son ancien métier au joueur après un échec, un peu sous le prix du marché', () => {
      const state = quit({ workStatus: 'freelance', cash: 90_000 });
      const failed = play(state, 1, doomedData);
      const { comeback } = GAME_DATA.careers;
      expect(failed.workStatus).toBe('freelance');
      expect(failed.baseSalary).toBeCloseTo(getMarketSalary(failed) * comeback.salaryShare, 8);
      // Quelques mois de recherche d'abord, avec une partie seulement des revenus.
      const search = comeback.searchIncomeShare * failed.baseSalary;
      expect(getMonthlySalary(failed)).toBeCloseTo(search, 8);
      const settled = play(failed, comeback.searchMonths);
      expect(getMonthlySalary(settled)).toBe(settled.baseSalary);
    });

    it('rend aussi son métier au joueur quand il la revend', () => {
      const sold = unwrap(sellBusiness(established(3_000, 'full-time'), 'business-1')).state;
      expect(sold.workStatus).toBe('employee');
      expect(getMonthlySalary(sold)).toBeGreaterThan(0);
      const kept = unwrap(sellBusiness(established(3_000), 'business-1')).state;
      expect(kept.modifiers).toEqual([]);
      expect(kept.baseSalary).toBe(1_800);
    });
  });
});

describe('historique mensuel', () => {
  it('commence vide et ajoute un point par mois terminé', () => {
    expect(start().history).toEqual([]);
    const { history } = play(start(), 24);
    expect(history.map(({ month }) => month)).toEqual(Array.from({ length: 24 }, (_, i) => i));
    expect(history[0].netWorth).toBe(1_500);
    expect(history[0].prices).toEqual(start().market.prices);
  });

  it('enregistre la fin du mois, achats et ventes du joueur compris', () => {
    const rich = start({ cash: 10_000, unlockedLevel: 4 });
    const bought = unwrap(buySecurity(rich, CRYPTO, 5_000)).state;
    const { history } = play(bought, 1);
    // 1 % de frais sur 5 000 €
    expect(history[0].netWorth).toBeCloseTo(9_950, 8);
  });

  it('termine toujours par la situation actuelle, sans l’enregistrer', () => {
    const state = play(start(), 3);
    const poorer = { ...state, cash: state.cash - 100 };
    expect(getHistory(poorer)).toHaveLength(4);
    expect(getHistory(poorer).at(-1)).toEqual({
      month: 3,
      netWorth: getNetWorth(poorer),
      // Rien n'est placé : tout ce que possède le joueur vient de lui.
      saved: poorer.cash,
      prices: poorer.market.prices,
    });
    expect(poorer.history).toHaveLength(3);
  });

  it('n’est pas modifié quand le mois suivant est refusé', () => {
    const state = { ...play(start(), 2), pendingEventId: 'car-breakdown' };
    expect(advanceMonth(state)).toEqual(refusal('event-pending'));
    expect(state.history).toHaveLength(2);
  });
});

describe('getSaleResult', () => {
  const investor = () => start({ cash: 100_000, unlockedLevel: 4 });

  it('compte frais et impôt sur la vente partielle d’un titre', () => {
    const bought = unwrap(buySecurity(investor(), CRYPTO, 1_000)).state;
    const doubled = withPrices(bought, { [CRYPTO]: 2_000 });
    const sold = unwrap(sellSecurity(doubled, CRYPTO, bought.holdings[CRYPTO].units / 2)).state;
    const received = 0.495 * 2_000 * 0.99;
    expect(getSaleResult(doubled, sold)!.cost).toBeCloseTo(500, 8);
    expect(getSaleResult(doubled, sold)!.gain).toBeCloseTo((received - 500) * (1 - 0.314), 8);
  });

  it('est négatif pour une vente à perte', () => {
    const bought = unwrap(buySecurity(investor(), CRYPTO, 1_000)).state;
    const halved = withPrices(bought, { [CRYPTO]: 500 });
    const sold = unwrap(sellSecurity(halved, CRYPTO, bought.holdings[CRYPTO].units)).state;
    expect(getSaleResult(halved, sold)!.gain).toBeCloseTo(0.99 * 500 * 0.99 - 1_000, 8);
  });

  it('ne confond pas le remboursement du crédit avec une perte', () => {
    const plan = { downPayment: 60_000, durationMonths: 240 };
    const owner = unwrap(buyProperty(start({ cash: 90_000, unlockedLevel: 4, baseSalary: 6_000 }), FLAT, plan)).state;
    const price = 200_000;
    const risen = withPrices(owner, { [FLAT]: price });
    const sold = unwrap(sellProperty(risen, 'property-1')).state;
    const flat = GAME_DATA.assets.find(({ id }) => id === FLAT) as RealEstateAsset;
    const beforeTax = price * (1 - flat.resaleFeeRate) - owner.properties[0].costBasis;
    expect(getSaleResult(risen, sold)!.gain).toBeCloseTo(beforeTax * (1 - 0.362), 6);
  });

  it('ne prend ni un achat ni un versement pour une vente', () => {
    const before = investor();
    expect(getSaleResult(before, unwrap(startBusiness(before, COMPANY, 'side')).state)).toBeNull();
    expect(getSaleResult(before, unwrap(buySecurity(before, ETF, 500)).state)).toBeNull();
    expect(getSaleResult(before, unwrap(depositToSavings(before, SAVINGS, 500)).state)).toBeNull();
  });
});

describe('événements de vie', () => {
  it('bloque le mois suivant tant que le joueur n’a pas choisi', () => {
    const data = dataWithEvent([{ cash: -100 }]);
    let state = start();
    while (state.pendingEventId === null) {
      state = play(state, 1, data);
    }
    expect(advanceMonth(state, data)).toEqual(refusal('event-pending'));
    expect(chooseEventOption(state, 'inconnu', data)).toEqual(refusal('unknown-choice'));

    const chosen = unwrap(chooseEventOption(state, 'yes', data));
    expect(chosen.outcome.text).toBe('Fait');
    expect(chosen.state.pendingEventId).toBeNull();
    expect(advanceMonth(chosen.state, data).ok).toBe(true);
    expect(chooseEventOption(chosen.state, 'yes', data)).toEqual(refusal('no-event-pending'));
  });

  it('change le solde, le salaire, les dépenses et le moral', () => {
    const state = start({ cash: 1_000, baseSalary: 2_000, baseExpenses: 1_000, morale: 50 });
    const after = applyChoice(state, [
      { cash: -300, salaryRate: 0.1, monthlyExpenses: 50, morale: -5 },
    ]);
    expect(after.cash).toBe(700);
    expect(after.baseSalary).toBeCloseTo(2_200, 8);
    expect(after.baseExpenses).toBe(1_050);
    expect(after.morale).toBe(45);
  });

  it('ajoute le coût immédiat d’un choix au bilan du mois, pas le coût différé', () => {
    const state = play(start(), 1);
    const after = applyChoice(state, [{ cash: -300 }, { delayMonths: 2, cash: 1_000 }]);
    const cost = -300 * state.market.priceLevel;
    expect(after.lastReport!.eventCash).toBeCloseTo(cost, 8);
    expect(after.lastReport!.netCashFlow).toBeCloseTo(state.lastReport!.netCashFlow + cost, 8);
    expect(state.lastReport!.eventCash).toBe(0);
  });

  it('garde le moral entre 0 et 100 et les dépenses au-dessus de 0', () => {
    const state = start();
    expect(applyChoice(state, [{ morale: -500 }]).morale).toBe(0);
    expect(applyChoice(state, [{ morale: 500 }]).morale).toBe(100);
    expect(applyChoice(state, [{ monthlyExpenses: -9_999 }]).baseExpenses).toBe(0);
  });

  it('peut mettre le compte à découvert', () => {
    expect(applyChoice(start({ cash: 100 }), [{ cash: -300 }]).cash).toBe(-200);
  });

  it('refuse une dépense volontaire au-delà du découvert autorisé', () => {
    const data = dataWithEvent([{ cash: -4_500 }]);
    const state = { ...start({ cash: 1_500 }), pendingEventId: 'test-event' };
    expect(getAvailableChoices(state, data).map(({ id }) => id)).toEqual(['no']);
    expect(chooseEventOption(state, 'yes', data)).toEqual(refusal('insufficient-funds'));
    expect(chooseEventOption({ ...state, cash: 3_700 }, 'yes', data).ok).toBe(true);
    expect(chooseEventOption({ ...state, cash: 3_699 }, 'yes', data).ok).toBe(false);
  });

  it('ne bloque jamais la partie quand aucun choix n’est abordable', () => {
    const costly = (id: string, cash: number) => ({
      id,
      label: id,
      outcomes: [{ probability: 1, text: id, effects: [{ cash }] }],
    });
    const data = dataWithEvent([], { choices: [costly('a', -500), costly('b', -900)] });
    const state = { ...start({ cash: -700 }), pendingEventId: 'test-event' };
    expect(getAvailableChoices(state, data)).toHaveLength(2);
    expect(unwrap(chooseEventOption(state, 'a', data)).state.cash).toBe(-1_200);
  });

  it('ajuste les montants à l’inflation', () => {
    const state = start({ cash: 1_000 });
    const later = { ...state, market: { ...state.market, priceLevel: 1.5 } };
    expect(applyChoice(later, [{ cash: -100 }]).cash).toBe(850);
  });

  it('limite un effet temporaire à sa durée exacte', () => {
    const state = applyChoice(start({ baseSalary: 2_000, baseExpenses: 1_000 }), [
      { salaryRate: -0.5, monthlyExpenses: 100, durationMonths: 3 },
    ]);
    const salaries: number[] = [];
    let current = state;
    for (let i = 0; i < 5; i++) {
      current = play(current, 1);
      salaries.push(current.lastReport!.salary);
    }
    expect(salaries).toEqual([1_000, 1_000, 1_000, 2_000, 2_000]);
    expect(getMonthlyExpenses(state, quietData)).toBe(1_100);
    expect(getMonthlyExpenses(current, quietData)).toBeCloseTo(current.baseExpenses, 8);
    expect(current.modifiers).toEqual([]);
  });

  it('déclenche un effet différé au bon mois, une seule fois', () => {
    const state = applyChoice(start({ baseSalary: 2_000 }), [
      { delayMonths: 2, cash: 500, salaryRate: 0.1 },
    ]);
    expect(state.cash).toBe(start().cash);
    const eventCash: number[] = [];
    let current = state;
    for (let i = 0; i < 4; i++) {
      current = play(current, 1);
      eventCash.push(current.lastReport!.eventCash);
    }
    expect(eventCash).toEqual([0, 500, 0, 0]);
    expect(getMonthlySalary(current)).toBeCloseTo(2_200, 8);
    expect(current.scheduledEffects).toEqual([]);
  });

  it('tire les issues selon leurs probabilités', () => {
    const outcomes: EventOutcome[] = [
      { probability: 0.7, text: 'A', effects: [] },
      { probability: 0.3, text: 'B', effects: [] },
    ];
    const data = dataWithEvent([], { choices: [{ id: 'risk', label: 'Risque', outcomes }] });
    let state = start();
    let countA = 0;
    for (let i = 0; i < 2_000; i++) {
      const result = unwrap(
        chooseEventOption({ ...state, pendingEventId: 'test-event' }, 'risk', data),
      );
      state = result.state;
      countA += result.outcome.text === 'A' ? 1 : 0;
    }
    expect(countA / 2_000).toBeGreaterThan(0.66);
    expect(countA / 2_000).toBeLessThan(0.74);
  });

  const occurrences = (event: Partial<LifeEvent>, months: number, state = start()): number[] => {
    const data = dataWithEvent([], event);
    const seen: number[] = [];
    let current = state;
    for (let i = 0; i < months; i++) {
      current = play(current, 1, data);
      if (current.pendingEventId) {
        seen.push(current.month);
        current = unwrap(chooseEventOption(current, 'no', data)).state;
      }
    }
    return seen;
  };

  it('respecte le délai entre deux apparitions et les événements uniques', () => {
    const repeated = occurrences({ cooldownMonths: 24 }, 300);
    expect(repeated.length).toBeGreaterThan(3);
    for (let i = 1; i < repeated.length; i++) {
      expect(repeated[i] - repeated[i - 1]).toBeGreaterThanOrEqual(24);
    }
    expect(occurrences({ cooldownMonths: null }, 300)).toHaveLength(1);
  });

  it('respecte les conditions d’apparition', () => {
    expect(occurrences({ conditions: { minMonth: 50 } }, 120)[0]).toBeGreaterThanOrEqual(50);
    expect(occurrences({ conditions: { maxMorale: 35 } }, 120)).toEqual([]);
    expect(occurrences({ conditions: { minLevel: 4 } }, 120)).toEqual([]);
    expect(occurrences({ conditions: { maxMorale: 35 } }, 24, start({ morale: 0 }))).toHaveLength(1);
  });

  it('réserve un événement à la situation professionnelle prévue', () => {
    const forFreelance = { conditions: { workStatus: 'freelance' as const } };
    expect(occurrences(forFreelance, 120)).toEqual([]);
    expect(occurrences(forFreelance, 120, start({ workStatus: 'freelance' }))).toHaveLength(1);
  });
});

describe('déblocages en cours de partie', () => {
  it('ouvre les placements après trois mois d’épargne de précaution', () => {
    const state = start({ savings: { [SAVINGS]: 4_500 } });
    expect(state.unlockedLevel).toBe(1);
    const after = play(state, 1);
    expect(after.unlockedLevel).toBe(2);
    expect(buySecurity(after, ETF, 100).ok).toBe(true);
  });
});

describe('groupe hôtelier dans la partie', () => {
  const site: HotelProject = {
    work: { kind: 'construction' },
    cost: 900_000,
    totalMonths: 18,
    monthsLeft: 9,
    closedShare: 1,
  };

  it('compte dans le patrimoine et dans les chiffres clés', () => {
    const hotels = [
      createTestHotel({ rooms: 10, rating: 9 }),
      createTestHotel({ id: 'hotel-2', rooms: 30, rating: 8 }),
      // Un chantier a une valeur, mais ne compte pas encore comme un hôtel.
      createTestHotel({ id: 'hotel-3', rooms: 50, project: site }),
    ];
    const state = createOwner({ hotels });
    const alone = { ...state, hotelGroup: null };
    const value = getGroupValue(state.hotelGroup!, 1, GAME_DATA.hotels);
    expect(getNetWorth(state) - getNetWorth(alone)).toBeCloseTo(value, 6);
    expect(getPlayerMetrics(state, quietData)).toMatchObject({
      hotelCount: 2,
      hotelRoomCount: 40,
      hotelRating: 8.25,
    });
    expect(getPlayerMetrics(alone, quietData)).toMatchObject({
      hotelCount: 0,
      hotelRoomCount: 0,
      hotelRating: 0,
    });
  });

  it('tient des comptes séparés de ceux du joueur', () => {
    const state = createOwner();
    const after = play(state, 1);
    const alone = play({ ...state, hotelGroup: null }, 1);
    expect(after.lastReport).toEqual(alone.lastReport);
    expect(after.cash).toBe(alone.cash);
    expect(after.hotelGroup!.cash).not.toBe(state.hotelGroup!.cash);
    // Le marché et la vie du joueur ne dépendent pas de ses hôtels.
    expect(after.market).toEqual(alone.market);
    expect(after.randomStates).toMatchObject({
      market: alone.randomStates.market,
      life: alone.randomStates.life,
    });
  });

  it('écrit au journal du joueur ce qui arrive au groupe', () => {
    const last: HotelProject = {
      work: { kind: 'upgrade', styleId: 'classic' },
      cost: 1,
      totalMonths: 6,
      monthsLeft: 1,
      closedShare: 1,
    };
    const state = createOwner({ hotels: [createTestHotel({ project: last })], bestRank: 1 });
    expect(play(state, 1).journal).toContainEqual({
      month: 1,
      kind: 'hotel-upgraded',
      hotelName: 'Hôtel Canut',
      stars: 4,
    });
  });

  it('laisse les biens personnels intacts quand la banque liquide le groupe', () => {
    const loan = createTestLoan(9_000_000);
    const state = createOwner(
      { cash: -900_000, hotels: [createTestHotel({ loan })], monthsOverLimit: 2 },
      { savings: { [SAVINGS]: 10_000 }, morale: 60 },
    );
    const after = play(state, 1);
    expect(after.hotelGroup).toBeNull();
    expect(after.status).toBe('playing');
    expect(after.cash).toBeGreaterThan(state.cash);
    expect(after.savings[SAVINGS]).toBeGreaterThan(10_000);
    expect(after.morale).toBeCloseTo(40.5, 10);
    expect(after.journal.at(-1)).toMatchObject({ kind: 'group-failed', loss: 100_000 });
    // Le joueur peut fonder un nouveau groupe.
    expect(foundHotelGroup(after, 'Encore', 10_000).ok).toBe(true);
  });

  /** Compte d'un joueur sans salaire, au bord de la faillite après un mois avec ce groupe. */
  function getBreakingPoint(hotelGroup: HotelGroup | null): number {
    const savings = { [SAVINGS]: 20_000 };
    const playFrom = (cash: number) =>
      play({ ...createOwner({}, { cash, baseSalary: 0, savings }), hotelGroup }, 1);
    let [bankrupt, safe] = [-3e6, 1e6];
    while (safe - bankrupt > 0.01) {
      const middle = (bankrupt + safe) / 2;
      if (playFrom(middle).status === 'bankrupt') {
        bankrupt = middle;
      } else {
        safe = middle;
      }
    }
    return playFrom(safe).cash;
  }
  /** Ce que le groupe peut apporter à un joueur ruiné. */
  const getRescue = (overrides: Partial<HotelGroup>): number =>
    getBreakingPoint(null) - getBreakingPoint(createTestGroup(overrides));

  it('peut renflouer le joueur de ce qu’il en tirerait en vendant tout, impôts payés', () => {
    const overrides = {
      cash: 50_000,
      hotels: [
        createTestHotel({ bookValue: 400_000, loan: createTestLoan(200_000) }),
        createTestHotel({ id: 'hotel-2', destinationId: 'nice', bookValue: 700_000 }),
      ],
    };
    // Le joueur vend ses hôtels un par un, garde de quoi payer l'impôt, puis retire tout.
    let state = play(createOwner(overrides), 1);
    for (const { id } of overrides.hotels) {
      state = unwrap(sellHotel(state, id)).state;
    }
    const { hotelGroup, market, cash } = state;
    const tax = getTaxProvision(hotelGroup!, market.priceLevel);
    expect(tax).toBeGreaterThan(50_000);
    const paidOut = unwrap(withdrawFromGroup(state, hotelGroup!.cash - tax)).state.cash - cash;
    expect(getRescue(overrides) - paidOut).toBeCloseTo(0, 0);
  });

  it('ne compte ni un chantier invendable, ni les dettes du groupe sur le dos du joueur', () => {
    const siteWithLoan = createTestHotel({ project: site, loan: createTestLoan(150_000, 10_000) });
    // La trésorerie, moins le crédit du chantier et un mois d'intérêts à 4,5 %.
    expect(getRescue({ cash: 200_000, hotels: [siteWithLoan] })).toBeCloseTo(
      200_000 - 150_000 * (1 + 0.045 / 12),
      0,
    );
    // Un groupe noyé de dettes ne vaut rien, mais il n'entame pas l'épargne du joueur.
    const drowned = createTestHotel({ loan: createTestLoan(9_000_000) });
    expect(getRescue({ hotels: [drowned] })).toBeCloseTo(0, 0);
  });

  it('évite la faillite personnelle tant que le groupe peut renflouer le joueur', () => {
    const ruined = { cash: -30_000, baseSalary: 0 };
    expect(play(createOwner({}, ruined), 1).status).toBe('playing');
    expect(play({ ...createOwner({}, ruined), hotelGroup: null }, 1).status).toBe('bankrupt');
    const worthless = createTestHotel({ loan: createTestLoan(9_000_000) });
    const indebted = createOwner({ hotels: [worthless] }, ruined);
    expect(play(indebted, 1).status).toBe('bankrupt');
  });
});

describe('événements des hôtels', () => {
  const [hotel, sibling] = [
    createTestHotel(),
    createTestHotel({ id: 'hotel-2', name: 'Le Quai Rambert' }),
  ];
  const works = (closedShare: number, work: HotelWork = { kind: 'extension', rooms: 1 }): HotelProject => ({
    work,
    cost: 1,
    totalMonths: 99,
    monthsLeft: 99,
    closedShare,
  });
  /** Répond « oui » à un événement qui concerne ces hôtels. */
  const answer = (state: GameState, effects: EventEffect[], hotelIds = ['hotel-1']) =>
    unwrap(
      chooseEventOption(
        { ...state, pendingEventId: 'test-event', pendingEventHotelIds: hotelIds },
        'yes',
        dataWithEvent(effects, { scope: 'hotel' }),
      ),
    ).state;

  /** Hôtels concernés par chaque événement tiré pendant `months` mois. */
  function drawConcerned(state: GameState, scope: LifeEvent['scope'], months = 120): string[][] {
    const data = dataWithEvent([], { scope, cooldownMonths: 1 });
    const seen: string[][] = [];
    let current = state;
    for (let i = 0; i < months; i++) {
      current = play(current, 1, data);
      if (current.pendingEventId) {
        seen.push(current.pendingEventHotelIds);
        current = unwrap(chooseEventOption(current, 'no', data)).state;
        expect(current.pendingEventHotelIds).toEqual([]);
      }
    }
    return seen;
  }

  it('concernent un hôtel tiré au sort, ou tous à la fois', () => {
    const state = createOwner({ hotels: [hotel, sibling] });
    const single = drawConcerned(state, 'hotel');
    expect(single.length).toBeGreaterThan(5);
    expect(single.every((ids) => ids.length === 1)).toBe(true);
    expect(new Set(single.flat())).toEqual(new Set(['hotel-1', 'hotel-2']));
    const group = drawConcerned(state, 'group');
    expect(group.length).toBeGreaterThan(5);
    expect(group.every((ids) => ids.join() === 'hotel-1,hotel-2')).toBe(true);
  });

  it('n’arrivent jamais sans hôtel ouvert aux clients', () => {
    expect(drawConcerned(start(), 'hotel')).toEqual([]);
    expect(drawConcerned(createOwner({ hotels: [] }), 'group')).toEqual([]);
    const closed = createTestHotel({ project: works(1) });
    const site = createTestHotel({ id: 'hotel-2', project: works(1, { kind: 'construction' }) });
    const half = createTestHotel({ id: 'hotel-3', project: works(0.5) });
    expect(drawConcerned(createOwner({ hotels: [closed, site] }), 'hotel', 60)).toEqual([]);
    const only = drawConcerned(createOwner({ hotels: [closed, site, half] }), 'group', 60);
    expect(new Set(only.flat())).toEqual(new Set(['hotel-3']));
  });

  it('n’en font pas arriver au joueur dans un événement de sa vie', () => {
    const personal = drawConcerned(createOwner({ hotels: [hotel] }), undefined);
    expect(personal.length).toBeGreaterThan(5);
    expect(personal.every((ids) => ids.length === 0)).toBe(true);
  });

  it('changent les comptes du groupe, pas ceux du joueur', () => {
    const state = createOwner({ hotels: [hotel, sibling] });
    const after = answer(state, [{ hotel: { nights: -3, rating: 0.2 }, morale: 2 }]);
    expect(after.cash).toBe(state.cash);
    expect(after.morale).toBe(state.morale + 2);
    // 20 chambres à 104 € la nuit.
    expect(after.hotelGroup!.cash).toBeCloseTo(200_000 - 3 * 20 * 104, 8);
    expect(after.hotelGroup!.hotels[0].rating).toBeCloseTo(8, 10);
    expect(after.hotelGroup!.hotels[1]).toBe(state.hotelGroup!.hotels[1]);
  });

  it('écrivent le nom de l’hôtel dans le journal', () => {
    const state = createOwner({ hotels: [hotel, sibling] });
    const after = answer(state, [{ morale: 1, memory: 'Une fuite à {hotel}.' }], ['hotel-2']);
    expect(after.journal).toEqual([
      { month: 0, kind: 'choice', text: 'Une fuite au Quai Rambert.' },
    ]);
  });

  it('atteignent l’hôtel plus tard, aux prix de ce moment-là', () => {
    const state = createOwner({ hotels: [hotel] });
    const waiting = answer(state, [
      { delayMonths: 2, hotel: { nights: -1 }, memory: 'La fuite revient à {hotel}.' },
    ]);
    expect(waiting.hotelGroup!.cash).toBe(200_000);
    expect(waiting.scheduledEffects).toMatchObject([{ dueMonth: 2, hotelIds: ['hotel-1'] }]);
    const after = play(waiting, 2);
    const nights = 20 * 104 * after.market.priceLevel;
    expect(after.hotelGroup!.lastReport!.eventCash).toBeCloseTo(-nights, 6);
    expect(after.journal.at(-1)?.kind).toBe('consequence');
    expect(after.scheduledEffects).toEqual([]);
  });

  it('s’éteignent avec la vente de l’hôtel', () => {
    const state = createOwner({ hotels: [hotel, sibling] });
    const effects = [{ delayMonths: 1, morale: 20, hotel: { nights: -9 }, memory: 'Trop tard.' }];
    const sold = unwrap(sellHotel(answer(state, effects), 'hotel-1')).state;
    const after = play(sold, 1);
    expect(after.hotelGroup!.lastReport!.eventCash).toBe(0);
    expect(after.morale).toBeCloseTo(60, 10);
    expect(after.journal.every(({ kind }) => kind !== 'consequence')).toBe(true);
    // Un événement de tout le groupe continue avec les hôtels restants.
    const both = unwrap(sellHotel(answer(state, effects, ['hotel-1', 'hotel-2']), 'hotel-1')).state;
    expect(play(both, 1).hotelGroup!.lastReport!.eventCash).toBeLessThan(0);
  });

  it('proposent les seuls choix que le groupe peut payer', () => {
    const data = dataWithEvent([{ hotel: { nights: -30 } }], { scope: 'hotel' });
    const at = (cash: number): GameState => ({
      ...createOwner({ cash, hotels: [hotel] }),
      pendingEventId: 'test-event',
      pendingEventHotelIds: ['hotel-1'],
    });
    expect(getEventNightValue(at(0))).toBe(2_080);
    expect(getEventNightValue(start())).toBe(0);
    expect(getAvailableChoices(at(62_400), data)).toHaveLength(2);
    // Le groupe a son propre découvert autorisé : un demi-mois de recettes.
    expect(getAvailableChoices(at(50_000), data)).toHaveLength(2);
    expect(getAvailableChoices(at(20_000), data).map(({ id }) => id)).toEqual(['no']);
    expect(chooseEventOption(at(20_000), 'yes', data)).toEqual(refusal('insufficient-funds'));
  });
});

describe('avance rapide', () => {
  it('enchaîne les mois sans histoire, au plus le nombre demandé', () => {
    const state = start({ cash: 1_000, unlockedLevel: 7 });
    const after = unwrap(advanceToNextNews(state, 12, quietData)).state;
    expect(after).toEqual(play(state, after.month));
    // Un krach peut l'interrompre : c'est une nouvelle.
    expect(after.month === 12 || after.journal.length > state.journal.length).toBe(true);
    expect(unwrap(advanceToNextNews(state, 1, quietData)).state.month).toBe(1);
  });

  it('s’arrête dès qu’un événement attend une réponse', () => {
    const data = dataWithEvent([], { cooldownMonths: 1 });
    const after = unwrap(advanceToNextNews(start(), 200, data)).state;
    expect(after.pendingEventId).toBe('test-event');
    expect(after.month).toBeLessThan(200);
    expect(advanceToNextNews(after, 12, data)).toEqual(refusal('event-pending'));
  });

  it('s’arrête à un nouveau niveau, à un découvert ou à une faillite', () => {
    const levelUp = start({ savings: { [SAVINGS]: 4_500 } });
    expect(unwrap(advanceToNextNews(levelUp, 12, quietData)).state).toMatchObject({
      month: 1,
      unlockedLevel: 2,
    });
    const broke = start({ cash: 100, baseSalary: 0 });
    expect(unwrap(advanceToNextNews(broke, 12, quietData)).state.month).toBe(1);
    const ruined = unwrap(advanceToNextNews(start({ cash: -5_000, baseSalary: 0 }), 12, quietData));
    expect(ruined.state).toMatchObject({ month: 1, status: 'bankrupt' });
    expect(advanceToNextNews(ruined.state, 12, quietData)).toEqual(refusal('game-over'));
  });

  it('s’arrête à la fin d’un chantier et quand le groupe passe à découvert', () => {
    const project: HotelProject = {
      work: { kind: 'amenity', amenityId: 'spa' },
      cost: 1,
      totalMonths: 5,
      monthsLeft: 3,
      closedShare: 0,
    };
    const calm = { bestRank: 1, listings: [] };
    const building = createOwner({ ...calm, hotels: [createTestHotel({ project })] });
    expect(unwrap(advanceToNextNews(building, 12, quietData)).state.month).toBe(3);

    // Un hôtel fermé et sans argent : le découvert arrive dès le premier mois.
    const closed = createTestHotel({ project: { ...project, closedShare: 1, monthsLeft: 99 } });
    const poor = createOwner({ ...calm, cash: 100, hotels: [closed] });
    const after = unwrap(advanceToNextNews(poor, 12, quietData)).state;
    expect(after.month).toBe(1);
    expect(after.hotelGroup!.cash).toBeLessThan(0);
  });

  /** Joueur dont l'unique hôtel doit `share` de sa valeur à la banque. */
  const owing = (share: number, overrides: Partial<GameState> = {}) => {
    const hotel = createTestHotel();
    const value = getHotelValue(hotel, createNeutralContext(1, GAME_DATA.hotels));
    const hotels = [{ ...hotel, loan: createTestLoan(value * share) }];
    return createOwner({ bestRank: 1, cash: 5_000, hotels }, overrides);
  };

  it('s’arrête dès que la banque juge la dette trop lourde', () => {
    const alarmed = unwrap(advanceToNextNews(owing(0.8), 12, quietData)).state;
    expect(alarmed.month).toBe(1);
    expect(alarmed.hotelGroup).toMatchObject({ monthsOverLimit: 1, hotels: [{ id: 'hotel-1' }] });
    expect(unwrap(advanceToNextNews(owing(0.4), 12, quietData)).state.month).toBeGreaterThan(1);
  });

  it('reconnaît une banque inquiète, pour une dette comme pour un découvert', () => {
    const isAlarmed = (state: GameState) => isBankAlarmed(state, quietData);
    expect(isAlarmed(start())).toBe(false);
    expect(isAlarmed(owing(0.4))).toBe(false);
    expect(isAlarmed(owing(0.8))).toBe(true);
    expect(isAlarmed(createOwner({ cash: -500_000 }))).toBe(true);
  });

  it('ne saute jamais un mois où l’alerte de la banque s’affiche', () => {
    let alarms = 0;
    for (let seed = 1; seed <= 60; seed++) {
      // Une dette proche de la limite : l'alerte arrive plus ou moins tôt selon la conjoncture.
      const { randomStates } = createInitialState(seed, PLAYER, quietData);
      let current = owing(0.72, { randomStates });
      expect(isBankAlarmed(current, quietData)).toBe(false);
      const { month } = unwrap(advanceToNextNews(current, 12, quietData)).state;
      while (current.month < month) {
        current = unwrap(advanceMonth(current, quietData)).state;
        if (isBankAlarmed(current, quietData)) {
          expect(current.month).toBe(month);
          alarms++;
        }
      }
    }
    expect(alarms).toBeGreaterThan(5);
  });
});

describe('changer d’objectif de vie', () => {
  const reached = start({
    journal: [{ month: 40, kind: 'goal-reached', goalId: 'security' }],
  });

  it('attend que l’objectif actuel soit atteint', () => {
    expect(chooseLifeGoal(start(), 'freedom')).toEqual(refusal('goal-not-reached'));
    expect(chooseLifeGoal({ ...reached, player: null }, 'freedom')).toEqual(
      refusal('goal-not-reached'),
    );
    const next = unwrap(chooseLifeGoal(reached, 'hotel-empire')).state;
    expect(next.player).toEqual({ ...reached.player, goalId: 'hotel-empire' });
    expect(chooseLifeGoal(next, 'freedom')).toEqual(refusal('goal-not-reached'));
  });

  it('refuse un objectif inconnu ou déjà atteint', () => {
    expect(chooseLifeGoal(reached, 'moon')).toEqual(refusal('unknown-option'));
    expect(chooseLifeGoal(reached, 'security')).toEqual(refusal('unknown-option'));
    expect(chooseLifeGoal({ ...reached, status: 'bankrupt' }, 'freedom')).toEqual(
      refusal('game-over'),
    );
  });

  it('fête chaque objectif une fois', () => {
    const rich = { ...reached, cash: 5_000_000, savings: { [SAVINGS]: 20_000 }, unlockedLevel: 7 as const };
    const next = unwrap(chooseLifeGoal(rich, 'freedom')).state;
    const goals = (state: GameState) =>
      state.journal.flatMap((entry) => (entry.kind === 'goal-reached' ? [entry.goalId] : []));
    expect(goals(play(next, 3))).toEqual(['security', 'freedom']);
  });
});

/** Prend une ou deux décisions au hasard pour le groupe hôtelier, s'il y en a un ou s'il est possible. */
function manageHotelsRandomly(state: GameState, random: RandomGenerator): GameState {
  const { hotels: data } = GAME_DATA;
  const pick = <T>(items: T[]): T | undefined => items[Math.floor(random.next() * items.length)];
  let next = state;
  for (let i = 0; i < 2; i++) {
    const group = next.hotelGroup;
    if (!group) {
      const founded = foundHotelGroup(next, 'Au Hasard', next.cash * random.next());
      return founded.ok ? founded.state : next;
    }
    const context = getHotelContext(group, next.market.priceLevel, data);
    const hotel = pick(group.hotels);
    const listing = pick(group.listings);
    const hotelId = hotel?.id ?? '';
    const styleId = pick(data.styles)!.id;
    const durationMonths = pick(data.rules.loan.durations)!;
    const plan: HotelPlan = {
      name: 'Neuf',
      destinationId: pick(data.destinations)!.id,
      stars: pick(data.categories)!.stars,
      rooms: 10 + Math.floor(random.next() * 30),
      styleId,
      amenityIds: data.amenities.slice(0, Math.floor(random.next() * 7)).map(({ id }) => id),
    };
    const works: HotelWork[] = [
      { kind: 'renovation', styleId, isPhased: random.next() < 0.5 },
      { kind: 'upgrade', styleId },
      { kind: 'extension', rooms: 1 + Math.floor(random.next() * 9) },
      { kind: 'amenity', amenityId: pick(data.amenities)!.id },
    ];
    const actions: (() => ActionResult)[] = [
      () => contributeToGroup(next, next.cash * random.next() * 0.5),
      () => withdrawFromGroup(next, group.cash * random.next()),
      () => auditListing(next, listing?.id ?? ''),
      () => negotiateListing(next, listing?.id ?? '', pick([0.05, 0.1, 0.15])!),
      () => {
        const maxLoan = listing ? getPurchaseQuote(listing, durationMonths, context).maxLoan : 0;
        // Du crédit modéré à l'endettement maximal, qui coule souvent le groupe.
        const borrowed = maxLoan * (0.5 + random.next() / 2);
        return buyHotel(next, listing?.id ?? '', { borrowed, durationMonths });
      },
      () => {
        const { maxLoan } = getPlanQuote(plan, durationMonths, context);
        return buildHotel(next, plan, { borrowed: maxLoan * random.next(), durationMonths });
      },
      () => {
        const prices = { low: 0.5 + random.next(), mid: 0.5 + random.next(), high: 1 + random.next() };
        return setHotelPolicies(next, [hotelId], {
          prices,
          isClosedOffSeason: random.next() < 0.5,
          serviceId: pick(data.services)!.id,
          upkeepId: pick(data.upkeeps)!.id,
          channelId: pick(data.channels)!.id,
        });
      },
      () => startHotelWork(next, hotelId, pick(works)!),
      () => refinanceHotel(next, hotelId, { borrowed: 1e5 * random.next(), durationMonths }),
      () => (random.next() < 0.2 ? sellHotel(next, hotelId) : refusal('unknown-hotel')),
      () => hireTalent(next, pick(data.talents)!.id),
      () => dismissTalent(next, pick(data.talents)!.id),
    ];
    const result = pick(actions)!();
    next = result.ok ? result.state : next;
  }
  return next;
}

const getPeaBalance = ({ pea, market }: GameState): number =>
  pea ? getPeaValue(pea, market.prices) : 0;

function tryCareerMove(state: GameState, random: RandomGenerator): ActionResult {
  const options = getCareerOptions(state);
  const { move } = options[Math.floor(random.next() * options.length)];
  return makeCareerMove(state, move.id);
}

/**
 * Argent que le joueur a mis de côté lui-même, en euros du premier mois : ce que ses placements
 * ont rapporté ou coûté ne doit jamais le changer.
 */
const getOwnMoney = ({ cash, market, ledger }: GameState): number =>
  cash / market.priceLevel - Object.values(ledger.flows).reduce((sum, flow) => sum + flow, 0);

/** Joue une partie en prenant des décisions au hasard, avec les vraies données du jeu. */
function playRandomly(seed: number, months: number, onMonth: (before: GameState, after: GameState) => void) {
  const random = createRandom(seed + 999);
  // Les profils et les objectifs du jeu, à tour de rôle.
  const { profiles, goals } = GAME_DATA;
  let state = createInitialState(seed, {
    ...PLAYER,
    profileId: profiles[seed % profiles.length].id,
    goalId: goals[Math.floor(seed / 3) % goals.length].id,
  });
  if (seed % 2 === 1) {
    // Une partie sur deux démarre riche, pour jouer aussi avec les actifs du niveau 4.
    state = { ...state, cash: 150_000, unlockedLevel: 4 };
  }
  if (seed % 4 === 3) {
    state = { ...state, cash: 3_000_000, unlockedLevel: 7 };
  }
  for (let i = 0; i < months && state.status === 'playing'; i++) {
    if (state.pendingEventId) {
      const choices = getAvailableChoices(state);
      const choice = choices[Math.floor(random.next() * choices.length)];
      state = unwrap(chooseEventOption(state, choice.id)).state;
    }
    const amount = state.cash * random.next();
    const actions = [
      () => depositToSavings(state, SAVINGS, amount),
      () => withdrawFromSavings(state, SAVINGS, (state.savings[SAVINGS] ?? 0) * random.next()),
      () => buySecurity(state, ETF, amount),
      () => buySecurity(state, 'single-stock', amount),
      () => sellSecurity(state, ETF, (state.holdings[ETF]?.units ?? 0) * random.next()),
      () => buyProperty(state, FLAT, { downPayment: 15_000, durationMonths: 240 }),
      () => sellProperty(state, state.properties[0]?.id ?? ''),
      () => buySecurity(state, CRYPTO, amount),
      () => sellSecurity(state, CRYPTO, state.holdings[CRYPTO]?.units ?? 0),
      () => startBusiness(state, COMPANY, random.next() < 0.5 ? 'side' : 'full-time'),
      () => sellBusiness(state, state.businesses[0]?.id ?? ''),
      () => openPea(state),
      () => buyInPea(state, ETF, amount),
      () => buyInPea(state, 'single-stock', amount),
      () => sellInPea(state, ETF, (state.pea?.holdings[ETF]?.units ?? 0) * random.next()),
      () => withdrawFromPea(state, getPeaBalance(state) * random.next()),
      () => (random.next() < 0.1 ? closePea(state) : openPea(state)),
      () => tryCareerMove(state, random),
    ];
    // Acheter ou vendre déplace l'argent du joueur, sans en créer ni en faire disparaître.
    const ownMoney = getOwnMoney(state);
    const result = actions[Math.floor(random.next() * actions.length)]();
    const isInvestment = result.ok && result.state.careerHistory === state.careerHistory;
    state = manageHotelsRandomly(result.ok ? result.state : state, random);
    if (isInvestment) {
      expect(getOwnMoney(state)).toBeCloseTo(ownMoney, 4);
    }

    const before = state;
    state = unwrap(advanceMonth(state)).state;
    onMonth(before, state);
  }
  return state;
}

describe('parties complètes jouées au hasard', () => {
  // Un quart des parties dirige aussi des hôtels : ce test dure plus longtemps que les autres.
  it('garde des comptes justes et des nombres valides sur 200 parties de 20 ans', () => {
    let businessMonths = 0;
    let founderMonths = 0;
    let peaMonths = 0;
    let failures = 0;
    let hotelMonths = 0;
    const groupEvents = new Set<string>();
    for (let seed = 0; seed < 200; seed++) {
      playRandomly(seed, 240, (before, after) => {
        const report = after.lastReport!;
        businessMonths += after.businesses.length;
        founderMonths += after.workStatus === 'founder' ? 1 : 0;
        peaMonths += after.pea ? 1 : 0;
        failures += report.failedBusinesses.length;
        const lines =
          report.salary +
          report.rent +
          report.businessProfit +
          report.eventCash -
          report.livingExpenses -
          report.propertyCharges -
          report.loanPayments -
          report.tax -
          report.overdraftFees;
        expect(report.netCashFlow).toBeCloseTo(lines, 6);
        expect(after.cash - before.cash).toBeCloseTo(report.netCashFlow, 6);
        // Le bilan de retraite ne perd pas un euro : le reste vient bien des placements.
        const { priceLevel } = before.market;
        const saved =
          report.salary -
          calculateMonthlyTax(report.salary, 0, priceLevel) -
          report.livingExpenses;
        expect(getOwnMoney(after) - getOwnMoney(before)).toBeCloseTo(
          saved / priceLevel + report.eventCash / after.market.priceLevel,
          4,
        );
        // La trésorerie du groupe suit son bilan, sauf quand la banque vend un hôtel d'office.
        const news = after.journal.slice(before.journal.length);
        news.forEach(({ kind }) => groupEvents.add(kind));
        const group = after.hotelGroup;
        if (before.hotelGroup && group && news.every(({ kind }) => kind !== 'hotel-sold')) {
          hotelMonths += group.hotels.length;
          expect(group.cash - before.hotelGroup.cash).toBeCloseTo(group.lastReport!.netCashFlow, 4);
        }
        // Seul le dernier point de l'historique est nouveau : inutile de tout revérifier.
        const { history, ...current } = after;
        expectCleanNumbers(current);
        expectCleanNumbers(history.at(-1));
        expect(history).toHaveLength(after.month);
        expect(history.at(-1)!.netWorth).toBe(getNetWorth(before));
      });
    }
    // Vérifie que ces parties passent bien par les situations du niveau 4.
    expect(businessMonths).toBeGreaterThan(500);
    expect(founderMonths).toBeGreaterThan(200);
    expect(peaMonths).toBeGreaterThan(500);
    expect(failures).toBeGreaterThan(0);
    // … et par toutes celles des hôtels, y compris les plus rares.
    expect(hotelMonths).toBeGreaterThan(2_000);
    for (const kind of ['hotel-opened', 'hotel-upgraded', 'hotel-sold', 'group-rank', 'group-failed']) {
      expect(groupEvents, kind).toContain(kind);
    }
  }, 60_000);

  it('est entièrement reproductible avec la même graine', () => {
    const noop = () => {};
    expect(playRandomly(77, 240, noop)).toEqual(playRandomly(77, 240, noop));
  });
});
