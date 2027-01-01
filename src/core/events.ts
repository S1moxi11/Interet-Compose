import type {
  EventChoice,
  EventChoiceResult,
  EventConditions,
  EventEffect,
  EventOutcome,
  FollowUp,
  GameData,
  GameState,
  Hotel,
  LifeEvent,
  Scene,
  ScheduledEffect,
  ScheduledEvent,
} from '../types';
import {
  clampMorale,
  fail,
  getAge,
  getMarketGap,
  nameHotel,
  namePeople,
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
import { applyLifeEffect, canBuyOut, getBuyOutCost } from './lifeEffects';
import { createRandom, type RandomGenerator } from './market';
import { fitsPlace, fitsPrivateLife, getConcernedChildren, getDailyFactor } from './privateLife';
import { getMonthlyExpenses } from './wealth';

/** Un tirage par mois, donc un événement tous les cinq mois en moyenne, en plus des suites. */
const MONTHLY_EVENT_PROBABILITY = 0.2;
/** Part des tirages réservée aux hôtels, dès que l'un d'eux est ouvert. */
const HOTEL_EVENT_SHARE = 0.6;

/** Une carte déjà vue retrouve peu à peu ses chances : la moitié au bout de ce nombre de mois. */
const FRESHNESS_HALF_LIFE = 60;

// ---------------------------------------------------------------------------
// Effets
// ---------------------------------------------------------------------------

/** Hôtels concernés par un événement et toujours dans le groupe. */
export const getEventHotels = (state: GameState, hotelIds: string[]): Hotel[] =>
  state.hotelGroup?.hotels.filter(({ id }) => hotelIds.includes(id)) ?? [];

/** Personne aimée dont parle une histoire : une nouvelle rencontre, ou celle qui vient de partir. */
const getStoryPartner = (before: GameState, after: GameState): string | null =>
  after.privateLife.partner ?? before.privateLife.partner;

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
  // La vie privée change d'abord : le souvenir peut citer le prénom d'une nouvelle rencontre.
  const lived = effect.life ? applyLifeEffect(state, effect.life, data) : state;
  const partner = getStoryPartner(state, lived);
  const next = {
    ...(effect.memory
      ? remember(lived, {
          kind: memoryKind,
          text: namePeople(nameHotel(effect.memory, hotels), { partner }),
        })
      : lived),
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
    cash: lived.cash + cash,
    morale: clampMorale(state.morale + morale),
  };

  if (isLasting) {
    next.baseSalary = state.baseSalary * (1 + salaryRate);
    // Le montant annoncé est exact, quels que soient le train de vie et le couple du joueur.
    next.baseExpenses = Math.max(
      0,
      state.baseExpenses + monthlyExpenses / getDailyFactor(lived, data),
    );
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
    if (effect.memory) {
      // Le souvenir parle de la personne d'aujourd'hui, même s'il s'écrit bien plus tard.
      effect.memory = namePeople(effect.memory, { partner: getStoryPartner(state, current) });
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
  /** Prénom de l'enfant dont parle la carte. */
  child?: string;
}

/** Hôtels qui reçoivent des clients en ce moment : eux seuls peuvent vivre un événement. */
const isBusy = ({ project }: Hotel): boolean => (project?.closedShare ?? 0) < 1;
const getBusyHotels = ({ hotelGroup }: GameState): Hotel[] =>
  hotelGroup?.hotels.filter(isBusy) ?? [];

/** Vrai si des conditions, d'un événement ou d'un choix, s'accordent avec la vie du joueur. */
export function fitsSituation(
  conditions: EventConditions,
  state: GameState,
  data: GameData = GAME_DATA,
  child?: string,
): boolean {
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
    age <= maxAge &&
    fitsPrivateLife(conditions, state, data, child)
  );
}

/** Choix qui ont un sens dans la vie du joueur, sans regarder encore ce qu'ils coûtent. */
export const getFittingChoices = (
  { choices }: LifeEvent,
  state: GameState,
  data: GameData = GAME_DATA,
  child = state.pendingEventChild ?? undefined,
): EventChoice[] =>
  choices.filter(
    ({ conditions, outcomes }) =>
      (!conditions || fitsSituation(conditions, state, data, child)) &&
      (canBuyOut(state, data) ||
        !outcomes.some(({ effects }) => effects.some(({ life }) => life?.buyOut))),
  );

/** Vrai si la carte raconte une histoire possible, avec au moins un choix à faire. */
const isPossible = (
  event: LifeEvent,
  state: GameState,
  data: GameData,
  child?: string,
): boolean =>
  fitsSituation(event.conditions ?? {}, state, data, child) &&
  getFittingChoices(event, state, data, child).length > 0;

/** Les cartes d'hôtel arrivent partout ; celles de la vie, là où se trouve le joueur. */
const isWithinReach = ({ scope, conditions = {} }: LifeEvent, state: GameState): boolean =>
  scope !== undefined || fitsPlace(conditions, state);

function canBeDrawn(event: LifeEvent, state: GameState, data: GameData): boolean {
  const { weight, cooldownMonths = null, scope } = event;
  const lastSeen = state.eventHistory[event.id];
  const isCoolingDown =
    lastSeen !== undefined && (cooldownMonths === null || state.month - lastSeen < cooldownMonths);
  return (
    weight !== undefined &&
    !isCoolingDown &&
    (!scope || getBusyHotels(state).length > 0) &&
    isWithinReach(event, state) &&
    isPossible(event, state, data)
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

/**
 * Choisit entre la vie et les hôtels, puis une carte : en écrire de nouvelles d'un côté ne rend pas
 * celles de l'autre plus rares.
 */
function pickCard(cards: LifeEvent[], state: GameState, random: RandomGenerator): LifeEvent {
  const hotelCards = cards.filter(({ scope }) => scope);
  const lifeCards = cards.filter(({ scope }) => !scope);
  let pool = cards;
  if (hotelCards.length > 0 && lifeCards.length > 0) {
    pool = random.next() < HOTEL_EVENT_SHARE ? hotelCards : lifeCards;
  }
  return pickWeighted(pool, (card) => getDrawWeight(card, state), random);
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
  const eligible = data.events.filter((event) => canBeDrawn(event, state, data));
  // Jamais deux fois de suite la même carte, tant qu'une autre est possible.
  const latest = Math.max(...Object.values(state.eventHistory));
  const fresh = eligible.filter(({ id }) => state.eventHistory[id] !== latest);
  const cards = fresh.length > 0 ? fresh : eligible;
  if (cards.length === 0) {
    return null;
  }
  const event = pickCard(cards, state, random);
  const hotels = event.scope ? getBusyHotels(state) : [];
  const concerned = event.scope === 'hotel' ? [pickWeighted(hotels, () => 1, random)] : hotels;
  const children = getConcernedChildren(event.conditions ?? {}, state);
  return {
    event,
    hotelIds: concerned.map(({ id }) => id),
    child: children.length > 1 ? pickWeighted(children, () => 1, random).firstName : children[0]?.firstName,
  };
}

/**
 * Suite d'un ancien choix arrivée à échéance, une seule par mois. Une suite devenue impossible
 * (hôtel vendu, séparation, changement de métier…) est oubliée. Celle d'un hôtel en travaux attend
 * sa réouverture, et celle de la maison, le retour du joueur.
 */
function takeDueStory(
  state: GameState,
  data: GameData,
): { story: DrawnEvent | null; scheduledEvents: ScheduledEvent[] } {
  let story: DrawnEvent | null = null;
  const scheduledEvents = state.scheduledEvents.filter(({ dueMonth, eventId, hotelIds, child }) => {
    if (dueMonth > state.month || story) {
      return true;
    }
    const event = data.events.find(({ id }) => id === eventId);
    const hotels = event?.scope === 'group' ? getBusyHotels(state) : getEventHotels(state, hotelIds);
    if (!event || !isPossible(event, state, data, child) || (event.scope && hotels.length === 0)) {
      return false;
    }
    if (!isWithinReach(event, state) || (event.scope && !hotels.some(isBusy))) {
      return true;
    }
    story = {
      event,
      hotelIds: hotels.map(({ id }) => id),
      child: child ?? getConcernedChildren(event.conditions ?? {}, state)[0]?.firstName,
    };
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
  const { event, hotelIds, child = null } = drawn;
  return {
    ...state,
    scheduledEvents,
    pendingEventId: event.id,
    pendingEventHotelIds: hotelIds,
    pendingEventChild: child,
    eventHistory: { ...state.eventHistory, [event.id]: state.month },
  };
}

// ---------------------------------------------------------------------------
// Réponse du joueur
// ---------------------------------------------------------------------------

/** Texte de la carte en attente, avec les noms de la partie : hôtel, personne aimée, enfant. */
export const tellEvent = (text: string, state: GameState): string =>
  namePeople(nameHotel(text, getEventHotels(state, state.pendingEventHotelIds)), {
    partner: state.privateLife.partner,
    child: state.pendingEventChild,
  });

/** Visuel d'une carte : celui de sa catégorie, sauf ce qu'elle remplace elle-même. */
export const getEventScene = (
  { category, scene }: Pick<LifeEvent, 'category' | 'scene'>,
  data: GameData = GAME_DATA,
): Scene => ({ ...data.scenes.categories[category], ...scene });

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
 * Choix qui ont un sens dans la vie du joueur, et que lui ou son groupe hôtelier peut payer sans
 * dépasser son découvert autorisé. Si aucun n'est abordable, la dépense est subie : ils restent
 * tous possibles.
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
  const choices = getFittingChoices(event, state, data);
  const affordable = choices.filter((choice) => {
    const cost = getWorstImmediateCost(
      choice,
      ({ cash = 0, life }) =>
        cash * state.market.priceLevel - (life?.buyOut ? getBuyOutCost(state, data).cost : 0),
    );
    return (
      (cost === 0 || state.cash - cost >= -overdraftLimit) && canGroupAfford(choice, state, data)
    );
  });
  return affordable.length > 0 ? affordable : choices;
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
  ...(state.pendingEventChild === null ? {} : { child: state.pendingEventChild }),
});

/** Donne à une issue et à ses souvenirs le prénom de l'enfant dont parle la carte. */
const nameChild = (outcome: EventOutcome, child: string | null): EventOutcome =>
  child === null
    ? outcome
    : {
        ...outcome,
        text: namePeople(outcome.text, { child }),
        effects: outcome.effects.map((effect) =>
          effect.memory ? { ...effect, memory: namePeople(effect.memory, { child }) } : effect,
        ),
      };

/** Applique une issue et programme ses suites. Son texte cite les prénoms de la partie. */
export function applyOutcome(
  state: GameState,
  drawn: EventOutcome,
  random: RandomGenerator,
  data: GameData,
): { state: GameState; outcome: EventOutcome } {
  const { pendingEventHotelIds, pendingEventChild } = state;
  const outcome = nameChild(drawn, pendingEventChild);
  const followUps = (outcome.followUps ?? []).map((followUp) =>
    scheduleFollowUp(followUp, state, random),
  );
  const next = triggerEffects(
    {
      ...state,
      pendingEventId: null,
      pendingEventHotelIds: [],
      pendingEventChild: null,
      scheduledEvents: [...state.scheduledEvents, ...followUps],
      randomStates: { ...state.randomStates, life: random.getState() },
    },
    outcome.effects,
    pendingEventHotelIds,
    data,
  );
  const partner = getStoryPartner(state, next);
  return { state: next, outcome: { ...outcome, text: namePeople(outcome.text, { partner }) } };
}

/** Argent qu'une issue donne ou prend tout de suite, hors achat ou vente du logement. */
export const getImmediateCash = ({ effects }: EventOutcome, { market }: GameState): number =>
  sum(effects.filter(({ delayMonths }) => !delayMonths).map(({ cash = 0 }) => cash)) *
  market.priceLevel;

/** Ce qu'une issue change aux comptes : le moteur l'applique, ventes et crédits compris. */
function measureEffects(state: GameState, effects: EventEffect[], data: GameData) {
  const after = triggerEffects(state, effects, state.pendingEventHotelIds, data);
  return {
    cash: after.cash - state.cash,
    groupCash: (after.hotelGroup?.cash ?? 0) - (state.hotelGroup?.cash ?? 0),
    monthlyExpenses: getMonthlyExpenses(after, data) - getMonthlyExpenses(state, data),
  };
}

/** Argent qu'une issue donne ou prend aussitôt au joueur et à son groupe hôtelier. */
export const getImmediateImpact = (
  state: GameState,
  { effects }: EventOutcome,
  data: GameData = GAME_DATA,
): { cash: number; groupCash: number } =>
  measureEffects(state, effects.filter(({ delayMonths }) => !delayMonths), data);

/** Dépenses de tous les mois qu'une issue ajoute (+) ou retire (−) pour de bon. */
export const getLastingExpenses = (
  state: GameState,
  { effects }: EventOutcome,
  data: GameData = GAME_DATA,
): number =>
  measureEffects(
    state,
    effects.filter(({ delayMonths, durationMonths }) => !delayMonths && durationMonths === undefined),
    data,
  ).monthlyExpenses;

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
  const choice = getFittingChoices(event, state, data).find(({ id }) => id === choiceId);
  if (!choice) {
    return fail('unknown-choice');
  }
  if (!getAvailableChoices(state, data).includes(choice)) {
    return fail('insufficient-funds');
  }

  const random = createRandom(state.randomStates.life);
  const drawn = pickWeighted(choice.outcomes, ({ probability }) => probability, random);
  const { state: answered, outcome } = applyOutcome(state, drawn, random, data);

  // Le choix a lieu à la fin du mois : son coût immédiat s'ajoute au bilan de ce mois.
  const immediateCash = getImmediateCash(outcome, state);
  let next = { ...answered, ledger: recordLifeCash(answered.ledger, immediateCash) };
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
