import { describe, expect, it } from 'vitest';
import { advanceMonth, createInitialState } from '../src/core/engine';
import { calculateMonthlyPayment } from '../src/core/finance';
import { GAME_DATA } from '../src/core/gameData';
import {
  buyHome,
  changeCar,
  chooseLifestyle,
  getCarDealCost,
  getCarSettlement,
  getHomeOffer,
  getMovingCost,
  getPrivateMoves,
  getRent,
  giveUpCar,
  makePrivateMove,
  rentHome,
  sellHome,
} from '../src/core/lifeActions';
import { getPrivateMorale } from '../src/core/privateLife';
import { getMonthlyBalance, getMonthlyExpenses, getNetWorth } from '../src/core/wealth';
import { getMoraleBaseline } from '../src/core/work';
import type { GameData, GameState, PrivateLife } from '../src/types';
import { expectCleanNumbers, PLAYER, quietData, refusal, unwrap } from './fixtures';

const { homes, cars, carRules, renting, moves } = GAME_DATA.privateLife;
const homeAsset = GAME_DATA.assets.find((asset) => asset.kind === 'home')!;
const homeOf = (homeId: string) => homes.find(({ id }) => id === homeId)!;
const carOf = (carId: string) => cars.find(({ id }) => id === carId)!;

/** Salarié à 3 000 €, en studio, avec de quoi se décider. */
const live = (changes: Partial<PrivateLife> = {}, overrides: Partial<GameState> = {}): GameState => {
  const state = createInitialState(123, PLAYER, quietData);
  return {
    ...state,
    month: 60,
    cash: 60_000,
    baseSalary: 3_000,
    unlockedLevel: 3,
    ...overrides,
    privateLife: {
      ...state.privateLife,
      home: { homeId: 'studio', sinceMonth: 0, purchase: null },
      ...changes,
    },
  };
};
const COUPLE = { love: 'cohabiting', partner: 'Sacha', loveSince: 30 } as const;
const LOAN = { downPayment: 30_000, durationMonths: 240, isShared: false };

describe('changer de logement', () => {
  it('déménage au prix annoncé, que le portefeuille témoin paie aussi', () => {
    const state = live();
    const cost = getMovingCost(state, 'apartment');
    expect(cost).toBeCloseTo(renting.movingCost + homeOf('apartment').monthlyRent, 10);
    const next = unwrap(rentHome(state, 'apartment')).state;
    expect(next.privateLife.home).toEqual({ homeId: 'apartment', sinceMonth: 60, purchase: null });
    expect(next.cash).toBeCloseTo(state.cash - cost, 10);
    expect(next.ledger.passive.savings).toBeCloseTo(state.ledger.passive.savings - cost, 10);
    expect(next.journal.at(-1)).toEqual({ month: 60, kind: 'moved', homeId: 'apartment' });
    expect(getMonthlyExpenses(next) - getMonthlyExpenses(state)).toBeCloseTo(
      homeOf('apartment').monthlyRent - homeOf('studio').monthlyRent,
      10,
    );
  });

  it('demande des revenus de trois loyers, partagés à deux, ou deux ans d’avance', () => {
    const modest = live({}, { baseSalary: 2_000, cash: 3_000 });
    expect(rentHome(modest, 'apartment')).toEqual(refusal('income-too-low'));
    // À deux, le joueur ne paie que la moitié du loyer.
    const together = live(COUPLE, { baseSalary: 2_000, cash: 3_000 });
    expect(getRent(together, 'apartment')).toBe(homeOf('apartment').monthlyRent / 2);
    expect(rentHome(together, 'apartment').ok).toBe(true);
    const saver = { ...modest, savings: { 'regulated-savings': 20_000 } };
    expect(rentHome(saver, 'apartment').ok).toBe(true);
    // Les parents, eux, ne demandent rien.
    expect(rentHome(live({}, { baseSalary: 0, cash: 3_000, startAge: 22 }), 'parents').ok).toBe(true);
  });

  it('refuse un déménagement impossible, sans rien changer', () => {
    expect(rentHome(live(), 'studio')).toEqual(refusal('already-owned'));
    expect(rentHome(live(), 'castle')).toEqual(refusal('unknown-option'));
    expect(rentHome(live(), 'cottage')).toEqual(refusal('car-required'));
    expect(rentHome(live({}, { cash: 200 }), 'apartment')).toEqual(refusal('insufficient-funds'));
    expect(rentHome(live({ abroadUntil: 70 }), 'apartment')).toEqual(refusal('abroad'));
    expect(rentHome(live({}, { pendingEventId: 'fridge' }), 'apartment')).toEqual(
      refusal('event-pending'),
    );
    const crowd = { ...COUPLE, children: [{ firstName: 'Lou', birthMonth: 40 }] };
    expect(rentHome(live({ ...crowd, home: { ...live().privateLife.home, homeId: 'apartment' } }), 'studio')).toEqual(
      refusal('home-too-small'),
    );
  });
});

describe('acheter sa résidence principale', () => {
  it('remplace le loyer par une mensualité, des charges et des frais', () => {
    const state = live();
    const { price, notaryFees, movingCost, minDownPayment } = getHomeOffer(state, 'studio', false);
    expect(price).toBe(homeOf('studio').purchase!.price);
    expect(notaryFees).toBeCloseTo(price * homeAsset.notaryFeeRate, 6);
    // Acheter le logement où l'on vit ne demande aucun carton.
    expect(movingCost).toBe(0);
    expect(minDownPayment).toBeCloseTo(price * 0.1, 6);

    const next = unwrap(buyHome(state, 'studio', LOAN)).state;
    expect(next.cash).toBeCloseTo(state.cash - 30_000 - notaryFees, 6);
    expect(getNetWorth(next)).toBeCloseTo(getNetWorth(state) - notaryFees, 6);
    expect(next.ledger.flows['main-home']).toBeCloseTo(-30_000 - notaryFees, 6);
    expect(next.ledger.fees).toBeCloseTo(notaryFees, 6);
    expect(next.privateLife.home.purchase).toMatchObject({ share: 1, costBasis: price + notaryFees });
    expect(getMonthlyExpenses(next) - getMonthlyExpenses(state)).toBeCloseTo(
      homeOf('studio').purchase!.monthlyCharges - homeOf('studio').monthlyRent,
      6,
    );
  });

  it('rembourse son crédit chaque mois, et enrichit le joueur d’autant', () => {
    const bought = unwrap(buyHome(live(), 'studio', LOAN)).state;
    const { loan } = bought.privateLife.home.purchase!;
    const payment = calculateMonthlyPayment(loan!.terms);
    const next = unwrap(advanceMonth(bought, quietData)).state;
    expect(next.privateLife.home.purchase?.loan?.monthsPaid).toBe(1);
    expect(next.lastReport?.loanPayments).toBeCloseTo(payment, 6);
    expect(next.ledger.loanInterest).toBeCloseTo((80_000 * 0.035) / 12, 6);
    expectCleanNumbers(next);
  });

  it('compte les deux revenus à deux, mais ne fait payer au joueur que sa moitié', () => {
    // Seul, 1 700 € de salaire ne suffisent pas pour un appartement ; à deux, si.
    const single = live({}, { baseSalary: 1_700 });
    expect(buyHome(single, 'apartment', LOAN)).toEqual(refusal('debt-ratio-exceeded'));
    const together = live(COUPLE, { baseSalary: 1_700 });
    const { price, notaryFees, movingCost } = getHomeOffer(together, 'apartment', true);
    expect(price).toBe(homeOf('apartment').purchase!.price / 2);
    const next = unwrap(buyHome(together, 'apartment', { ...LOAN, isShared: true })).state;
    expect(next.cash).toBeCloseTo(together.cash - 30_000 - notaryFees - movingCost, 6);
    expect(next.privateLife.home.purchase).toMatchObject({
      share: 0.5,
      loan: { terms: { principal: price - 30_000 } },
    });
    expect(buyHome(live(), 'studio', { ...LOAN, isShared: true })).toEqual(
      refusal('partner-required'),
    );
  });

  it('refuse un achat hors de portée ou hors de propos', () => {
    expect(buyHome(live({}, { unlockedLevel: 2 }), 'studio', LOAN)).toEqual(refusal('locked-asset'));
    expect(buyHome(live(), 'parents', LOAN)).toEqual(refusal('home-unavailable'));
    expect(buyHome(live(), 'studio', { ...LOAN, downPayment: 1_000 })).toEqual(
      refusal('down-payment-too-low'),
    );
    expect(buyHome(live(), 'studio', { ...LOAN, downPayment: 1e9 })).toEqual(
      refusal('invalid-amount'),
    );
    expect(buyHome(live({}, { cash: 31_000 }), 'studio', LOAN)).toEqual(
      refusal('insufficient-funds'),
    );
    const owner = unwrap(buyHome(live(), 'studio', LOAN)).state;
    expect(buyHome(owner, 'apartment', LOAN)).toEqual(refusal('sell-home-first'));
    expect(rentHome(owner, 'apartment')).toEqual(refusal('sell-home-first'));
  });

  it('se revend sans impôt, crédit soldé, et laisse le joueur locataire', () => {
    expect(sellHome(live())).toEqual(refusal('not-owned'));
    const bought = unwrap(buyHome(live(), 'studio', LOAN)).state;
    // Les prix doublent : une résidence principale n'est jamais imposée sur son gain.
    const { prices } = bought.market;
    const state = {
      ...bought,
      market: {
        ...bought.market,
        prices: { ...prices, 'rental-apartment': prices['rental-apartment'] * 2 },
      },
    };
    const next = unwrap(sellHome(state)).state;
    const value = 2 * homeOf('studio').purchase!.price;
    expect(next.cash).toBeCloseTo(state.cash + value * (1 - homeAsset.resaleFeeRate) - 80_000, 4);
    expect(next.privateLife.home).toMatchObject({ homeId: 'studio', purchase: null });
    expect(next.journal.at(-1)).toMatchObject({ kind: 'sale', assetId: 'main-home' });
    expect(getMonthlyExpenses(next)).toBeCloseTo(getMonthlyExpenses(live()), 6);
  });
});

describe('changer de voiture', () => {
  it('achète, puis reprend l’ancienne à sa valeur du jour', () => {
    const state = live();
    const next = unwrap(changeCar(state, 'city', 'buy')).state;
    expect(next.cash).toBe(state.cash - carOf('city').price);
    expect(getMonthlyExpenses(next) - getMonthlyExpenses(state)).toBeCloseTo(
      carOf('city').monthlyCost,
      10,
    );
    const later = { ...next, month: 72 };
    const tradeIn = carOf('city').price * (1 - carRules.firstYearLoss);
    expect(getCarSettlement(later)).toBeCloseTo(tradeIn, 6);
    expect(getCarDealCost(later, 'sedan', 'buy')).toBeCloseTo(carOf('sedan').price - tradeIn, 6);
    const sold = unwrap(giveUpCar(later)).state;
    expect(sold.cash).toBeCloseTo(later.cash + tradeIn, 6);
    expect(sold.privateLife.car).toBeNull();
  });

  it('loue quatre ans à prix fixe, et fait payer une rupture anticipée', () => {
    const state = live();
    const leased = unwrap(changeCar(state, 'sedan', 'lease')).state;
    expect(leased.cash).toBe(state.cash);
    const { leasePayment, monthlyCost } = carOf('sedan');
    expect(leased.privateLife.car?.lease).toEqual({
      monthlyPayment: leasePayment,
      lastMonth: 60 + carRules.leaseMonths,
    });
    expect(getMonthlyExpenses(leased) - getMonthlyExpenses(state)).toBeCloseTo(
      leasePayment + monthlyCost,
      10,
    );
    // La carte de fin de contrat attend déjà son heure.
    expect(leased.scheduledEvents.at(-1)).toMatchObject({
      dueMonth: 60 + carRules.leaseMonths,
      eventId: carRules.returnEventId,
    });
    const halfway = { ...leased, month: 84 };
    expect(getCarSettlement(halfway)).toBeCloseTo(-leasePayment * 24 * 0.5, 6);
    const freed = unwrap(giveUpCar(halfway)).state;
    expect(freed.cash).toBeCloseTo(leased.cash - leasePayment * 12, 6);
  });

  it('refuse une voiture trop chère, ou d’abandonner celle dont on a besoin', () => {
    expect(changeCar(live({}, { cash: 5_000 }), 'city', 'buy')).toEqual(
      refusal('insufficient-funds'),
    );
    expect(changeCar(live({}, { baseSalary: 1_500 }), 'premium', 'lease')).toEqual(
      refusal('income-too-low'),
    );
    expect(changeCar(live(), 'tractor', 'buy')).toEqual(refusal('unknown-option'));
    expect(giveUpCar(live())).toEqual(refusal('not-owned'));
    const countryside = live({
      home: { homeId: 'cottage', sinceMonth: 0, purchase: null },
      car: { carId: 'city', sinceMonth: 0, price: 9_500, lease: null },
    });
    expect(giveUpCar(countryside)).toEqual(refusal('car-required'));
  });
});

describe('train de vie et démarches', () => {
  it('échange de l’argent contre du moral, dans les deux sens', () => {
    const state = live();
    const [frugal, lavish] = ['frugal', 'lavish'].map(
      (lifestyleId) => unwrap(chooseLifestyle(state, lifestyleId)).state,
    );
    expect(getMonthlyExpenses(frugal)).toBeLessThan(getMonthlyExpenses(state));
    expect(getMonthlyExpenses(lavish)).toBeGreaterThan(getMonthlyExpenses(state));
    expect(getPrivateMorale(frugal)).toBeLessThan(getPrivateMorale(state));
    expect(getMoraleBaseline(lavish)).toBeGreaterThan(getMoraleBaseline(state));
    expect(chooseLifestyle(state, 'royal')).toEqual(refusal('unknown-option'));
  });

  it('n’ouvre que des démarches qui ont un sens', () => {
    const idsFor = (changes: Partial<PrivateLife>, overrides: Partial<GameState> = {}) =>
      getPrivateMoves(live(changes, overrides)).map(({ move }) => move.id);
    expect(idsFor({})).toEqual(['meet', 'adopt-dog', 'holiday']);
    expect(idsFor({}, { startAge: 30 })).toContain('solo-child');
    expect(idsFor({ love: 'dating', partner: 'Sacha', loveSince: 58 })).not.toContain('move-in');
    expect(idsFor({ love: 'dating', partner: 'Sacha', loveSince: 30 })).toContain('move-in');
    expect(idsFor(COUPLE)).toEqual(expect.arrayContaining(['propose', 'child', 'separate']));
    expect(idsFor({ ...COUPLE, love: 'married' })).toEqual(
      expect.arrayContaining(['child', 'divorce']),
    );
    expect(idsFor({ abroadUntil: 80 })).toEqual([]);
    expect(idsFor({ dogSince: 10 })).not.toContain('adopt-dog');
  });

  it('tente sa chance une fois, puis attend', () => {
    const state = live();
    const [{ move, monthsLeft, chance }] = getPrivateMoves(state);
    expect({ id: move.id, monthsLeft }).toEqual({ id: 'meet', monthsLeft: 0 });
    expect(chance).toBeGreaterThan(0.1);
    // Un bon moral aide.
    const [happy] = getPrivateMoves({ ...state, morale: 90 });
    expect(happy.chance).toBeGreaterThan(chance);

    const results = Array.from({ length: 60 }, (_, seed) => {
      const { state: next, outcome } = unwrap(
        makePrivateMove({ ...state, randomStates: { ...state.randomStates, life: seed } }, 'meet'),
      );
      expect(outcome.text).not.toMatch(/[{}]/);
      expect(next.privateLife.moveHistory).toEqual({ meet: 60 });
      if (next.privateLife.love === 'single') {
        expect(makePrivateMove({ ...next, pendingEventId: null }, 'meet')).toEqual(
          refusal('too-soon'),
        );
      }
      return next.privateLife.love;
    });
    const met = results.filter((love) => love === 'dating').length;
    expect(met).toBeGreaterThan(15);
    expect(met).toBeLessThan(50);
  });

  it('ferme les démarches qui demandent une chambre de plus, et dit pourquoi', () => {
    const cramped = live(COUPLE);
    const option = getPrivateMoves(cramped).find(({ move }) => move.id === 'child');
    expect(option?.isMissingRoom).toBe(true);
    expect(makePrivateMove(cramped, 'child')).toEqual(refusal('home-too-small'));
    const roomy = unwrap(rentHome(cramped, 'apartment')).state;
    expect(makePrivateMove(roomy, 'child').ok).toBe(true);
  });

  it('fait payer une démarche, que le portefeuille témoin partage', () => {
    const state = live();
    const { cost } = moves.find(({ id }) => id === 'holiday')!;
    expect(cost).toBeGreaterThan(0);
    const next = unwrap(makePrivateMove(state, 'holiday')).state;
    expect(next.cash).toBeCloseTo(state.cash - cost!, 6);
    expect(next.ledger.passive.savings).toBeCloseTo(state.ledger.passive.savings - cost!, 6);
    expect(next.morale).toBeGreaterThan(state.morale);
    expect(makePrivateMove(live({}, { cash: 10 }), 'holiday')).toEqual(
      refusal('insufficient-funds'),
    );
    expect(makePrivateMove(state, 'fly-to-the-moon')).toEqual(refusal('unknown-option'));
  });
});

describe('ce qu’il restera chaque mois', () => {
  const NOUR = { firstName: 'Nour', birthMonth: 40 };
  const nextMonth = (state: GameState, data: GameData = quietData) =>
    unwrap(advanceMonth(state, data)).state.lastReport!.netCashFlow;

  it('annonce exactement un mois sans surprise : crédit, voiture louée, enfant et impôt', () => {
    const family = live({ ...COUPLE, children: [NOUR] });
    expect(getMonthlyBalance(family)).toBeCloseTo(nextMonth(family), 6);
    const leased = unwrap(changeCar(family, 'sedan', 'lease')).state;
    const owner = unwrap(buyHome(leased, 'apartment', { ...LOAN, isShared: true })).state;
    expect(getMonthlyBalance(owner)).toBeCloseTo(nextMonth(owner), 6);
    expect(getMonthlyBalance(owner)).toBeLessThan(getMonthlyBalance(family));
  });

  it('compte les loyers perçus en moyenne, et le bénéfice attendu de l’entreprise', () => {
    // Sans mois vide ni surprise, la moyenne est exacte.
    const steady: GameData = {
      ...quietData,
      assets: quietData.assets.map((asset) =>
        asset.kind === 'realEstate' ? { ...asset, vacancyRate: 0 } : asset,
      ),
    };
    const estate = steady.assets.find((asset) => asset.kind === 'realEstate')!;
    const terms = { principal: 90_000, annualRate: 0.035, durationMonths: 240 };
    const landlord = live({}, {
      properties: [
        { id: 'p1', assetId: estate.id, costBasis: 130_000, loan: { terms, monthsPaid: 3 } },
      ],
    });
    expect(getMonthlyBalance(landlord, steady)).toBeCloseTo(nextMonth(landlord, steady), 6);
    // Un logement vide quelques semaines par an rapporte un peu moins.
    expect(getMonthlyBalance(landlord, quietData)).toBeLessThan(getMonthlyBalance(landlord, steady));

    const founder = live({}, {
      businesses: [
        {
          id: 'b1',
          assetId: 'own-company',
          costBasis: 10_000,
          monthsActive: 60,
          normalMonthlyProfit: 1_000,
          commitment: 'side',
        },
      ],
    });
    expect(getMonthlyBalance(founder) - getMonthlyBalance(live())).toBeGreaterThan(500);
  });

  it('compte un enfant dès qu’il est attendu', () => {
    const couple = live(COUPLE);
    const expecting = live({ ...COUPLE, expectedBirth: 64 });
    const [{ monthlyCost }] = GAME_DATA.privateLife.family.costs;
    expect(getMonthlyBalance(couple) - getMonthlyBalance(expecting)).toBeCloseTo(monthlyCost, 6);
    // À sa naissance, rien ne change plus.
    const born = live({ ...COUPLE, children: [{ firstName: 'Lou', birthMonth: 60 }] });
    expect(getMonthlyBalance(born)).toBeCloseTo(getMonthlyBalance(expecting), 6);
  });

  it('prévient du prix de chaque démarche avant de se lancer', () => {
    const next = (state: GameState, id: string) =>
      getPrivateMoves(state).find(({ move }) => move.id === id)!.nextBalance;
    const home = { homeId: 'apartment', sinceMonth: 0, purchase: null };
    const together = live({ ...COUPLE, home });
    const now = getMonthlyBalance(together);
    expect(next(together, 'child')).toBeCloseTo(now - 190, 6);
    expect(next(together, 'adopt-dog')).toBeCloseTo(now - GAME_DATA.privateLife.dog.monthlyCost, 6);
    // Une séparation rend tout le loyer au joueur, même si une carte en décidera plus tard.
    expect(next(together, 'separate')).toBeLessThan(now - homeOf('apartment').monthlyRent / 2);
    const dating = live({ ...COUPLE, love: 'dating', home });
    expect(next(dating, 'move-in')).toBeGreaterThan(getMonthlyBalance(dating));
    // Des vacances ou une rencontre ne changent pas le budget des mois suivants.
    expect(next(together, 'holiday')).toBeNull();
    expect(next(live(), 'meet')).toBeNull();
  });
});
