import { describe, expect, it } from 'vitest';
import {
  advanceMonth,
  buyProperty,
  buySecurity,
  chooseEventOption,
  createInitialState,
  depositToSavings,
  GAME_DATA,
  getAvailableChoices,
  getMonthlyExpenses,
  getMonthlySalary,
  getNetWorth,
  getHistory,
  getSaleResult,
  getRemainingDebt,
  sellBusiness,
  sellProperty,
  sellSecurity,
  startBusiness,
  withdrawFromSavings,
} from '../src/core/engine';
import {
  annualToMonthlyRate,
  calculateMonthlyPayment,
  calculateMonthlyTax,
} from '../src/core/finance';
import { createRandom } from '../src/core/market';
import type {
  ActionFailure,
  BusinessAsset,
  EventEffect,
  EventOutcome,
  GameData,
  GameState,
  LifeEvent,
  RealEstateAsset,
} from '../src/types';
import { PLAYER, quietData } from './fixtures';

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

function unwrap<T extends { ok: true }>(result: T | ActionFailure): T {
  if (!result.ok) {
    throw new Error(`Unexpected failure: ${result.error}`);
  }
  return result as T;
}

const refusal = (error: ActionFailure['error']): ActionFailure => ({ ok: false, error });

const play = (state: GameState, months: number, data = quietData): GameState => {
  let current = state;
  for (let i = 0; i < months; i++) {
    current = unwrap(advanceMonth(current, data)).state;
  }
  return current;
};

/** Données de jeu avec un seul événement dont chaque choix a une issue certaine. */
const dataWithEvent = (effects: EventEffect[], event: Partial<LifeEvent> = {}): GameData => ({
  ...GAME_DATA,
  events: [
    {
      id: 'test-event',
      title: 'Test',
      description: 'Test',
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
    expect(advanceMonth({ ...restored, pendingEventId: null })).toEqual(
      advanceMonth({ ...state, pendingEventId: null }),
    );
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
  const company = GAME_DATA.assets.find(({ id }) => id === COMPANY) as BusinessAsset;

  /** Données du jeu où l'entreprise ferme à coup sûr (1) ou jamais (0), sans autre hasard. */
  const dataWithFailureRate = (monthlyFailureRate: number): GameData => {
    const stage = { annualGrowth: 0, annualVolatility: 0, monthlyFailureRate };
    const asset: BusinessAsset = {
      ...company,
      profitVolatility: 0,
      marketSensitivity: 0,
      earlyStage: { ...stage, durationMonths: 36 },
      matureStage: stage,
    };
    return {
      ...quietData,
      assets: GAME_DATA.assets.map((current) => (current.id === COMPANY ? asset : current)),
    };
  };
  const safeData = dataWithFailureRate(0);
  const doomedData = dataWithFailureRate(1);

  const founder = (overrides: Partial<GameState> = {}) =>
    start({ cash: 60_000, unlockedLevel: 4, ...overrides });
  const launched = (overrides: Partial<GameState> = {}) =>
    unwrap(startBusiness(founder(overrides), COMPANY)).state;
  /** Remplace l'entreprise par une version déjà bien établie. */
  const established = (normalMonthlyProfit: number) => {
    const state = launched();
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
        normalMonthlyProfit: 900,
      },
    ]);
    const later = founder();
    later.market = { ...later.market, priceLevel: 1.25 };
    expect(unwrap(startBusiness(later, COMPANY)).state.cash).toBe(10_000);
  });

  it('refuse un projet verrouillé, trop cher ou en double', () => {
    expect(startBusiness(founder({ unlockedLevel: 3 }), COMPANY)).toEqual(refusal('locked-asset'));
    expect(startBusiness(founder({ cash: 39_999 }), COMPANY)).toEqual(
      refusal('insufficient-funds'),
    );
    expect(startBusiness(founder(), 'inconnu')).toEqual(refusal('unknown-asset'));
    expect(startBusiness({ ...launched(), cash: 90_000 }, COMPANY)).toEqual(
      refusal('business-limit-reached'),
    );
    expect(startBusiness(founder({ status: 'bankrupt' }), COMPANY)).toEqual(refusal('game-over'));
  });

  it('fait payer ses pertes de démarrage au joueur, sans impôt', () => {
    const after = play(launched(), 1, safeData);
    const report = after.lastReport!;
    expect(report.businessProfit).toBe(-900);
    expect(report.tax).toBeCloseTo(calculateMonthlyTax(1_800, 0), 8);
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
    expect(unwrap(startBusiness({ ...after, cash: 50_000 }, COMPANY)).state.businesses[0].id).toBe(
      'business-2',
    );
  });

  it('compte dans le patrimoine à sa valeur de revente', () => {
    const state = launched();
    // 900 € × 12 mois × 4 ans × 30 % au lancement
    expect(getNetWorth(state)).toBeCloseTo(20_000 + 12_960, 8);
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
    expect(sold.cash).toBeCloseTo(20_000 + 12_960 * 0.95, 6);
    expect(sellBusiness(sold, 'business-1')).toEqual(refusal('insufficient-holdings'));
  });

  it('ne change pas l’évolution du marché', () => {
    const passive = play(founder(), 60, safeData);
    const active = play(launched(), 60, safeData);
    expect(active.market).toEqual(passive.market);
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
    expect(getSaleResult(before, unwrap(startBusiness(before, COMPANY)).state)).toBeNull();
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
    expect(getMonthlyExpenses(state)).toBe(1_100);
    expect(getMonthlyExpenses(current)).toBeCloseTo(current.baseExpenses, 8);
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

/** Joue une partie en prenant des décisions au hasard, avec les vraies données du jeu. */
function playRandomly(seed: number, months: number, onMonth: (before: GameState, after: GameState) => void) {
  const random = createRandom(seed + 999);
  // Les trois profils et les trois objectifs du jeu, à tour de rôle.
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
      () => startBusiness(state, COMPANY),
      () => sellBusiness(state, state.businesses[0]?.id ?? ''),
    ];
    const result = actions[Math.floor(random.next() * actions.length)]();
    state = result.ok ? result.state : state;

    const before = state;
    state = unwrap(advanceMonth(state)).state;
    onMonth(before, state);
  }
  return state;
}

/** Vérifie qu'aucun nombre de l'état n'est NaN, infini ou -0. */
function expectCleanNumbers(value: unknown, path = 'state'): void {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Object.is(value, -0)) {
      throw new Error(`${path} = ${Object.is(value, -0) ? '-0' : value}`);
    }
  } else if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      expectCleanNumbers(child, `${path}.${key}`);
    }
  }
}

describe('parties complètes jouées au hasard', () => {
  it('garde des comptes justes et des nombres valides sur 200 parties de 20 ans', () => {
    let businessMonths = 0;
    let failures = 0;
    for (let seed = 0; seed < 200; seed++) {
      playRandomly(seed, 240, (before, after) => {
        const report = after.lastReport!;
        businessMonths += after.businesses.length;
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
    expect(failures).toBeGreaterThan(0);
  });

  it('est entièrement reproductible avec la même graine', () => {
    const noop = () => {};
    expect(playRandomly(77, 240, noop)).toEqual(playRandomly(77, 240, noop));
  });
});
