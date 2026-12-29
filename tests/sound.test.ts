import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../src/core/engine';
import type { GameState, HotelGroup, JournalEntry, MonthlyReport } from '../src/types';
import {
  createTestGroup,
  createTestHotel,
  createTestListing,
  PLAYER,
  quietData,
} from './fixtures';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
const { getSounds, playSounds } = await import('../src/ui/sound');
const { useSettingsStore } = await import('../src/store/settingsStore');

const quietReport: MonthlyReport = {
  salary: 1_800,
  rent: 0,
  businessProfit: 0,
  eventCash: 0,
  livingExpenses: 1_300,
  propertyCharges: 0,
  loanPayments: 0,
  tax: 70,
  overdraftFees: 0,
  netCashFlow: 430,
  savingsInterest: 0,
  failedBusinesses: [],
};

const game = (overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialState(1, PLAYER, quietData),
  month: 10,
  cash: 10_000,
  ...overrides,
});
const nextMonth = (overrides: Partial<GameState> = {}, report: Partial<MonthlyReport> = {}) =>
  game({ month: 11, lastReport: { ...quietReport, ...report }, ...overrides });

describe('getSounds : passer un mois', () => {
  it('fait tinter le salaire quand il reste de l’argent', () => {
    expect(getSounds(game(), nextMonth({ cash: 10_430 }))).toEqual(['month', 'salary']);
  });

  it('reste sobre quand le mois coûte plus qu’il ne rapporte', () => {
    expect(getSounds(game(), nextMonth({ cash: 9_800 }, { netCashFlow: -200 }))).toEqual(['month']);
  });

  it('assombrit le début d’un krach, mais pas toute sa durée', () => {
    const calm = game();
    const crash = { ...calm.market, phase: 'crash' as const };
    expect(getSounds(calm, nextMonth({ market: crash }))).toEqual(['month', 'loss']);
    expect(getSounds(game({ market: crash }), nextMonth({ market: crash }))).toEqual([
      'month',
      'salary',
    ]);
  });

  it('assombrit une perte de 10 % du patrimoine, une fermeture ou une faillite', () => {
    const business = {
      id: 'business-1',
      assetId: 'own-company',
      costBasis: 40_000,
      monthsActive: 3,
      normalMonthlyProfit: 900,
    };
    expect(getSounds(game(), nextMonth({ cash: 9_001 }))).toEqual(['month', 'salary']);
    expect(getSounds(game(), nextMonth({ cash: 9_000 }))).toEqual(['month', 'loss']);
    expect(getSounds(game(), nextMonth({}, { failedBusinesses: [business] }))).toEqual([
      'month',
      'loss',
    ]);
    expect(getSounds(game(), nextMonth({ status: 'bankrupt' }))).toEqual(['month', 'loss']);
  });
});

describe('getSounds : actions du joueur', () => {
  const investor = (units: number, costBasis: number, cash = 10_000) =>
    game({ cash, holdings: units > 0 ? { crypto: { units, costBasis } } : {} });

  it('fait « cling » sur une plus-value, et un son sourd sur une grosse perte', () => {
    expect(getSounds(investor(1, 500), investor(0, 0, 10_800))).toEqual(['gain']);
    expect(getSounds(investor(1, 1_000), investor(0, 0, 10_850))).toEqual(['loss']);
    expect(getSounds(investor(1, 1_000), investor(0, 0, 10_950))).toEqual([]);
  });

  it('ne dit rien pour un achat, un versement ou une nouvelle partie', () => {
    expect(getSounds(game(), investor(1, 1_000, 9_000))).toEqual([]);
    expect(getSounds(game(), game({ cash: 9_000, savings: { 'regulated-savings': 1_000 } }))).toEqual(
      [],
    );
    expect(getSounds(investor(1, 500), createInitialState(2, PLAYER, quietData))).toEqual([]);
    const justStarted = game({ month: 0, holdings: { crypto: { units: 1, costBasis: 500 } } });
    expect(getSounds(justStarted, createInitialState(2, PLAYER, quietData))).toEqual([]);
  });

  it('suit l’issue d’un événement', () => {
    const waiting = game({ pendingEventId: 'car-breakdown' });
    expect(getSounds(waiting, game({ cash: 8_500 }))).toEqual(['loss']);
    expect(getSounds(waiting, game({ cash: 9_900 }))).toEqual([]);
    expect(getSounds(waiting, game({ cash: 10_300 }))).toEqual(['gain']);
  });
});

describe('getSounds : groupe hôtelier', () => {
  const owner = (group: Partial<HotelGroup> = {}, overrides: Partial<GameState> = {}) =>
    game({ hotelGroup: createTestGroup(group), ...overrides });
  const later = (journal: JournalEntry[], group: Partial<HotelGroup> = {}) =>
    nextMonth({ hotelGroup: createTestGroup(group), journal });

  it('sonne à la réception pour une ouverture, une étoile, un laurier ou une place gagnée', () => {
    const before = owner({}, { journal: [] });
    const upgraded = { month: 11, kind: 'hotel-upgraded', hotelName: 'A', stars: 4 } as const;
    const laurels = { month: 11, kind: 'laurels', isGain: true, hotels: [] } as const;
    const lost = { ...laurels, isGain: false } as const;
    expect(getSounds(before, later([upgraded]))).toEqual(['month', 'desk']);
    expect(getSounds(before, later([{ ...laurels, hotels: [] }]))).toEqual(['month', 'desk']);
    expect(getSounds(before, later([{ month: 11, kind: 'group-rank', rank: 9 }]))).toEqual([
      'month',
      'desk',
    ]);
    expect(getSounds(before, later([{ ...lost, hotels: [] }]))).toEqual(['month', 'salary']);
  });

  it('assombrit une vente forcée et la fin du groupe', () => {
    const before = owner({}, { journal: [] });
    const forced = { month: 11, kind: 'hotel-sold', hotelName: 'A', gain: 5, isForced: true } as const;
    expect(getSounds(before, later([forced]))).toEqual(['month', 'loss']);
    const failed = { month: 11, kind: 'group-failed', name: 'A', loss: 1 } as const;
    expect(getSounds(before, nextMonth({ hotelGroup: null, journal: [failed] }))).toEqual([
      'month',
      'loss',
    ]);
  });

  it('ne joue qu’une fois après une avance rapide de plusieurs mois', () => {
    const before = owner({}, { journal: [] });
    expect(getSounds(before, { ...later([]), month: 22 })).toEqual(['month', 'salary']);
  });

  it('sonne quand le joueur fonde, achète ou construit', () => {
    const founded = owner({ hotels: [] });
    expect(getSounds(game(), founded)).toEqual(['desk']);
    expect(getSounds(founded, owner())).toEqual(['desk']);
  });

  it('distingue une bonne vente d’une mauvaise', () => {
    const before = owner({ hotels: [createTestHotel({ costBasis: 500_000 })] }, { journal: [] });
    const sell = (gain: number) =>
      owner(
        { hotels: [] },
        { journal: [{ month: 10, kind: 'hotel-sold', hotelName: 'A', gain, isForced: false }] },
      );
    expect(getSounds(before, sell(40_000))).toEqual(['gain']);
    expect(getSounds(before, sell(-10_000))).toEqual([]);
    expect(getSounds(before, sell(-60_000))).toEqual(['loss']);
  });

  it('fête une remise obtenue, pas un refus ni un simple réglage', () => {
    const answered = (isAccepted: boolean) =>
      owner({ listings: [createTestListing({ negotiation: { discount: 0.05, isAccepted } })] });
    const before = owner({ listings: [createTestListing()] });
    expect(getSounds(before, answered(true))).toEqual(['gain']);
    expect(getSounds(before, answered(false))).toEqual([]);
    // La remise d'avant ne resonne pas à la décision suivante.
    expect(getSounds(answered(true), answered(true))).toEqual([]);
    expect(getSounds(owner(), owner({ cash: 150_000 }))).toEqual([]);
  });

  it('compte aussi la trésorerie du groupe dans l’issue d’un événement', () => {
    const waiting = owner({}, { pendingEventId: 'hotel-film', pendingEventHotelIds: ['hotel-1'] });
    expect(getSounds(waiting, owner({ cash: 220_000 }))).toEqual(['gain']);
    expect(getSounds(waiting, owner({ cash: 199_000 }))).toEqual([]);
  });
});

describe('playSounds', () => {
  const started = vi.fn();

  /** Accepte tous les réglages et compte les notes lancées. */
  class FakeAudioContext {
    currentTime = 0;
    state = 'running';
    destination = {};
    private param = () => ({
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn((value: number) => expect(value).toBeGreaterThan(0)),
    });
    createGain = () => ({ gain: this.param(), connect: (next: unknown) => next });
    createOscillator = () => ({
      type: 'sine',
      frequency: this.param(),
      connect: (next: unknown) => next,
      start: started,
      stop: vi.fn(),
    });
  }

  beforeEach(() => started.mockClear());
  afterEach(() => useSettingsStore.setState({ isMuted: false }));

  it('ne plante pas sur un appareil sans Web Audio', () => {
    expect(() => playSounds(['gain'])).not.toThrow();
  });

  it('joue les notes demandées, et rien quand le son est coupé', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    playSounds([]);
    expect(started).not.toHaveBeenCalled();
    playSounds(['month', 'loss']);
    expect(started).toHaveBeenCalledTimes(4);
    playSounds(['desk']);
    expect(started).toHaveBeenCalledTimes(10);

    useSettingsStore.getState().toggleMuted();
    playSounds(['gain']);
    expect(started).toHaveBeenCalledTimes(10);
  });
});
