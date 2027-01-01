import { createCharacter } from '../core/character';
import { requireById, sum } from '../core/common';
import { getFittingChoices } from '../core/events';
import { GAME_DATA } from '../core/gameData';
import {
  createOldCar,
  createPrivateLife,
  fitsPlace,
  fitsPrivateLife,
  getDailyFactor,
  getExpenseBreakdown,
  getHomeError,
  getHomeModel,
  livesTogether,
} from '../core/privateLife';
import type {
  GameState,
  LoveStatus,
  Player,
  PrivateLife,
  ScheduledEffect,
  ScheduledEvent,
  TemporaryModifier,
} from '../types';

// Version 7 → 8 : vie privée, personnage et garde-robe. Une ancienne partie n'en disait rien, mais
// elle avait déjà vécu : ses cartes et ses souvenirs suffisent à reconstruire qui partage sa vie.

/** Une partie de la version 7, avant la vie privée. */
type OldGame = Omit<GameState, 'privateLife' | 'character' | 'pendingEventChild'>;

/** Début des souvenirs de la version 7. Figés : ils ne suivent pas les textes du jeu. */
const MEMORIES = {
  movedIn: 'Vous emménagez à deux',
  wedding: 'Mariage ',
  separation: 'Séparation. ',
  child: 'Un enfant arrive',
  dog: 'Un chien s’installe chez toi',
  countryside: 'Tu quittes la ville pour une maison au vert',
  backToTown: 'Fin du télétravail',
  hostedFather: 'Ton père s’installe chez toi',
  leaseOver: 'Fin de la location',
} as const;

/** Durées, en mois, des dépenses qui sont devenues de vraies personnes ou de vrais objets. */
const DOG_MONTHS = 120;
const CHILD_MONTHS = 216;
const PREGNANCY_MONTHS = 9;
const FLATSHARE_MONTHS = [48, 18];
/** Un enfant quitte la maison à 21 ans ; un chien vit un peu plus longtemps que ses dépenses. */
const LEAVING_HOME_MONTHS = 252;
const DOG_LIFE_MONTHS = DOG_MONTHS + 12;
/** Une histoire commencée depuis moins longtemps que cela est encore toute neuve. */
const DATING_MONTHS = 12;
/** « Attendre encore un peu » reprogrammait la carte dans ce délai quand l'histoire continuait. */
const SAME_LOVE_MONTHS = 20;

const CHILD_EVENTS = [
  ...['childcare', 'school-start', 'pocket-money'],
  ...['studies-ready', 'studies-rush', 'grandchild'],
];
/** Cartes en attente qui supposent une situation que l'histoire ne prouve pas. */
const PENDING_LOVE: Record<string, LoveStatus> = {
  'moving-in': 'dating',
  wedding: 'cohabiting',
  separation: 'cohabiting',
  'first-child': 'cohabiting',
};
/** Avant la création de personnage, toutes les parties commençaient avec ce métier. */
const FIRST_PROFILE_ID = 'first-job';
/** La seule voiture que les anciennes cartes connaissaient. */
const OLD_CAR_ID = 'city';
/** Cartes qui parlaient déjà d'une voiture. */
const CAR_EVENTS = ['car-breakdown', 'car-lease', 'lease-return'];

/** En dessous de cette somme par mois, le loyer supposé est trop cher : on en cherche un plus petit. */
const MIN_DAILY = 250;

/** Dernier mois où la partie garde ce souvenir ; undefined s'il n'est jamais arrivé. */
const findMemory = ({ journal }: OldGame, memory: keyof typeof MEMORIES): number | undefined =>
  journal.findLast((entry) => 'text' in entry && entry.text.startsWith(MEMORIES[memory]))?.month;

const findStory = ({ scheduledEvents }: OldGame, eventId: string): ScheduledEvent | undefined =>
  scheduledEvents.find((story) => story.eventId === eventId);

function rebuildLove(old: OldGame): Pick<PrivateLife, 'love' | 'loveSince'> {
  const { month, pendingEventId, eventHistory } = old;
  const movedIn = findMemory(old, 'movedIn');
  const separation = findMemory(old, 'separation') ?? -1;
  const wedding = findMemory(old, 'wedding') ?? -1;
  if (movedIn !== undefined && movedIn >= separation) {
    return wedding >= movedIn
      ? { love: 'married', loveSince: wedding }
      : { love: 'cohabiting', loveSince: movedIn };
  }
  const needed = PENDING_LOVE[pendingEventId ?? ''];
  if (needed) {
    return { love: needed, loveSince: Math.max(0, month - DATING_MONTHS) };
  }
  // Ni emménagés, ni séparés : la carte « Deux brosses à dents » parlait bien de quelqu'un.
  const asked = eventHistory['moving-in'];
  const nextTry = findStory(old, 'moving-in')?.dueMonth;
  const isStillTogether =
    asked !== undefined &&
    asked > separation &&
    (nextTry === undefined || nextTry - asked <= SAME_LOVE_MONTHS);
  return isStillTogether
    ? { love: 'dating', loveSince: Math.max(0, asked - DATING_MONTHS) }
    : { love: 'single', loveSince: 0 };
}

function rebuildFather(old: OldGame): PrivateLife['father'] {
  const { pendingEventId, eventHistory } = old;
  const isPending = (eventId: string) => pendingEventId === eventId;
  if (eventHistory['family-house'] !== undefined && !isPending('family-house')) {
    return 'gone';
  }
  if (eventHistory['parents-care'] === undefined || isPending('parents-care')) {
    return isPending('family-house') ? 'helped' : 'well';
  }
  return findMemory(old, 'hostedFather') === undefined ? 'helped' : 'hosted';
}

/** Voiture du joueur, et la mensualité de sa location, qui n'est plus une dépense passagère. */
function rebuildCar(
  old: OldGame,
  ownsCar: boolean,
): { car: PrivateLife['car']; payment?: TemporaryModifier } {
  const { month, pendingEventId, modifiers, market } = old;
  const { leaseMonths } = GAME_DATA.privateLife.carRules;
  const model = requireById(GAME_DATA.privateLife.cars, OLD_CAR_ID);
  const leaseEnd =
    pendingEventId === 'lease-return' ? month : findStory(old, 'lease-return')?.dueMonth;
  if (leaseEnd !== undefined) {
    const payment = modifiers.find(
      ({ lastMonth, monthlyExpenses }) => lastMonth === leaseEnd && monthlyExpenses > 0,
    );
    return {
      car: {
        carId: model.id,
        sinceMonth: leaseEnd - leaseMonths,
        price: 0,
        lease: {
          monthlyPayment: payment?.monthlyExpenses ?? model.leasePayment * market.priceLevel,
          lastMonth: leaseEnd,
        },
      },
      payment,
    };
  }
  const lastDrive = Math.max(-1, ...CAR_EVENTS.map((id) => old.eventHistory[id] ?? -1));
  const gaveUp = findMemory(old, 'leaseOver') ?? -1;
  const hasCar = lastDrive > gaveUp || (gaveUp < 0 && ownsCar);
  return { car: hasCar ? createOldCar(model.id) : null };
}

/** Prénom choisi à partir de la graine : la même partie donne toujours les mêmes personnes. */
const pickName = (names: string[], taken: (string | null | undefined)[], seed: number): string => {
  const free = names.filter((name) => !taken.includes(name));
  return free[seed % free.length];
};

/** Logements à essayer, du plus probable au moins cher. */
const HOMES_BY_STAGE = {
  student: ['student-room', 'flatshare', 'studio'],
  flatshare: ['flatshare'],
  studio: ['studio', 'flatshare'],
  apartment: ['apartment', 'studio', 'flatshare'],
  cottage: ['cottage'],
};

/** Reconstruit la vie privée d'une ancienne partie, sans changer un euro de ses dépenses. */
export function addPrivateLife(game: GameState): GameState {
  const { player: oldPlayer, ...old } = game as OldGame & { player: Player | null };
  const { month, randomStates, eventHistory, pendingEventId, workStatus } = old;
  const story: OldGame = { ...old, player: oldPlayer };
  const profile =
    GAME_DATA.profiles.find(({ id }) => id === oldPlayer?.profileId) ??
    requireById(GAME_DATA.profiles, FIRST_PROFILE_ID);
  const player: Player | null = oldPlayer && {
    firstName: oldPlayer.firstName,
    profileId: oldPlayer.profileId,
    goalId: oldPlayer.goalId,
  };
  const { couple, family } = GAME_DATA.privateLife;
  const seed = randomStates.market;

  const { love, loveSince } = rebuildLove(story);
  const partner = love === 'single' ? null : pickName(couple.names, [player?.firstName], seed);

  const childMonth = findMemory(story, 'child');
  const birthMonth = childMonth === undefined ? undefined : childMonth + PREGNANCY_MONTHS;
  const childName = pickName(family.names, [player?.firstName, partner], seed);
  const isBorn = birthMonth !== undefined && birthMonth <= month;

  const adopted = findMemory(story, 'dog');
  const dogSince = adopted !== undefined && month < adopted + DOG_MONTHS ? adopted : null;

  const movedOut = findMemory(story, 'countryside') ?? -1;
  const isInCountry =
    movedOut > (findMemory(story, 'backToTown') ?? -1) || pendingEventId === 'back-to-office';
  const { car, payment } = rebuildCar(story, isInCountry || profile.carId !== null);

  // Ces dépenses passagères sont maintenant celles d'un enfant, d'un chien, d'un loyer.
  const isCovered = ({ lastMonth, monthlyExpenses }: TemporaryModifier): boolean =>
    (childMonth !== undefined && lastMonth === childMonth + CHILD_MONTHS) ||
    (dogSince !== null && lastMonth === dogSince + DOG_MONTHS) ||
    (monthlyExpenses < 0 &&
      FLATSHARE_MONTHS.some((months) => lastMonth === eventHistory['housing-notice'] + months));
  const isFlatmate = old.modifiers.some(
    (modifier) => modifier.monthlyExpenses < 0 && isCovered(modifier),
  );
  const modifiers = old.modifiers.filter(
    (modifier) => modifier !== payment && !isCovered(modifier),
  );
  const totalExpenses =
    old.baseExpenses + sum(old.modifiers.map(({ monthlyExpenses }) => monthlyExpenses));

  const isAbroad =
    pendingEventId === 'montreal-return' || findStory(story, 'montreal-return') !== undefined;
  const canBeAbroad = isAbroad && partner === null && birthMonth === undefined && !dogSince;
  const base = createPrivateLife({ homeId: 'studio', carId: null });
  let next: GameState = {
    ...old,
    player,
    modifiers,
    privateLife: {
      ...base,
      love,
      loveSince,
      partner,
      children: isBorn ? [{ firstName: childName, birthMonth }] : [],
      expectedBirth: isBorn ? null : (birthMonth ?? null),
      car: isInCountry ? (car ?? createOldCar(OLD_CAR_ID)) : car,
      dogSince,
      father: rebuildFather(story),
      abroadUntil: canBeAbroad
        ? (findStory(story, 'montreal-return')?.dueMonth ?? month)
        : null,
    },
    character: createCharacter(null, profile.outfitId),
    pendingEventChild: isBorn && CHILD_EVENTS.includes(pendingEventId ?? '') ? childName : null,
    scheduledEvents: rebuildStories(story, { childName, birthMonth, dogSince, canBeAbroad }),
    retirementReport: old.retirementReport && { ...old.retirementReport, homeEquity: 0 },
  };

  const stage = isInCountry
    ? 'cottage'
    : workStatus === 'student'
      ? 'student'
      : isFlatmate
        ? 'flatshare'
        : profile.homeId === 'apartment' || livesTogether(next.privateLife)
          ? 'apartment'
          : 'studio';
  next = settleIn(next, HOMES_BY_STAGE[stage], totalExpenses);
  if (next.privateLife.home.homeId === 'student-room') {
    next = { ...next, scheduledEffects: next.scheduledEffects.map(replaceRent) };
  }
  if (isAbroad && !canBeAbroad) {
    // Une famille est restée ici : le retour se fait sans carte, avec la même expérience en plus.
    const dueMonth = findStory(story, 'montreal-return')?.dueMonth ?? month + 1;
    const effect = { salaryRate: 0.07, skillRate: 0.05, morale: 6 };
    next = { ...next, scheduledEffects: [...next.scheduledEffects, { dueMonth, effect }] };
  }
  return keepPendingEvent(next);
}

/** Installe le foyer dans un logement, et fait du reste de ses dépenses son quotidien. */
function settleIn(state: GameState, homeIds: string[], totalExpenses: number): GameState {
  const settle = (homeId: string): GameState => {
    const { privateLife } = state;
    const housed: GameState = {
      ...state,
      baseExpenses: 0,
      privateLife: { ...privateLife, home: { ...privateLife.home, homeId } },
    };
    const known = sum(Object.values(getExpenseBreakdown(housed)));
    return {
      ...housed,
      baseExpenses: Math.max(0, (totalExpenses - known) / getDailyFactor(housed)),
    };
  };
  const suitable = [...homeIds, ...GAME_DATA.privateLife.homes.map(({ id }) => id)].filter(
    (homeId) => getHomeError(state, homeId, GAME_DATA, true) === null,
  );
  const candidates = suitable.map(settle);
  return (
    candidates.find(
      ({ baseExpenses, market }) => baseExpenses >= MIN_DAILY * market.priceLevel,
    ) ?? candidates.reduce((a, b) => (b.baseExpenses > a.baseExpenses ? b : a))
  );
}

interface RebuiltFamily {
  childName: string;
  birthMonth: number | undefined;
  dogSince: number | null;
  canBeAbroad: boolean;
}

/** Suites attendues : celles d'un enfant portent son prénom, et ce qui manquait est ajouté. */
function rebuildStories(
  old: OldGame,
  { childName, birthMonth, dogSince, canBeAbroad }: RebuiltFamily,
): ScheduledEvent[] {
  const isBorn = birthMonth !== undefined && birthMonth <= old.month;
  const stories = old.scheduledEvents
    .filter(({ eventId }) => eventId !== 'montreal-return' || canBeAbroad)
    // Un enfant à naître programmera lui-même ses premières cartes.
    .filter(({ eventId }) => isBorn || !CHILD_EVENTS.includes(eventId))
    .map((story) =>
      CHILD_EVENTS.includes(story.eventId) ? { ...story, child: childName } : story,
    );
  const add = (eventId: string, dueMonth: number, child?: string) => {
    if (dueMonth > old.month) {
      stories.push({ dueMonth, eventId, hotelIds: [], ...(child ? { child } : {}) });
    }
  };
  if (isBorn) {
    add('empty-nest', birthMonth + LEAVING_HOME_MONTHS, childName);
  }
  if (dogSince !== null) {
    add('dog-farewell', dogSince + DOG_LIFE_MONTHS);
  }
  return stories;
}

/** Fin des études : le loyer du studio remplace une partie de la hausse des dépenses. */
function replaceRent(scheduled: ScheduledEffect): ScheduledEffect {
  const { effect } = scheduled;
  const { workStatus, monthlyExpenses = 0 } = effect;
  const extraRent = getHomeModel('studio').monthlyRent - getHomeModel('student-room').monthlyRent;
  return workStatus === 'employee' && monthlyExpenses > extraRent
    ? {
        ...scheduled,
        effect: {
          ...effect,
          monthlyExpenses: monthlyExpenses - extraRent,
          life: { home: { id: 'studio', onlyFrom: 'student-room' } },
        },
      }
    : scheduled;
}

/** Garde la carte en attente si elle raconte encore la vie du joueur ; sinon, elle s'efface. */
function keepPendingEvent(state: GameState): GameState {
  const event = GAME_DATA.events.find(({ id }) => id === state.pendingEventId);
  if (!event || event.scope) {
    return state;
  }
  const { conditions = {} } = event;
  const child = state.pendingEventChild ?? undefined;
  const isTrue =
    fitsPlace(conditions, state) &&
    fitsPrivateLife(conditions, state, GAME_DATA, child) &&
    getFittingChoices(event, state).length > 1;
  return isTrue ? state : { ...state, pendingEventId: null, pendingEventChild: null };
}
