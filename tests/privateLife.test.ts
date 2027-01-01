import { describe, expect, it } from 'vitest';
import { makeCareerMove } from '../src/core/career';
import { advanceMonth, createInitialState } from '../src/core/engine';
import { applyEffect, chooseEventOption, getAvailableChoices, tellEvent } from '../src/core/events';
import { GAME_DATA } from '../src/core/gameData';
import { applyLifeEffect, canBuyOut, getBuyOutCost, welcomeChild } from '../src/core/lifeEffects';
import {
  countHousehold,
  getCarValue,
  getExpenseBreakdown,
  getHomeEquity,
  getHomeError,
  getPrivateMorale,
  hasRoom,
} from '../src/core/privateLife';
import { getMonthlyExpenses, getNetWorth } from '../src/core/wealth';
import type { EventEffect, GameState, HomePurchase, PrivateLife } from '../src/types';
import { PLAYER, quietData, unwrap } from './fixtures';

const { homes, cars, family, couple, dog } = GAME_DATA.privateLife;
const homeOf = (homeId: string) => homes.find(({ id }) => id === homeId)!;
const live = (changes: Partial<PrivateLife> = {}, overrides: Partial<GameState> = {}): GameState => {
  const state = createInitialState(123, PLAYER, quietData);
  return {
    ...state,
    month: 120,
    cash: 50_000,
    unlockedLevel: 4,
    ...overrides,
    privateLife: {
      ...state.privateLife,
      home: { homeId: 'apartment', sinceMonth: 0, purchase: null },
      ...changes,
    },
  };
};
const COUPLE = { love: 'cohabiting', partner: 'Sacha', loveSince: 60 } as const;
const child = (firstName: string, age: number) => ({ firstName, birthMonth: 120 - age * 12 });
const purchase = (changes: Partial<HomePurchase> = {}): HomePurchase => ({
  share: 1,
  costBasis: 210_600,
  loan: {
    terms: { principal: 156_000, annualRate: 0.035, durationMonths: 240 },
    monthsPaid: 0,
  },
  ...changes,
});
const at = (homeId: string, bought: HomePurchase | null = null) => ({
  homeId,
  sinceMonth: 0,
  purchase: bought,
});

describe('budget du foyer', () => {
  it('partage le loyer et les courses quand on vit à deux, pas quand on se fréquente', () => {
    const alone = getExpenseBreakdown(live());
    expect(getExpenseBreakdown(live({ love: 'dating', partner: 'Sacha' }))).toEqual(alone);
    const together = getExpenseBreakdown(live(COUPLE));
    expect(together.housing).toBeCloseTo(alone.housing * couple.housingShare, 10);
    expect(together.daily).toBeCloseTo(alone.daily * couple.dailyShare, 10);
  });

  it('suit les prix, sauf pour une mensualité signée', () => {
    const car = {
      carId: 'city',
      sinceMonth: 100,
      price: 0,
      lease: { monthlyPayment: 225, lastMonth: 148 },
    };
    const state = live({ car, dogSince: 50 });
    const expensive = { ...state, market: { ...state.market, priceLevel: 2 } };
    const [now, later] = [state, expensive].map((each) => getExpenseBreakdown(each));
    expect(later.housing).toBeCloseTo(2 * now.housing, 10);
    expect(later.dog).toBeCloseTo(2 * dog.monthlyCost, 10);
    expect(now.car).toBeCloseTo(cars[0].monthlyCost + 225, 10);
    expect(later.car).toBeCloseTo(2 * cars[0].monthlyCost + 225, 10);
  });

  it('compte chaque enfant selon son âge, davantage pour un parent seul, plus rien une fois adulte', () => {
    const costOf = (ages: number[], changes: Partial<PrivateLife> = COUPLE) =>
      getExpenseBreakdown(
        live({ ...changes, children: ages.map((age, i) => child(`Enfant ${i}`, age)) }),
      ).children;
    const [baby, kid, teenager, student] = family.costs.map(({ monthlyCost }) => monthlyCost);
    expect(costOf([1])).toBe(baby);
    expect(costOf([8, 1])).toBe(kid + baby);
    expect(costOf([20, 14])).toBe(student + teenager);
    expect(costOf([21])).toBe(0);
    expect(costOf([1], {})).toBeCloseTo(baby * family.soloCostRate, 10);
  });

  it('remplace le loyer par des charges chez un propriétaire', () => {
    const owner = live({ home: at('apartment', purchase()) });
    expect(getExpenseBreakdown(owner).housing).toBe(homeOf('apartment').purchase!.monthlyCharges);
    // Le portefeuille témoin mène la même vie, mais il loue toujours.
    expect(getExpenseBreakdown(owner, GAME_DATA, true).housing).toBe(
      homeOf('apartment').monthlyRent,
    );
  });

  it('ne laisse jamais des dépenses négatives', () => {
    const state = live({ home: at('free-home') }, { baseExpenses: 0 });
    state.modifiers = [{ lastMonth: 200, salaryRate: 0, monthlyExpenses: -500 }];
    expect(getMonthlyExpenses(state, quietData)).toBe(0);
  });
});

describe('moral et valeur de la voiture', () => {
  it('fait de la vie privée un soutien, dans des bornes raisonnables', () => {
    const studio = live({ home: at('studio') });
    expect(getPrivateMorale(studio)).toBe(0);
    expect(getPrivateMorale(live(COUPLE))).toBe(couple.morale.cohabiting + homeOf('apartment').morale);
    const [luxury, sacrifice] = [
      live({
        ...COUPLE,
        love: 'married',
        home: at('penthouse'),
        car: { carId: 'premium', sinceMonth: 0, price: 1, lease: null },
        children: [child('Lou', 3), child('Noa', 5), child('Zéphyr', 7)],
        dogSince: 0,
        lifestyleId: 'lavish',
      }),
      live({ home: at('parents'), lifestyleId: 'frugal' }),
    ].map((state) => getPrivateMorale(state));
    expect(luxury).toBe(15);
    expect(sacrifice).toBe(homeOf('parents').morale - 5);
  });

  it('fait perdre à une voiture un cinquième de son prix la première année', () => {
    const car = { carId: 'sedan', sinceMonth: 0, price: 20_000, lease: null };
    expect(getCarValue(car, 0)).toBe(20_000);
    expect(getCarValue(car, 6)).toBeCloseTo(18_000, 6);
    expect(getCarValue(car, 12)).toBeCloseTo(16_000, 6);
    expect(getCarValue(car, 24)).toBeCloseTo(16_000 * 0.86, 6);
    // La voiture d'un nouveau personnage a déjà cinq ans.
    const { car: old } = createInitialState(1, { ...PLAYER, profileId: 'freelance' }).privateLife;
    expect(getCarValue(old!, 0)).toBeCloseTo(9_500 * 0.8 * 0.86 ** 4, 6);
  });

  it('ne compte pas la voiture dans le patrimoine, mais bien la part du logement acheté', () => {
    const tenant = live();
    const driver = live({ car: { carId: 'premium', sinceMonth: 0, price: 62_000, lease: null } });
    expect(getNetWorth(driver)).toBe(getNetWorth(tenant));
    const { price } = homeOf('apartment').purchase!;
    const owner = live({ home: at('apartment', purchase()) });
    expect(getHomeEquity(owner)).toBeCloseTo(price - 156_000, 6);
    const half = live({ ...COUPLE, home: at('apartment', purchase({ share: 0.5, loan: null })) });
    expect(getHomeEquity(half)).toBeCloseTo(price / 2, 6);
    expect(getNetWorth(half)).toBeCloseTo(getNetWorth(tenant) + price / 2, 6);
  });
});

describe('qui peut vivre où', () => {
  it('compte tout le monde, même un enfant attendu et un père accueilli', () => {
    const full = live({
      ...COUPLE,
      children: [child('Lou', 4), child('Noa', 25)],
      expectedBirth: 125,
      father: 'hosted',
    });
    expect(countHousehold(full)).toBe(5);
    expect(getHomeError(full, 'apartment')).toBe('home-too-small');
    expect(getHomeError(full, 'house')).toBeNull();
    expect(hasRoom(live(COUPLE))).toBe(true);
    expect(hasRoom(live({ ...COUPLE, home: at('studio') }))).toBe(false);
  });

  it('réserve chaque toit à qui il convient', () => {
    expect(getHomeError(live(), 'student-room')).toBe('home-unavailable');
    expect(getHomeError(live({}, { workStatus: 'student' }), 'student-room')).toBeNull();
    // Celui qui y vit déjà peut finir l'année.
    expect(getHomeError(live(), 'student-room', GAME_DATA, true)).toBeNull();
    expect(getHomeError(live(), 'parents')).toBeNull();
    expect(getHomeError(live({}, { startAge: 40 }), 'parents')).toBe('home-unavailable');
    expect(getHomeError(live({ father: 'gone' }), 'parents')).toBe('home-unavailable');
    expect(getHomeError(live(COUPLE), 'flatshare')).toBe('home-unavailable');
    expect(getHomeError(live({ dogSince: 3 }), 'flatshare')).toBe('home-unavailable');
    expect(getHomeError(live({ dogSince: 3 }), 'studio')).toBeNull();
    expect(getHomeError(live(), 'cottage')).toBe('car-required');
  });
});

describe('ce que la vie change', () => {
  const apply = (state: GameState, life: NonNullable<EventEffect['life']>) =>
    applyLifeEffect(state, life, GAME_DATA);

  it('donne un prénom à chaque rencontre, sans jamais reprendre celui d’un ancien amour', () => {
    let state = live();
    const met = new Set<string>();
    for (let i = 0; i < couple.names.length - 1; i++) {
      state = apply({ ...state, month: state.month + 7 }, { love: 'dating' });
      met.add(state.privateLife.partner!);
      state = apply(state, { love: 'single' });
      expect(state.privateLife.partner).toBeNull();
    }
    // Le prénom du joueur (Camille) n'est jamais proposé.
    expect(met.size).toBe(couple.names.length - 1);
    expect(met).not.toContain('Camille');
    // Quand tous les prénoms ont servi, il faut bien en reprendre un.
    expect(apply(state, { love: 'dating' }).privateLife.partner).toBeTruthy();
  });

  it('garde le même prénom de la rencontre au mariage', () => {
    const met = apply(live(), { love: 'dating' });
    const married = apply(apply(met, { love: 'cohabiting' }), { love: 'married' });
    expect(married.privateLife.partner).toBe(met.privateLife.partner);
    expect(married.privateLife).toMatchObject({ love: 'married', loveSince: 120 });
  });

  it('reloge le foyer si le toit devient trop petit, et jamais sinon', () => {
    const cosy = live({ ...COUPLE, home: at('studio') });
    const expecting = apply(cosy, { expectsChild: true });
    expect(expecting.privateLife).toMatchObject({
      expectedBirth: 120 + family.waitMonths,
      home: { homeId: 'apartment', sinceMonth: 120 },
    });
    const roomy = live(COUPLE);
    expect(apply(roomy, { expectsChild: true }).privateLife.home).toBe(roomy.privateLife.home);
  });

  it('fait naître l’enfant attendu, avec un prénom libre et ses propres cartes', () => {
    const waiting = live({ ...COUPLE, expectedBirth: 120, children: [child('Lou', 4)] });
    expect(welcomeChild({ ...waiting, month: 119 }, GAME_DATA).privateLife.children).toHaveLength(1);
    const born = welcomeChild(waiting, GAME_DATA);
    const { children, expectedBirth } = born.privateLife;
    expect(expectedBirth).toBeNull();
    expect(children).toHaveLength(2);
    const { firstName } = children[1];
    expect(['Lou', 'Sacha', 'Camille']).not.toContain(firstName);
    expect(born.scheduledEvents.map(({ eventId }) => eventId)).toEqual(
      family.milestones.map(({ eventId }) => eventId),
    );
    expect(born.scheduledEvents.every((story) => story.child === firstName)).toBe(true);
    expect(born.journal.at(-1)).toEqual({ month: 120, kind: 'birth', child: firstName });
  });

  it('vend le logement commun à la séparation, et rend à chacun sa part', () => {
    const shared = live({
      ...COUPLE,
      home: at('apartment', purchase({ share: 0.5, costBasis: 105_300, loan: null })),
    });
    const separated = apply(shared, { love: 'single' });
    expect(separated.privateLife.home).toMatchObject({ homeId: 'apartment', purchase: null });
    const { resaleFeeRate } = GAME_DATA.assets.find((asset) => asset.kind === 'home')!;
    expect(separated.cash).toBeCloseTo(50_000 + 97_500 * (1 - resaleFeeRate), 6);
    expect(separated.ledger.flows['main-home']).toBeCloseTo(97_500 * (1 - resaleFeeRate), 6);
    expect(separated.journal.at(-1)).toMatchObject({ kind: 'sale', assetId: 'main-home' });
  });

  it('permet de racheter la part de l’autre, dette comprise, si la banque suit', () => {
    const half = purchase({
      share: 0.5,
      costBasis: 105_300,
      loan: { terms: { principal: 60_000, annualRate: 0.035, durationMonths: 240 }, monthsPaid: 0 },
    });
    const shared = live({ ...COUPLE, home: at('apartment', half) }, { baseSalary: 4_000 });
    const { cost, fees } = getBuyOutCost(shared);
    expect(fees).toBeCloseTo(97_500 * 0.03, 6);
    expect(cost).toBeCloseTo(97_500 - 60_000 + fees, 6);
    expect(canBuyOut(shared)).toBe(true);
    // Un petit salaire ne porte pas tout le crédit, et il n'y a rien à racheter sans l'autre.
    expect(canBuyOut({ ...shared, baseSalary: 1_000 })).toBe(false);
    expect(canBuyOut(live())).toBe(false);

    const alone = apply(shared, { love: 'single', buyOut: true });
    expect(alone.cash).toBeCloseTo(50_000 - cost, 6);
    expect(alone.privateLife.home.purchase).toMatchObject({
      share: 1,
      loan: { terms: { principal: 120_000 } },
    });
    // Le patrimoine ne perd que les frais : la moitié rachetée vaut ce qu'elle coûte.
    expect(getNetWorth(alone)).toBeCloseTo(getNetWorth(shared) - fees, 6);
  });

  it('ajuste exactement les dépenses annoncées, quel que soit le train de vie', () => {
    for (const lifestyleId of ['frugal', 'balanced', 'lavish']) {
      const state = live({ ...COUPLE, lifestyleId });
      const next = applyEffect(state, { monthlyExpenses: 60 }, 'choice', [], GAME_DATA);
      expect(getMonthlyExpenses(next) - getMonthlyExpenses(state), lifestyleId).toBeCloseTo(60, 6);
    }
  });
});

describe('séjour à l’étranger', () => {
  const abroad = live({ home: at('studio'), abroadUntil: 124 });

  it('suspend les histoires de la maison et le marché de l’emploi, jusqu’au retour', () => {
    expect(makeCareerMove(abroad, 'ask-raise')).toEqual({ ok: false, error: 'abroad' });
    const waiting = {
      ...abroad,
      scheduledEvents: [{ dueMonth: 121, eventId: 'noisy-neighbour', hotelIds: [] }],
      eventHistory: Object.fromEntries(GAME_DATA.events.map(({ id }) => [id, 119])),
    };
    let state: GameState = waiting;
    const seen: (string | null)[] = [];
    while (state.month < 126) {
      state = unwrap(advanceMonth({ ...state, pendingEventId: null })).state;
      seen.push(state.pendingEventId);
    }
    // Le voisin attend le retour, puis reprend là où il en était.
    expect(seen.slice(0, 4)).toEqual([null, null, null, null]);
    expect(seen).toContain('noisy-neighbour');
    expect(state.privateLife.abroadUntil).toBeNull();
  });

  it('revient de lui-même si plus aucune carte ne raconte le retour', () => {
    let state: GameState = { ...abroad, cash: 90_000 };
    for (let i = 0; i < 4; i++) {
      state = unwrap(advanceMonth(state, quietData)).state;
    }
    expect(state).toMatchObject({ month: 124, privateLife: { abroadUntil: 124 } });
    expect(unwrap(advanceMonth(state, quietData)).state.privateLife.abroadUntil).toBeNull();
  });
});

describe('cartes de la vie privée', () => {
  it('cite le prénom de la personne aimée dans la carte, son issue et le journal', () => {
    const state = { ...live(COUPLE), pendingEventId: 'wedding' };
    const event = GAME_DATA.events.find(({ id }) => id === 'wedding')!;
    const texts = [event.title, event.description, ...event.choices.map(({ label }) => label)];
    expect(texts.map((text) => tellEvent(text, state)).join(' ')).not.toMatch(/[{}]/);
    const [choice] = getAvailableChoices(state);
    const { state: next, outcome } = unwrap(chooseEventOption(state, choice.id));
    expect(outcome.text).not.toMatch(/[{}]/);
    expect(JSON.stringify(next.journal)).not.toMatch(/\{(partner|child)\}/);
    expect(next.privateLife.love).toBe('married');
  });

  it('refuse un choix que la vie du joueur ne permet pas', () => {
    const state = {
      ...live({ ...COUPLE, home: at('apartment', purchase({ share: 0.5 })) }),
      baseSalary: 500,
      pendingEventId: 'separation',
    };
    const event = GAME_DATA.events.find(({ id }) => id === 'separation')!;
    const buyOut = event.choices.find(({ outcomes }) =>
      outcomes.some(({ effects }) => effects.some(({ life }) => life?.buyOut)),
    )!;
    expect(chooseEventOption(state, buyOut.id)).toEqual({ ok: false, error: 'unknown-choice' });
    expect(chooseEventOption({ ...state, baseSalary: 9_000 }, buyOut.id).ok).toBe(true);
  });
});
