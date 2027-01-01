import { describe, expect, it } from 'vitest';
import { advanceMonth, createInitialState, startBusiness } from '../src/core/engine';
import { chooseEventOption, getAvailableChoices } from '../src/core/events';
import { GAME_DATA } from '../src/core/gameData';
import type { EventOutcome, FollowUp, GameData, GameState, LifeEvent } from '../src/types';
import {
  createTestGroup,
  createTestHotel,
  PLAYER,
  quietData,
  quietDataWith,
  unwrap,
} from './fixtures';

/** Assez riche pour ne jamais faire faillite : seuls les événements comptent ici. */
const comfortable = { cash: 100_000, monthlyIncome: 6_000 };

const outcome = (overrides: Partial<EventOutcome> = {}): EventOutcome => ({
  probability: 1,
  text: 'Fait',
  effects: [],
  ...overrides,
});

/** Carte tirée au sort chaque mois possible, avec un seul choix. */
const card = (id: string, overrides: Partial<LifeEvent> = {}): LifeEvent => ({
  id,
  title: id,
  description: id,
  tone: 'routine',
  category: 'work',
  weight: 1,
  cooldownMonths: 1,
  choices: [{ id: 'yes', label: 'Oui', outcomes: [outcome()] }],
  ...overrides,
});

/** Suite d'un choix : jamais tirée au sort. */
const sequel = (id: string, overrides: Partial<LifeEvent> = {}): LifeEvent => {
  const { weight: _weight, cooldownMonths: _cooldown, ...event } = card(id, overrides);
  return event;
};

const leadsTo = (...followUps: FollowUp[]): Partial<LifeEvent> => ({
  choices: [{ id: 'yes', label: 'Oui', outcomes: [outcome({ followUps })] }],
});

const withEvents = (...events: LifeEvent[]): GameData => ({
  ...quietDataWith(comfortable),
  events,
});

const start = (data: GameData = withEvents(), overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialState(7, PLAYER, data),
  ...overrides,
});

const nextMonth = (state: GameState, data: GameData): GameState =>
  unwrap(advanceMonth(state, data)).state;

const answer = (state: GameState, data: GameData, choiceId = 'yes'): GameState =>
  unwrap(chooseEventOption(state, choiceId, data)).state;

/** Joue des mois en répondant à tout, et note chaque carte reçue avec son mois. */
function play(
  state: GameState,
  data: GameData,
  months: number,
  choose = (current: GameState) => getAvailableChoices(current, data)[0].id,
): { state: GameState; cards: { month: number; id: string }[] } {
  const cards: { month: number; id: string }[] = [];
  let current = state;
  for (let i = 0; i < months; i++) {
    current = nextMonth(current, data);
    if (current.pendingEventId) {
      cards.push({ month: current.month, id: current.pendingEventId });
      current = answer(current, data, choose(current));
    }
  }
  return { state: current, cards };
}

describe('suites d’un choix', () => {
  const story = withEvents(
    sequel('origin', leadsTo({ eventId: 'sequel', minMonths: 12, maxMonths: 60 })),
    sequel('sequel'),
  );

  it('programme la suite entre ses deux bornes, au hasard', () => {
    const delays = Array.from({ length: 300 }, (_, seed) => {
      const state = { ...createInitialState(seed, PLAYER, story), month: 5 };
      const { scheduledEvents } = answer({ ...state, pendingEventId: 'origin' }, story);
      expect(scheduledEvents).toHaveLength(1);
      expect(scheduledEvents[0]).toMatchObject({ eventId: 'sequel', hotelIds: [] });
      return scheduledEvents[0].dueMonth - 5;
    });
    expect(Math.min(...delays)).toBe(12);
    expect(Math.max(...delays)).toBe(60);
    expect(delays.every(Number.isInteger)).toBe(true);
  });

  it('fait arriver la suite le mois prévu, une seule fois', () => {
    const state = answer(start(story, { pendingEventId: 'origin' }), story);
    const [{ dueMonth }] = state.scheduledEvents;
    const { state: after, cards } = play(state, story, 120);
    expect(cards).toEqual([{ month: dueMonth, id: 'sequel' }]);
    expect(after.scheduledEvents).toEqual([]);
    expect(after.eventHistory).toMatchObject({ sequel: dueMonth });
  });

  it('ne propose qu’une carte par mois : les autres suites attendent leur tour', () => {
    const data = withEvents(card('daily'), sequel('a'), sequel('b'), sequel('c'));
    const scheduledEvents = ['a', 'b', 'c'].map((eventId) => ({
      dueMonth: 3,
      eventId,
      hotelIds: [],
    }));
    const { cards } = play(start(data, { scheduledEvents }), data, 5);
    expect(cards.filter(({ month }) => month >= 3)).toEqual([
      { month: 3, id: 'a' },
      { month: 4, id: 'b' },
      { month: 5, id: 'c' },
    ]);
  });

  it('peut se reprogrammer elle-même, sans attendre le délai du tirage au sort', () => {
    const data = withEvents(
      card('question', {
        cooldownMonths: null,
        ...leadsTo({ eventId: 'question', minMonths: 10, maxMonths: 10 }),
      }),
    );
    const asked = { pendingEventId: 'question', eventHistory: { question: 0 } };
    const state = answer(start(data, asked), data);
    expect(play(state, data, 35).cards.map(({ month }) => month)).toEqual([10, 20, 30]);
  });

  it('oublie une suite qui n’a plus de sens', () => {
    const data = withEvents(sequel('office-life', { conditions: { workStatus: 'employee' } }));
    const scheduledEvents = [
      { dueMonth: 1, eventId: 'office-life', hotelIds: [] },
      { dueMonth: 1, eventId: 'removed-from-the-game', hotelIds: [] },
    ];
    const after = nextMonth(start(data, { scheduledEvents, workStatus: 'freelance' }), data);
    expect(after.pendingEventId).toBeNull();
    expect(after.scheduledEvents).toEqual([]);
  });

  it('n’est jamais tirée au sort', () => {
    expect(play(start(story), story, 600).cards).toEqual([]);
  });

  describe('dans un hôtel', () => {
    const data = withEvents(
      sequel('visit', { scope: 'hotel', ...leadsTo({ eventId: 'closure', minMonths: 2, maxMonths: 2 }) }),
      sequel('closure', { scope: 'hotel' }),
      sequel('wages', { scope: 'group' }),
    );
    const [first, second] = ['hotel-1', 'hotel-2'].map((id) => createTestHotel({ id }));
    const withHotels = (hotels = [first, second]) =>
      start(data, { unlockedLevel: 5, hotelGroup: createTestGroup({ hotels }) });
    const planned = { dueMonth: 1, eventId: 'closure', hotelIds: ['hotel-2'] };

    it('concerne le même hôtel que le premier choix', () => {
      const state = answer(
        { ...withHotels(), pendingEventId: 'visit', pendingEventHotelIds: ['hotel-2'] },
        data,
      );
      const after = nextMonth(nextMonth(state, data), data);
      expect(after.pendingEventId).toBe('closure');
      expect(after.pendingEventHotelIds).toEqual(['hotel-2']);
    });

    it('est oubliée si l’hôtel a été vendu', () => {
      const after = nextMonth({ ...withHotels([first]), scheduledEvents: [planned] }, data);
      expect(after.pendingEventId).toBeNull();
      expect(after.scheduledEvents).toEqual([]);
    });

    it('attend la réouverture d’un hôtel en travaux', () => {
      const closed = createTestHotel({
        id: 'hotel-2',
        project: {
          work: { kind: 'upgrade', styleId: 'classic' },
          cost: 100_000,
          totalMonths: 3,
          monthsLeft: 3,
          closedShare: 1,
        },
      });
      let state: GameState = { ...withHotels([first, closed]), scheduledEvents: [planned] };
      const months: number[] = [];
      while (state.pendingEventId === null && state.month < 12) {
        state = nextMonth(state, data);
        months.push(state.month);
      }
      expect(state.pendingEventId).toBe('closure');
      expect(months.length).toBeGreaterThan(1);
      expect(state.hotelGroup!.hotels[1].project).toBeNull();
    });

    it('vise tous les hôtels ouverts du moment quand elle concerne le groupe', () => {
      const scheduledEvents = [{ dueMonth: 1, eventId: 'wages', hotelIds: ['hotel-1'] }];
      const after = nextMonth({ ...withHotels(), scheduledEvents }, data);
      expect(after.pendingEventHotelIds).toEqual(['hotel-1', 'hotel-2']);
    });
  });
});

describe('tirage au sort des événements', () => {
  it('ne montre jamais deux fois de suite la même carte si une autre est possible', () => {
    const data = withEvents(card('frequent', { weight: 50 }), card('rare', { weight: 1 }));
    const { cards } = play(start(data), data, 600);
    expect(cards.length).toBeGreaterThan(80);
    cards.slice(1).forEach(({ id }, index) => expect(id).not.toBe(cards[index].id));
  });

  it('répète une carte quand c’est la seule possible', () => {
    const data = withEvents(card('only'));
    expect(play(start(data), data, 120).cards.length).toBeGreaterThan(10);
  });

  it('respecte le délai entre deux apparitions, et l’unicité', () => {
    const data = withEvents(
      card('yearly', { cooldownMonths: 12 }),
      card('unique', { cooldownMonths: null, weight: 5 }),
    );
    const { cards } = play(start(data), data, 600);
    expect(cards.filter(({ id }) => id === 'unique')).toHaveLength(1);
    const months = cards.filter(({ id }) => id === 'yearly').map(({ month }) => month);
    expect(months.length).toBeGreaterThan(20);
    months.slice(1).forEach((month, index) => expect(month - months[index]).toBeGreaterThanOrEqual(12));
  });

  it('préfère une carte encore jamais vue à une carte récente', () => {
    const data = withEvents(card('known'), card('latest'), card('new'));
    const eventHistory = { known: 90, latest: 99 };
    const draws = Array.from({ length: 3_000 }, (_, seed) => {
      const state = { ...createInitialState(seed, PLAYER, data), month: 99, eventHistory };
      return nextMonth(state, data).pendingEventId;
    }).filter(Boolean);
    const share = draws.filter((id) => id === 'new').length / draws.length;
    // Dix mois après, une carte connue garde 10 / 70 de son poids : 1 / (1 + 1/7) = 87,5 %.
    expect(share).toBeGreaterThan(0.84);
    expect(share).toBeLessThan(0.91);
    expect(draws).not.toContain('latest');
  });

  it('garde leur place aux cartes d’hôtel, quel que soit le nombre de cartes de vie', () => {
    const measureShare = (lifeCards: number) => {
      const data = withEvents(
        card('visit', { scope: 'hotel' }),
        card('wages', { scope: 'group' }),
        ...Array.from({ length: lifeCards }, (_, index) => card(`life-${index}`)),
      );
      const hotelGroup = createTestGroup({ hotels: [createTestHotel()] });
      const draws = Array.from({ length: 4_000 }, (_, seed) => {
        const state = start(data, { ...createInitialState(seed, PLAYER, data), unlockedLevel: 5, hotelGroup });
        return nextMonth(state, data).pendingEventId;
      }).filter((id) => id !== null);
      return draws.filter((id) => !id.startsWith('life')).length / draws.length;
    };
    expect(measureShare(1)).toBeCloseTo(0.6, 1);
    expect(measureShare(60)).toBeCloseTo(0.6, 1);
    expect(measureShare(0)).toBe(1);
  }, 30_000);

  it('attend l’âge prévu', () => {
    const data = withEvents(card('adult', { conditions: { minAge: 30, maxAge: 32 } }));
    const { cards } = play(start(data, { startAge: 28 }), data, 120);
    expect(cards.length).toBeGreaterThan(2);
    // De 30 ans à la veille des 33 ans.
    expect(Math.min(...cards.map(({ month }) => month))).toBeGreaterThanOrEqual(24);
    expect(Math.max(...cards.map(({ month }) => month))).toBeLessThan(60);
  });
});

describe('cinquante ans avec les vraies cartes', () => {
  /** Une vie entière, avec des réponses variées mais toujours les mêmes d'un test à l'autre. */
  const live = (seed: number) => {
    const profile = GAME_DATA.profiles[seed % 3];
    const data = {
      ...GAME_DATA,
      profiles: [{ ...profile, cash: 200_000, monthlyIncome: 6_000 }],
    };
    const player = { ...PLAYER, profileId: profile.id };
    return play(createInitialState(seed, player, data), data, 600, (state) => {
      const choices = getAvailableChoices(state, data);
      return choices[(state.month + seed) % choices.length].id;
    });
  };
  const lives = Array.from({ length: 12 }, (_, seed) => live(seed));

  it('ne montre jamais la même carte coup sur coup', () => {
    // Une question que le joueur a lui-même remise à plus tard peut revenir, un an après.
    const canReturn = (id: string) =>
      GAME_DATA.events
        .find((event) => event.id === id)!
        .choices.some(({ outcomes }) =>
          outcomes.some(({ followUps = [] }) => followUps.some(({ eventId }) => eventId === id)),
        );
    for (const { cards } of lives) {
      cards.slice(1).forEach(({ id }, index) => {
        if (!canReturn(id)) {
          expect(id).not.toBe(cards[index].id);
        }
      });
    }
  });

  it('raconte des vies variées, avec de vraies suites', () => {
    const isSequel = (id: string) =>
      GAME_DATA.events.find((event) => event.id === id)!.weight === undefined;
    for (const { cards } of lives) {
      const seen = new Set(cards.map(({ id }) => id));
      expect(seen.size).toBeGreaterThanOrEqual(35);
      expect([...seen].filter(isSequel).length).toBeGreaterThanOrEqual(3);
      // Aucune carte n'envahit la partie.
      for (const id of seen) {
        expect(cards.filter((drawn) => drawn.id === id).length, id).toBeLessThanOrEqual(9);
      }
    }
  });
});

describe('effets sur le travail et l’entreprise', () => {
  const effects = {
    lasting: { salaryRate: 0.1, skillRate: 0.1 },
    temporary: { salaryRate: -0.4, durationMonths: 3 },
    trained: { skillRate: 0.06 },
    signed: { businessRate: 0.25 },
  };
  const data = withEvents(
    ...Object.entries(effects).map(([id, effect]) =>
      sequel(id, {
        choices: [{ id: 'yes', label: 'Oui', outcomes: [outcome({ effects: [effect] })] }],
      }),
    ),
  );
  const own = (commitment: 'side' | 'full-time') => {
    const state = start(data, { unlockedLevel: 4, cash: 200_000 });
    return unwrap(startBusiness(state, 'own-company', commitment, data)).state;
  };
  const after = (state: GameState, eventId: keyof typeof effects) =>
    answer({ ...state, pendingEventId: eventId }, data);
  const profit = (state: GameState) => state.businesses[0].normalMonthlyProfit;

  it('font monter le salaire et ce que vaut le travail du joueur', () => {
    const before = start(data);
    const raised = after(before, 'lasting');
    expect(raised.baseSalary).toBeCloseTo(before.baseSalary * 1.1, 8);
    expect(raised.marketSalary).toBeCloseTo(before.marketSalary * 1.1, 8);
    // Une formation ne change le salaire que le jour où le joueur le demande.
    const trained = after(before, 'trained');
    expect(trained.baseSalary).toBe(before.baseSalary);
    expect(trained.marketSalary).toBeCloseTo(before.marketSalary * 1.06, 8);
  });

  it('changent le bénéfice de l’entreprise, pour toujours', () => {
    const business = own('side');
    expect(profit(after(business, 'signed'))).toBeCloseTo(profit(business) * 1.25, 8);
    // À côté d'un travail, une hausse de salaire ne concerne pas l'entreprise.
    expect(profit(after(business, 'lasting'))).toBe(profit(business));
    expect(after(start(data), 'signed').businesses).toEqual([]);
  });

  it('passent par l’entreprise quand elle est le métier du joueur', () => {
    const founder = own('full-time');
    expect(profit(after(founder, 'lasting'))).toBeCloseTo(profit(founder) * 1.1, 8);
    const slowed = after(founder, 'temporary');
    expect(profit(slowed)).toBe(profit(founder));
    expect(slowed.modifiers).toEqual([{ lastMonth: 3, salaryRate: -0.4, monthlyExpenses: 0 }]);
  });

  it('rappelle au joueur un salaire en retard, et se tait dès qu’il est rattrapé', () => {
    const story = withEvents(card('pay-gap', { conditions: { minMarketGap: 0.12 } }));
    const paid = start(story);
    const at = (gap: number) => ({ ...paid, baseSalary: paid.baseSalary / (1 + gap) });
    // Un mois plus tard, l'expérience et les prix ont à peine bougé.
    expect(play(at(0.2), story, 24).cards.length).toBeGreaterThan(0);
    expect(play(at(0), story, 24).cards).toEqual([]);
    expect(play(at(-0.2), story, 24).cards).toEqual([]);
  });

  it('réserve les histoires d’entreprise à ceux qui en ont une', () => {
    const story = withEvents(card('big-order', { conditions: { ownsBusiness: true } }));
    expect(play(start(story, { unlockedLevel: 4 }), story, 60).cards).toEqual([]);
    const { state, cards } = play({ ...own('side'), market: start(story).market }, story, 60);
    expect(cards.length).toBeGreaterThan(0);
    // Si l'entreprise ferme en route, ses histoires s'arrêtent avec elle.
    const closing = state.journal.find(({ kind }) => kind === 'business-failed')?.month ?? 60;
    expect(cards.every(({ month }) => month <= closing)).toBe(true);
  });
});

describe('sans événement', () => {
  it('laisse passer le mois', () => {
    const after = nextMonth(start(quietData), quietData);
    expect(after.pendingEventId).toBeNull();
    expect(after.scheduledEvents).toEqual([]);
  });
});
