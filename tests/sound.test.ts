import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../src/core/engine';
import { GAME_DATA } from '../src/core/gameData';
import { createNeutralContext, getGroupOverdraftLimit } from '../src/core/hotelGroup';
import { getNetWorth } from '../src/core/wealth';
import type { Business, GameState, HotelGroup, JournalEntry, MonthlyReport } from '../src/types';
import {
  createTestGroup,
  createTestHotel,
  createTestListing,
  PLAYER,
  quietData,
} from './fixtures';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
const { getNotes, getSounds, playSounds } = await import('../src/ui/sound');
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
  autoInvested: null,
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
  it('reste feutré tous les mois ordinaires, bons ou moins bons', () => {
    expect(getSounds(game(), nextMonth({ cash: 10_430 }))).toEqual(['month']);
    expect(getSounds(game(), nextMonth({ cash: 9_800 }, { netCashFlow: -200 }))).toEqual(['month']);
  });

  it('assombrit le début d’un krach, mais pas toute sa durée', () => {
    const calm = game();
    const crash = { ...calm.market, phase: 'crash' as const };
    expect(getSounds(calm, nextMonth({ market: crash }))).toEqual(['month', 'loss']);
    expect(getSounds(game({ market: crash }), nextMonth({ market: crash }))).toEqual(['month']);
  });

  it('assombrit une perte de 10 % du patrimoine, une fermeture ou une faillite', () => {
    const business: Business = {
      id: 'business-1',
      assetId: 'own-company',
      costBasis: 40_000,
      monthsActive: 3,
      normalMonthlyProfit: 900,
      commitment: 'side',
    };
    expect(getSounds(game(), nextMonth({ cash: 9_001 }))).toEqual(['month']);
    expect(getSounds(game(), nextMonth({ cash: 9_000 }))).toEqual(['month', 'loss']);
    expect(getSounds(game(), nextMonth({}, { failedBusinesses: [business] }))).toEqual([
      'month',
      'loss',
    ]);
    expect(getSounds(game(), nextMonth({ status: 'bankrupt' }))).toEqual(['month', 'loss']);
    // Une centaine d'euros en moins ne fait pas un drame, même sans épargne.
    expect(getSounds(game({ cash: 300 }), nextMonth({ cash: 200 }))).toEqual(['month']);
  });

  it('frappe à la porte quand le découvert autorisé est dépassé, une seule fois', () => {
    const [low, beyond] = [{ cash: -700 }, { cash: -900 }];
    expect(getSounds(game({ cash: 100 }), nextMonth(low))).toEqual(['month']);
    expect(getSounds(game(low), nextMonth(beyond))).toEqual(['month', 'alert']);
    expect(getSounds(game(beyond), nextMonth({ cash: -950 }))).toEqual(['month']);
  });

  it('salue un niveau, un objectif, une somme ronde ou le bilan de retraite', () => {
    const before = game({ journal: [] });
    const reach = (entry: JournalEntry) => getSounds(before, nextMonth({ journal: [entry] }));
    expect(reach({ month: 11, kind: 'level-up', level: 2 })).toEqual(['month', 'level']);
    expect(reach({ month: 11, kind: 'goal-reached', goalId: 'freedom' })).toEqual([
      'month',
      'level',
    ]);
    const retirement = { month: 11, kind: 'retirement', netWorth: 1, passiveNetWorth: 1 } as const;
    expect(reach(retirement)).toEqual(['month', 'level']);
    const milestone = { amount: 10_000, previous: 0, months: 11, gained: 20, firstMonths: null };
    expect(reach({ month: 11, kind: 'milestone', ...milestone })).toEqual(['month', 'level']);
    expect(reach({ month: 11, kind: 'tipping-point', saved: 9_000, gained: 9_100 })).toEqual([
      'month',
      'level',
    ]);
    expect(reach({ month: 11, kind: 'consequence', text: 'Une suite.' })).toEqual(['month']);
  });
});

describe('getSounds : actions du joueur', () => {
  const investor = (units: number, costBasis: number, cash = 10_000) =>
    game({ cash, holdings: units > 0 ? { crypto: { units, costBasis } } : {} });

  it('garde le son marqué pour les ventes qui pèsent dans le patrimoine', () => {
    // 15 000 € de patrimoine : un gain ou une perte compte à partir de 1 500 €.
    expect(getSounds(investor(5, 2_000), investor(0, 0, 14_500))).toEqual(['gain']);
    expect(getSounds(investor(5, 4_000), investor(0, 0, 14_900))).toEqual(['coin']);
    expect(getSounds(investor(5, 5_100), investor(0, 0, 14_900))).toEqual([]);
    expect(getSounds(investor(5, 8_000), investor(0, 0, 14_900))).toEqual(['loss']);
  });

  it('salue discrètement une augmentation', () => {
    const { baseSalary } = game();
    expect(getSounds(game(), game({ baseSalary: baseSalary * 1.04 }))).toEqual(['coin']);
    expect(getSounds(game(), game({ careerHistory: { 'ask-raise': 10 } }))).toEqual([]);
  });

  it('ne dit rien pour un achat ou un versement', () => {
    expect(getSounds(game(), investor(1, 1_000, 9_000))).toEqual([]);
    expect(getSounds(game(), game({ cash: 9_000, savings: { 'regulated-savings': 1_000 } }))).toEqual(
      [],
    );
  });

  it('suit l’issue d’un événement', () => {
    const waiting = game({ pendingEventId: 'car-breakdown' });
    expect(getSounds(waiting, game({ cash: 8_500 }))).toEqual(['loss']);
    expect(getSounds(waiting, game({ cash: 9_900 }))).toEqual([]);
    expect(getSounds(waiting, game({ cash: 10_300 }))).toEqual(['coin']);
    expect(getSounds(waiting, game({ cash: 12_000 }))).toEqual(['gain']);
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
    expect(getSounds(before, later([{ ...lost, hotels: [] }]))).toEqual(['month']);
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

  it('annonce que la banque s’inquiète, puis se tait', () => {
    // Un découvert du groupe juste en dessous, puis juste au-dessus de ce que tolère la banque.
    const limit = getGroupOverdraftLimit(
      createTestGroup(),
      createNeutralContext(1, GAME_DATA.hotels),
    );
    const [calm, alarmed] = [{ cash: 100 - limit }, { cash: -100 - limit }];
    expect(getSounds(owner(calm, { journal: [] }), later([], alarmed))).toEqual(['month', 'alert']);
    expect(getSounds(owner(alarmed, { journal: [] }), later([], alarmed))).toEqual(['month']);
  });

  it('ne joue qu’une fois après une avance rapide de plusieurs mois', () => {
    const before = owner({}, { journal: [] });
    expect(getSounds(before, { ...later([]), month: 22 })).toEqual(['month']);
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
    const worth = getNetWorth(before);
    expect(getSounds(before, sell(0.12 * worth))).toEqual(['gain']);
    expect(getSounds(before, sell(0.02 * worth))).toEqual(['coin']);
    expect(getSounds(before, sell(-0.02 * worth))).toEqual([]);
    expect(getSounds(before, sell(-0.12 * worth))).toEqual(['loss']);
  });

  it('fête une remise obtenue, pas un refus ni un simple réglage', () => {
    const answered = (isAccepted: boolean) =>
      owner({ listings: [createTestListing({ negotiation: { discount: 0.05, isAccepted } })] });
    const before = owner({ listings: [createTestListing()] });
    expect(getSounds(before, answered(true))).toEqual(['coin']);
    expect(getSounds(before, answered(false))).toEqual([]);
    // La remise d'avant ne resonne pas à la décision suivante.
    expect(getSounds(answered(true), answered(true))).toEqual([]);
    expect(getSounds(owner(), owner({ cash: 150_000 }))).toEqual([]);
  });

  it('compte aussi la trésorerie du groupe dans l’issue d’un événement', () => {
    const waiting = owner({}, { pendingEventId: 'hotel-film', pendingEventHotelIds: ['hotel-1'] });
    expect(getSounds(waiting, owner({ cash: 205_000 }))).toEqual(['coin']);
    expect(getSounds(waiting, owner({ cash: 199_000 }))).toEqual([]);
  });
});

describe('getNotes', () => {
  const loudness = (name: Parameters<typeof getNotes>[0], month = 0) =>
    Math.max(...getNotes(name, month).map(({ volume }) => volume));

  it('change un peu la hauteur du son mensuel, jamais deux fois de suite la même', () => {
    const pitches = Array.from({ length: 25 }, (_, month) => getNotes('month', month)[0].frequency);
    pitches.slice(1).forEach((pitch, index) => expect(pitch).not.toBe(pitches[index]));
    expect(Math.max(...pitches) / Math.min(...pitches)).toBeLessThan(1.3);
    expect(pitches[24]).toBe(pitches[0]);
  });

  it('garde les deux sons ordinaires bien plus discrets que les autres', () => {
    const everyday = Math.max(loudness('month'), loudness('coin'));
    for (const name of ['gain', 'level', 'alert', 'loss'] as const) {
      expect(loudness(name), name).toBeGreaterThan(1.4 * everyday);
    }
    // Un son sans fin ou trop fort serait une erreur de saisie.
    for (const name of ['month', 'coin', 'gain', 'level', 'desk', 'alert', 'loss'] as const) {
      for (const { delay, duration, volume } of getNotes(name, 0)) {
        expect(delay + duration, name).toBeLessThan(1.3);
        expect(volume > 0 && volume < 0.5, name).toBe(true);
      }
    }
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
