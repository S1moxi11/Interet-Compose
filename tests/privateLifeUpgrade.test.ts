import { describe, expect, it } from 'vitest';
import { advanceMonth } from '../src/core/engine';
import { getExpenseBreakdown } from '../src/core/privateLife';
import { getMonthlyExpenses, getNetWorth } from '../src/core/wealth';
import { parseSave, serializeSave } from '../src/store/saves';
import type { GameState } from '../src/types';
import { expectCleanNumbers, unwrap } from './fixtures';
import { findContradiction } from './storyJudge';

// Version 7 → 8 : ces parties n'avaient pas de vie privée, mais elles en racontaient une.

/** Forme exacte d'une sauvegarde de la version 7, figée : elle ne doit pas suivre le code. */
const VERSION_7_GAME = {
  player: { firstName: 'Camille', avatarId: 'leaf', profileId: 'first-job', goalId: 'freedom' },
  startAge: 23,
  workStatus: 'employee',
  month: 120,
  status: 'playing',
  randomStates: { market: 409_799_333, life: 222, hotels: 333 },
  market: {
    phase: 'expansion',
    annualInflation: 0.023,
    priceLevel: 1.2,
    prices: { 'world-etf': 160, 'single-stock': 90, 'rental-apartment': 150_000, crypto: 900 },
  },
  cash: 8_000,
  baseSalary: 2_900,
  marketSalary: 2_500,
  careerHistory: { 'ask-raise': 110 },
  baseExpenses: 1_800,
  morale: 62,
  savings: { 'regulated-savings': 9_000 },
  holdings: { 'world-etf': { units: 100, costBasis: 12_000 } },
  pea: null,
  capitalLosses: [],
  properties: [],
  nextPropertyNumber: 1,
  businesses: [],
  nextBusinessNumber: 1,
  hotelGroup: null,
  unlockedLevel: 3,
  scheduledEffects: [] as object[],
  scheduledEvents: [] as object[],
  modifiers: [] as object[],
  pendingEventId: null as string | null,
  pendingEventHotelIds: [],
  eventHistory: {} as Record<string, number>,
  lastReport: null,
  history: [],
  journal: [{ month: 0, kind: 'start', cash: 1_500 }] as object[],
  ledger: {
    startMonth: 0,
    flows: {},
    workIncome: 200_000,
    taxes: 20_000,
    fees: 0,
    loanInterest: 0,
    passive: { savings: 20_000, security: { units: 100, costBasis: 12_000 } },
  },
  retirementReport: null as object | null,
};

type OldGame = typeof VERSION_7_GAME;

function upgrade(changes: Partial<OldGame> = {}): GameState {
  const game = { ...VERSION_7_GAME, ...changes };
  const result = parseSave(JSON.stringify({ state: { game }, version: 7 }));
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.game;
}

const recall = (month: number, text: string) => ({ month, kind: 'choice', text });
const MOVED_IN = recall(40, 'Vous emménagez à deux.');
const WEDDING = recall(66, 'Mariage à la mairie, puis au bistrot d’en face.');
const CHILD = recall(80, 'Un enfant arrive, et plus rien n’est pareil.');
const DOG = recall(50, 'Un chien s’installe chez toi. Il n’a pas vraiment demandé.');
const SEPARATION = recall(90, 'Séparation. Tu gardes l’appartement, et le loyer entier.');
const expense = (lastMonth: number, monthlyExpenses: number) => ({
  lastMonth,
  salaryRate: 0,
  monthlyExpenses,
});

/** Une famille : un mariage, un enfant de deux ans, un chien et un crédit sans rapport. */
const FAMILY: Partial<OldGame> = {
  journal: [...VERSION_7_GAME.journal, MOVED_IN, DOG, WEDDING, CHILD],
  eventHistory: { 'moving-in': 40, dog: 50, wedding: 66, 'first-child': 80, childcare: 96 },
  modifiers: [expense(80 + 216, 250), expense(50 + 120, 60), expense(130, 90)],
  scheduledEvents: [{ dueMonth: 134, eventId: 'school-start', hotelIds: [] }],
};

describe('parties de la version 7', () => {
  it('garde l’argent, le métier et le hasard, au centime près', () => {
    for (const changes of [{}, FAMILY]) {
      const old = { ...VERSION_7_GAME, ...changes };
      const game = upgrade(changes);
      const { cash, savings, holdings, baseSalary, morale, randomStates, ledger, journal } = game;
      expect({ cash, savings, holdings, baseSalary, morale, randomStates, ledger, journal }).toEqual({
        cash: old.cash,
        savings: old.savings,
        holdings: old.holdings,
        baseSalary: old.baseSalary,
        morale: old.morale,
        randomStates: old.randomStates,
        ledger: { ...old.ledger, invested: 0 },
        journal: old.journal,
      });
      expect(getNetWorth(game)).toBeCloseTo(8_000 + 9_000 + 16_000, 6);
      const oldExpenses = (old.modifiers as { monthlyExpenses: number }[]).reduce(
        (total, { monthlyExpenses }) => total + monthlyExpenses,
        old.baseExpenses,
      );
      expect(getMonthlyExpenses(game)).toBeCloseTo(oldExpenses, 6);
      expectCleanNumbers(game);
    }
  });

  it('commence seul, en studio, sans voiture ni enfant, quand rien ne dit le contraire', () => {
    const { privateLife, character, player, pendingEventChild } = upgrade();
    expect(privateLife).toMatchObject({
      love: 'single',
      partner: null,
      children: [],
      home: { homeId: 'studio', purchase: null },
      car: null,
      dogSince: null,
      father: 'well',
    });
    expect(player).toEqual({ firstName: 'Camille', profileId: 'first-job', goalId: 'freedom' });
    // Le joueur dessinera lui-même son personnage, une seule fois.
    expect(character).toMatchObject({ appearance: null, ownedItemIds: ['linen-shirt'] });
    expect(pendingEventChild).toBeNull();
  });

  it('retrouve toute une famille dans les souvenirs, sans la payer deux fois', () => {
    const game = upgrade(FAMILY);
    const { love, loveSince, partner, children, home, dogSince } = game.privateLife;
    expect({ love, loveSince, dogSince, homeId: home.homeId }).toEqual({
      love: 'married',
      loveSince: 66,
      dogSince: 50,
      homeId: 'apartment',
    });
    // L'enfant était annoncé neuf mois avant de naître.
    expect(children).toEqual([{ firstName: expect.any(String), birthMonth: 89 }]);
    const [{ firstName }] = children;
    expect(new Set(['Camille', partner, firstName]).size).toBe(3);
    // Ses dépenses et celles du chien ont leur propre ligne ; seul le crédit reste passager.
    expect(game.modifiers).toEqual([expense(130, 90)]);
    const { children: childCost, dog, temporary } = getExpenseBreakdown(game);
    expect(childCost).toBeGreaterThan(0);
    expect(dog).toBeGreaterThan(0);
    expect(temporary).toBe(90);
    // Les cartes attendues parlent désormais de lui, et la vie du chien aura une fin.
    expect(game.scheduledEvents).toEqual([
      { dueMonth: 134, eventId: 'school-start', hotelIds: [], child: firstName },
      { dueMonth: 89 + 252, eventId: 'empty-nest', hotelIds: [], child: firstName },
      { dueMonth: 50 + 132, eventId: 'dog-farewell', hotelIds: [] },
    ]);
    expect(findContradiction(game)).toBeNull();
    // La même partie retrouve toujours les mêmes prénoms.
    expect(upgrade(FAMILY)).toEqual(game);
  });

  it('attend la naissance d’un enfant annoncé il y a peu', () => {
    const journal = [MOVED_IN, recall(115, 'Un enfant arrive, et plus rien n’est pareil.')];
    const game = upgrade({
      journal,
      modifiers: [expense(115 + 216, 250)],
      scheduledEvents: [{ dueMonth: 130, eventId: 'childcare', hotelIds: [] }],
    });
    expect(game.privateLife).toMatchObject({ children: [], expectedBirth: 124 });
    // À sa naissance, il programmera lui-même ses premières cartes.
    expect(game.scheduledEvents).toEqual([]);
    expect(game.modifiers).toEqual([]);
    let state: GameState = { ...game, pendingEventId: null };
    while (state.month < 124) {
      state = { ...unwrap(advanceMonth(state)).state, pendingEventId: null };
    }
    expect(state.privateLife.children).toHaveLength(1);
  });

  it.each([
    ['une séparation', { journal: [MOVED_IN, SEPARATION] }, 'single'],
    ['un nouvel emménagement', { journal: [MOVED_IN, SEPARATION, recall(100, 'Vous emménagez à deux.')] }, 'cohabiting'],
    ['deux adresses gardées exprès', { eventHistory: { 'moving-in': 60 } }, 'dating'],
    [
      'une question remise à plus tard',
      {
        eventHistory: { 'moving-in': 112 },
        scheduledEvents: [{ dueMonth: 126, eventId: 'moving-in', hotelIds: [] }],
      },
      'dating',
    ],
    [
      'une histoire arrêtée là',
      {
        eventHistory: { 'moving-in': 100 },
        scheduledEvents: [{ dueMonth: 150, eventId: 'moving-in', hotelIds: [] }],
      },
      'single',
    ],
    ['une demande en mariage en attente', { pendingEventId: 'wedding' }, 'cohabiting'],
    ['deux brosses à dents en attente', { pendingEventId: 'moving-in' }, 'dating'],
  ] as [string, Partial<OldGame>, string][])('déduit la vie amoureuse après %s', (_label, changes, love) => {
    const game = upgrade(changes);
    expect(game.privateLife.love).toBe(love);
    expect(game.privateLife.partner === null).toBe(love === 'single');
    expect(game.pendingEventId).toBe(changes.pendingEventId ?? null);
    expect(findContradiction(game)).toBeNull();
  });

  it('retrouve la voiture : achetée, louée, rendue ou jamais eue', () => {
    expect(upgrade({ eventHistory: { 'car-breakdown': 30 } }).privateLife.car).toMatchObject({
      carId: 'city',
      lease: null,
    });

    const leased = upgrade({
      eventHistory: { 'car-lease': 100 },
      modifiers: [expense(148, 270), expense(148, -20)],
      scheduledEvents: [{ dueMonth: 148, eventId: 'lease-return', hotelIds: [] }],
    });
    // Le loyer signé ne change pas, mais il n'est plus une dépense passagère.
    expect(leased.privateLife.car).toEqual({
      carId: 'city',
      sinceMonth: 100,
      price: 0,
      lease: { monthlyPayment: 270, lastMonth: 148 },
    });
    expect(leased.modifiers).toEqual([expense(148, -20)]);
    expect(leased.scheduledEvents).toHaveLength(1);

    const returned = upgrade({
      eventHistory: { 'car-lease': 40, 'lease-return': 88 },
      journal: [recall(88, 'Fin de la location : quatre ans de loyers, des frais, et plus de voiture.')],
    });
    expect(returned.privateLife.car).toBeNull();
  });

  it('retrouve le logement : au vert, en colocation ou en résidence étudiante', () => {
    const countryside = upgrade({
      journal: [recall(70, 'Tu quittes la ville pour une maison au vert.')],
    });
    // Il y faut une voiture : le joueur en avait donc une.
    expect(countryside.privateLife).toMatchObject({
      home: { homeId: 'cottage' },
      car: { carId: 'city' },
    });
    const backInTown = upgrade({
      journal: [
        recall(70, 'Tu quittes la ville pour une maison au vert.'),
        recall(95, 'Fin du télétravail : tu laisses la maison au vert et tu reviens en ville.'),
      ],
    });
    expect(backInTown.privateLife.home.homeId).toBe('studio');

    const flatshare = upgrade({
      eventHistory: { 'housing-notice': 100 },
      modifiers: [expense(148, -168)],
    });
    expect(flatshare.privateLife.home.homeId).toBe('flatshare');
    expect(flatshare.modifiers).toEqual([]);
    expect(getMonthlyExpenses(flatshare)).toBeCloseTo(1_800 - 168, 6);
  });

  it('garde le même diplôme aux études en cours : ses 520 € comptent maintenant un studio', () => {
    const diploma = {
      dueMonth: 24,
      effect: { cash: 0, monthlyExpenses: 520, salaryRate: 1.05, skillRate: 1.05, workStatus: 'employee' },
    };
    let state = upgrade({
      player: { ...VERSION_7_GAME.player, profileId: 'student' },
      startAge: 20,
      workStatus: 'student',
      month: 22,
      market: { ...VERSION_7_GAME.market, priceLevel: 1, annualInflation: 0 },
      baseSalary: 1_050,
      baseExpenses: 850,
      scheduledEffects: [diploma],
    });
    expect(state.privateLife.home.homeId).toBe('student-room');
    expect(getMonthlyExpenses(state)).toBeCloseTo(850, 6);
    while (state.workStatus === 'student') {
      state = { ...unwrap(advanceMonth(state)).state, pendingEventId: null };
    }
    expect(state.privateLife.home.homeId).toBe('studio');
    const { priceLevel } = state.market;
    expect(getMonthlyExpenses(state) / priceLevel).toBeCloseTo(850 + 520, -1);
  });

  it('laisse finir un séjour à Montréal, seul ou avec une famille restée ici', () => {
    const scheduledEvents = [{ dueMonth: 128, eventId: 'montreal-return', hotelIds: [] }];
    const alone = upgrade({ scheduledEvents });
    expect(alone.privateLife.abroadUntil).toBe(128);
    expect(alone.scheduledEvents).toEqual(scheduledEvents);

    const withFamily = upgrade({ ...FAMILY, scheduledEvents });
    expect(withFamily.privateLife.abroadUntil).toBeNull();
    expect(withFamily.scheduledEvents.map(({ eventId }) => eventId)).not.toContain('montreal-return');
    // La hausse promise au retour arrive quand même.
    expect(withFamily.scheduledEffects).toEqual([
      { dueMonth: 128, effect: { salaryRate: 0.07, skillRate: 0.05, morale: 6 } },
    ]);
  });

  it.each([
    ['toujours en forme', {}, 'well'],
    ['aidé chez lui', { eventHistory: { 'parents-care': 100 } }, 'helped'],
    [
      'installé chez le joueur',
      {
        eventHistory: { 'parents-care': 100 },
        journal: [recall(100, 'Ton père s’installe chez toi, avec sa radio et ses histoires.')],
      },
      'hosted',
    ],
    ['décédé', { eventHistory: { 'parents-care': 60, 'family-house': 110 } }, 'gone'],
  ] as [string, Partial<OldGame>, string][])('sait si le père est %s', (_label, changes, father) => {
    const game = upgrade(changes);
    expect(game.privateLife.father).toBe(father);
    expect(findContradiction(game)).toBeNull();
  });

  it('retire une carte en attente qui contredirait la vie retrouvée', () => {
    // Une panne à réparer n'a plus de sens avec une voiture de location.
    const game = upgrade({
      pendingEventId: 'car-breakdown',
      eventHistory: { 'car-lease': 100, 'car-breakdown': 120 },
      modifiers: [expense(148, 270)],
      scheduledEvents: [{ dueMonth: 148, eventId: 'lease-return', hotelIds: [] }],
    });
    expect(game.pendingEventId).toBeNull();
    const kept = upgrade({ pendingEventId: 'salary-review' });
    expect(kept.pendingEventId).toBe('salary-review');
  });

  it('ne convertit qu’une fois : la partie se relit ensuite telle quelle', () => {
    const game = upgrade({
      ...FAMILY,
      retirementReport: { month: 100, netWorth: 1, realNetWorth: 1 },
    });
    expect(game.retirementReport).toMatchObject({ homeEquity: 0 });
    expect(parseSave(serializeSave(game))).toEqual({ ok: true, game });
  });
});
