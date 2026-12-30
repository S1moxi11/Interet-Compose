import type {
  EventChoice,
  EventChoiceResult,
  EventEffect,
  FollowUp,
  GameData,
  GameState,
  Hotel,
  LifeEvent,
  ScheduledEffect,
  ScheduledEvent,
} from '../types';
import {
  clampMorale,
  fail,
  getAge,
  getMarketGap,
  nameHotel,
  pickWeighted,
  remember,
  sum,
} from './common';
import { GAME_DATA, requireOnlyAsset } from './gameData';
import {
  applyHotelEffect,
  getGroupOverdraftLimit,
  getHotelContext,
  getNightValue,
} from './hotelGroup';
import { recordLifeCash } from './ledger';
import { createRandom, type RandomGenerator } from './market';

/** Un tirage par mois, donc un événement tous les cinq mois en moyenne, en plus des suites. */
const MONTHLY_EVENT_PROBABILITY = 0.2;

/** Une carte déjà vue retrouve peu à peu ses chances : la moitié au bout de ce nombre de mois. */
const FRESHNESS_HALF_LIFE = 60;

// ---------------------------------------------------------------------------
// Effets
// ---------------------------------------------------------------------------

/** Hôtels concernés par un événement et toujours dans le groupe. */
export const getEventHotels = (state: GameState, hotelIds: string[]): Hotel[] =>
  state.hotelGroup?.hotels.filter(({ id }) => hotelIds.includes(id)) ?? [];

/** Applique un effet dont les montants sont déjà ajustés à l'inflation. */
export function applyEffect(
  state: GameState,
  effect: EventEffect,
  memoryKind: 'choice' | 'consequence',
  hotelIds: string[],
  data: GameData,
): GameState {
  const hotels = getEventHotels(state, hotelIds);
  if (hotelIds.length > 0 && hotels.length === 0) {
    // L'hôtel a été vendu entre-temps : cette histoire n'est plus celle du joueur.
    return state;
  }
  const { hotelGroup, market, month } = state;
  const {
    cash = 0,
    morale = 0,
    salaryRate = 0,
    skillRate = 0,
    businessRate = 0,
    monthlyExpenses = 0,
    durationMonths,
  } = effect;
  const isLasting = durationMonths === undefined;
  // À plein temps, l'entreprise est le métier du joueur : ses revenus changent avec elle.
  const isFounder = state.workStatus === 'founder';
  const profitRate = businessRate + (isFounder && isLasting ? salaryRate : 0);
  const next = {
    ...(effect.memory
      ? remember(state, { kind: memoryKind, text: nameHotel(effect.memory, hotels) })
      : state),
    hotelGroup:
      hotelGroup && effect.hotel
        ? applyHotelEffect(
            hotelGroup,
            hotels,
            effect.hotel,
            month,
            getHotelContext(hotelGroup, market.priceLevel, data.hotels),
          )
        : hotelGroup,
    workStatus: effect.workStatus ?? state.workStatus,
    marketSalary: state.marketSalary * (1 + skillRate),
    businesses: profitRate
      ? state.businesses.map((business) => ({
          ...business,
          normalMonthlyProfit: business.normalMonthlyProfit * (1 + profitRate),
        }))
      : state.businesses,
    cash: state.cash + cash,
    morale: clampMorale(state.morale + morale),
  };

  if (isLasting) {
    next.baseSalary = state.baseSalary * (1 + salaryRate);
    next.baseExpenses = Math.max(0, state.baseExpenses + monthlyExpenses);
  } else {
    const lastMonth = month + durationMonths;
    next.modifiers = [...state.modifiers, { lastMonth, salaryRate, monthlyExpenses }];
  }
  return next;
}

/** Applique les effets immédiats et programme les autres, aux prix du jour. */
export function triggerEffects(
  state: GameState,
  effects: EventEffect[],
  hotelIds: string[],
  data: GameData,
): GameState {
  const { priceLevel } = state.market;
  return effects.reduce((current, { delayMonths = 0, ...rawEffect }) => {
    // Montants figés aux prix du jour : un prêt rendu dans un an l'est au même montant.
    const effect: EventEffect = {
      ...rawEffect,
      cash: (rawEffect.cash ?? 0) * priceLevel,
      monthlyExpenses: (rawEffect.monthlyExpenses ?? 0) * priceLevel,
    };
    if (delayMonths === 0) {
      return applyEffect(current, effect, 'choice', hotelIds, data);
    }
    const scheduled: ScheduledEffect = { dueMonth: state.month + delayMonths, effect };
    if (hotelIds.length > 0) {
      scheduled.hotelIds = hotelIds;
    }
    return { ...current, scheduledEffects: [...current.scheduledEffects, scheduled] };
  }, state);
}

// ---------------------------------------------------------------------------
// Événement du mois
// ---------------------------------------------------------------------------

interface DrawnEvent {
  event: LifeEvent;
  hotelIds: string[];
}

/** Hôtels qui reçoivent des clients en ce moment : eux seuls peuvent vivre un événement. */
const isBusy = ({ project }: Hotel): boolean => (project?.closedShare ?? 0) < 1;
const getBusyHotels = ({ hotelGroup }: GameState): Hotel[] =>
  hotelGroup?.hotels.filter(isBusy) ?? [];

/** Vrai si l'événement a un sens dans la situation actuelle du joueur. */
function fitsSituation({ conditions = {} }: LifeEvent, state: GameState): boolean {
  const {
    workStatus = state.workStatus,
    ownsBusiness = false,
    minMarketGap = -Infinity,
    minMonth = 0,
    minLevel = 1,
    minMorale = 0,
    maxMorale = 100,
    minAge = 0,
    maxAge = Infinity,
  } = conditions;
  const age = getAge(state.month, state.startAge);
  return (
    state.workStatus === workStatus &&
    (!ownsBusiness || state.businesses.length > 0) &&
    getMarketGap(state) >= minMarketGap &&
    state.month >= minMonth &&
    state.unlockedLevel >= minLevel &&
    state.morale >= minMorale &&
    state.morale <= maxMorale &&
    age >= minAge &&
    age <= maxAge
  );
}

function canBeDrawn(event: LifeEvent, state: GameState): boolean {
  const { weight, cooldownMonths = null, scope } = event;
  const lastSeen = state.eventHistory[event.id];
  const isCoolingDown =
    lastSeen !== undefined && (cooldownMonths === null || state.month - lastSeen < cooldownMonths);
  return (
    weight !== undefined &&
    !isCoolingDown &&
    (!scope || getBusyHotels(state).length > 0) &&
    fitsSituation(event, state)
  );
}

/** Chances d'une carte : une histoire encore inconnue passe devant celles qu'on a déjà vues. */
function getDrawWeight({ id, weight = 0 }: LifeEvent, { eventHistory, month }: GameState): number {
  const lastSeen = eventHistory[id];
  if (lastSeen === undefined) {
    return weight;
  }
  const elapsed = month - lastSeen;
  return (weight * elapsed) / (elapsed + FRESHNESS_HALF_LIFE);
}

/** Tire au sort l'événement du mois, avec les hôtels concernés s'il y en a. */
function drawEvent(
  state: GameState,
  data: GameData,
  random: RandomGenerator,
): DrawnEvent | null {
  if (random.next() >= MONTHLY_EVENT_PROBABILITY) {
    return null;
  }
  const eligible = data.events.filter((event) => canBeDrawn(event, state));
  // Jamais deux fois de suite la même carte, tant qu'une autre est possible.
  const latest = Math.max(...Object.values(state.eventHistory));
  const fresh = eligible.filter(({ id }) => state.eventHistory[id] !== latest);
  const cards = fresh.length > 0 ? fresh : eligible;
  if (cards.length === 0) {
    return null;
  }
  const event = pickWeighted(cards, (card) => getDrawWeight(card, state), random);
  const hotels = event.scope ? getBusyHotels(state) : [];
  const concerned = event.scope === 'hotel' ? [pickWeighted(hotels, () => 1, random)] : hotels;
  return { event, hotelIds: concerned.map(({ id }) => id) };
}

/**
 * Suite d'un ancien choix arrivée à échéance, une seule par mois. Une suite devenue impossible
 * (hôtel vendu, changement de métier…) est oubliée ; celle d'un hôtel en travaux attend sa réouverture.
 */
function takeDueStory(
  state: GameState,
  data: GameData,
): { story: DrawnEvent | null; scheduledEvents: ScheduledEvent[] } {
  let story: DrawnEvent | null = null;
  const scheduledEvents = state.scheduledEvents.filter(({ dueMonth, eventId, hotelIds }) => {
    if (dueMonth > state.month || story) {
      return true;
    }
    const event = data.events.find(({ id }) => id === eventId);
    const hotels = event?.scope === 'group' ? getBusyHotels(state) : getEventHotels(state, hotelIds);
    if (!event || !fitsSituation(event, state) || (event.scope && hotels.length === 0)) {
      return false;
    }
    if (event.scope && !hotels.some(isBusy)) {
      return true;
    }
    story = { event, hotelIds: hotels.map(({ id }) => id) };
    return false;
  });
  return { story, scheduledEvents };
}

/** Ouvre l'événement du mois, s'il y en a un : une suite attendue, sinon un tirage au sort. */
export function openMonthlyEvent(
  state: GameState,
  data: GameData,
  random: RandomGenerator,
): GameState {
  const { story, scheduledEvents } = takeDueStory(state, data);
  const drawn = story ?? drawEvent(state, data, random);
  if (!drawn) {
    return { ...state, scheduledEvents };
  }
  const { event, hotelIds } = drawn;
  return {
    ...state,
    scheduledEvents,
    pendingEventId: event.id,
    pendingEventHotelIds: hotelIds,
    eventHistory: { ...state.eventHistory, [event.id]: state.month },
  };
}

// ---------------------------------------------------------------------------
// Réponse du joueur
// ---------------------------------------------------------------------------

/** Dépense immédiate la plus lourde qu'un choix peut entraîner, dans l'unité de `getAmount`. */
function getWorstImmediateCost(
  choice: EventChoice,
  getAmount: (effect: EventEffect) => number,
): number {
  const costs = choice.outcomes.map(({ effects }) =>
    sum(effects.filter(({ delayMonths }) => !delayMonths).map((effect) => -getAmount(effect))),
  );
  return Math.max(0, ...costs);
}

/** Prix d'une nuit dans toutes les chambres des hôtels concernés par l'événement en attente. */
export function getEventNightValue(state: GameState, data: GameData = GAME_DATA): number {
  const { hotelGroup, market, pendingEventHotelIds } = state;
  return hotelGroup
    ? getNightValue(
        getEventHotels(state, pendingEventHotelIds),
        getHotelContext(hotelGroup, market.priceLevel, data.hotels),
      )
    : 0;
}

/** Vrai si le groupe peut payer ce choix sans dépasser son propre découvert autorisé. */
function canGroupAfford(choice: EventChoice, state: GameState, data: GameData): boolean {
  const { hotelGroup, market } = state;
  const nights = getWorstImmediateCost(choice, ({ hotel }) => hotel?.nights ?? 0);
  if (!hotelGroup || nights === 0) {
    return true;
  }
  const context = getHotelContext(hotelGroup, market.priceLevel, data.hotels);
  const cost = nights * getEventNightValue(state, data);
  return hotelGroup.cash - cost >= -getGroupOverdraftLimit(hotelGroup, context);
}

/**
 * Choix que le joueur, ou son groupe hôtelier, peut payer sans dépasser son découvert autorisé.
 * Si aucun n'est abordable, la dépense est subie : tous restent possibles.
 */
export function getAvailableChoices(
  state: GameState,
  data: GameData = GAME_DATA,
): EventChoice[] {
  const event = data.events.find(({ id }) => id === state.pendingEventId);
  if (!event) {
    return [];
  }
  const { overdraftLimit } = requireOnlyAsset(data, 'checking');
  const affordable = event.choices.filter((choice) => {
    const cost =
      getWorstImmediateCost(choice, ({ cash = 0 }) => cash) * state.market.priceLevel;
    return (
      (cost === 0 || state.cash - cost >= -overdraftLimit) && canGroupAfford(choice, state, data)
    );
  });
  return affordable.length > 0 ? affordable : event.choices;
}

/** Fixe la date d'une suite, tirée au sort entre ses deux bornes. */
const scheduleFollowUp = (
  { eventId, minMonths, maxMonths }: FollowUp,
  state: GameState,
  random: RandomGenerator,
): ScheduledEvent => ({
  dueMonth: state.month + minMonths + Math.floor(random.next() * (maxMonths - minMonths + 1)),
  eventId,
  hotelIds: state.pendingEventHotelIds,
});

/** Répond à l'événement en attente. Une dépense peut mettre le compte à découvert. */
export function chooseEventOption(
  state: GameState,
  choiceId: string,
  data: GameData = GAME_DATA,
): EventChoiceResult {
  if (state.status === 'bankrupt') {
    return fail('game-over');
  }
  const event = data.events.find(({ id }) => id === state.pendingEventId);
  if (!event) {
    return fail('no-event-pending');
  }
  const choice = event.choices.find(({ id }) => id === choiceId);
  if (!choice) {
    return fail('unknown-choice');
  }
  if (!getAvailableChoices(state, data).includes(choice)) {
    return fail('insufficient-funds');
  }

  const random = createRandom(state.randomStates.life);
  const outcome = pickWeighted(choice.outcomes, ({ probability }) => probability, random);
  const followUps = (outcome.followUps ?? []).map((followUp) =>
    scheduleFollowUp(followUp, state, random),
  );

  let next = triggerEffects(
    {
      ...state,
      pendingEventId: null,
      pendingEventHotelIds: [],
      scheduledEvents: [...state.scheduledEvents, ...followUps],
      randomStates: { ...state.randomStates, life: random.getState() },
    },
    outcome.effects,
    state.pendingEventHotelIds,
    data,
  );

  // Le choix a lieu à la fin du mois : son coût immédiat s'ajoute au bilan de ce mois.
  const immediateCash = next.cash - state.cash;
  next = { ...next, ledger: recordLifeCash(next.ledger, immediateCash) };
  if (next.lastReport) {
    next = {
      ...next,
      lastReport: {
        ...next.lastReport,
        eventCash: next.lastReport.eventCash + immediateCash,
        netCashFlow: next.lastReport.netCashFlow + immediateCash,
      },
    };
  }
  return { ok: true, state: next, outcome };
}
