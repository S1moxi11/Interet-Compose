import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeCareerMove } from '../src/core/career';
import {
  advanceMonth,
  createInitialState,
  sellBusiness,
  startBusiness,
} from '../src/core/engine';
import {
  chooseEventOption,
  getAvailableChoices,
  getEventScene,
  getFittingChoices,
  tellEvent,
} from '../src/core/events';
import { GAME_DATA } from '../src/core/gameData';
import {
  buyHome,
  buyItem,
  changeCar,
  chooseLifestyle,
  getPrivateMoves,
  giveUpCar,
  makePrivateMove,
  rentHome,
  sellHome,
  wearItem,
} from '../src/core/lifeActions';
import { createRandom, type RandomGenerator } from '../src/core/market';
import { depositToSavings } from '../src/core/savings';
import type { EventOutcome, GameState, LifeEvent, WardrobeSlot } from '../src/types';
import { EventModal, OutcomeModal } from '../src/ui/EventModal';
import { EventScene } from '../src/ui/scenes/EventScene';
import { chance, expectCleanNumbers, pick, PLAYER } from './fixtures';
import {
  agesOf,
  findContradiction,
  findFalseStories,
  getVisibleTexts,
  homeOf,
  isCouple,
} from './storyJudge';

// Des vies entières, jouées par quelqu'un qui touche à tout au hasard : le juge les relit toutes.

const LIVES = 200;
const MONTHS = 480;

const { events, privateLife, wardrobe, profiles } = GAME_DATA;
const lifeEvents = events.filter(({ scope }) => !scope);
const SLOTS: WardrobeSlot[] = ['outfit', 'coat', 'watch', 'accessory'];
const BREAK_UPS = ['separate', 'divorce', 'break-up'];
/** Une vie sur quatre reste sans attaches : elle seule peut tout quitter pour l'étranger. */
const ATTACHMENTS = ['meet', 'solo-child', 'adopt-dog'];
/** Une autre sur quatre a toujours une entreprise en route : elle en voit toutes les histoires. */
const TEMPERS = ['loner', 'founder', 'free', 'free'] as const;
type Temper = (typeof TEMPERS)[number];
const REFUSED = { ok: false } as const;

/** Une décision au hasard. Refusée, elle ne change rien. */
function actAtRandom(state: GameState, temper: Temper, random: RandomGenerator): GameState {
  const homes = privateLife.homes.map(({ id }) => id);
  const cars = privateLife.cars.map(({ id }) => id);
  const [business] = state.businesses;
  if (temper === 'founder' && !business) {
    const launch = startBusiness(state, 'own-company', pick(['side', 'full-time'] as const, random));
    if (launch.ok) {
      return launch.state;
    }
  }
  const purchase = () =>
    buyHome(state, pick([state.privateLife.home.homeId, ...homes], random), {
      downPayment: state.cash * pick([0.2, 0.4, 0.7], random),
      durationMonths: 240,
      isShared: isCouple(state) && chance(0.7, random),
    });
  const actions: (() => { ok: true; state: GameState } | { ok: false })[] = [
    purchase,
    purchase,
    purchase,
    () => rentHome(state, pick(homes, random)),
    () => (chance(0.2, random) ? sellHome(state) : REFUSED),
    () => changeCar(state, pick(cars, random), chance(0.5, random) ? 'buy' : 'lease'),
    () => (chance(0.3, random) ? giveUpCar(state) : REFUSED),
    () => chooseLifestyle(state, pick(privateLife.lifestyles, random).id),
    () => buyItem(state, pick(wardrobe.items, random).id),
    () => wearItem(state, pick(SLOTS, random), pick([null, ...state.character.ownedItemIds], random)),
    () => makeCareerMove(state, pick(['ask-raise', 'change-job', 'raise-rates', 'train'], random)),
    () => depositToSavings(state, 'regulated-savings', state.cash * 0.3),
    () =>
      chance(0.4, random)
        ? startBusiness(state, 'own-company', pick(['side', 'full-time'] as const, random))
        : REFUSED,
    () =>
      business && temper !== 'founder' && chance(0.1, random)
        ? sellBusiness(state, business.id)
        : REFUSED,
  ];
  const moves = getPrivateMoves(state).filter(
    ({ move: { id } }) =>
      !(temper === 'loner' && ATTACHMENTS.includes(id)) && (!BREAK_UPS.includes(id) || chance(0.08, random)),
  );
  const result =
    moves.length > 0 && chance(0.5, random)
      ? makePrivateMove(state, pick(moves, random).move.id)
      : pick(actions, random)();
  return result.ok ? result.state : state;
}

/**
 * Un coup de pouce contre la faillite : au hasard, on dépense vite tout, et une vie doit durer pour
 * qu'on en relise chaque âge. Une vie sur cinq s'en passe, et va au bout de ses dettes.
 */
const rescue = (state: GameState, seed: number): GameState =>
  seed % 5 === 0 || state.cash >= 2_000 ? state : { ...state, cash: state.cash + 40_000 };

/** Cartes déjà affichées : une seule fois suffit, dans la première vie qui les rencontre. */
const displayed = new Set<string>();

/** Affiche la carte puis son issue comme le joueur les verrait ; renvoie ce qui s'est mal écrit. */
function findDisplayProblem(
  event: LifeEvent,
  before: GameState,
  after: GameState,
  outcome: EventOutcome,
): string | undefined {
  if (displayed.has(event.id)) {
    return undefined;
  }
  displayed.add(event.id);
  const scene = getEventScene(event);
  const markup = [
    createElement(EventModal, { game: before, onPostpone: () => {} }),
    createElement(OutcomeModal, {
      resolved: { title: tellEvent(event.title, before), scene, outcome, before },
      game: after,
    }),
    createElement(EventScene, { scene, accent: 'neutral', mood: 'serene', game: before }),
  ].map((element) => renderToStaticMarkup(element));
  const problem = /.{0,40}(?:[{}]|NaN|undefined|Infinity).{0,40}/.exec(markup.join('\n'))?.[0];
  return problem && `${event.id} s'affiche mal : ${problem}`;
}

/** Joue une vie, et note tout ce qui ne tient pas debout. */
function liveRandomly(seed: number) {
  const random = createRandom(seed * 7_919 + 1);
  const player = { ...PLAYER, profileId: profiles[seed % profiles.length].id };
  let state = createInitialState(seed, player);
  // Un peu d'avance : toutes les vies possibles s'ouvrent, y compris les plus chères.
  state = { ...state, cash: state.cash + pick([0, 5_000, 60_000, 900_000], random) };
  const problems: string[] = [];
  const cards = new Set<string>();
  const note = (problem: string | null | undefined) => {
    if (problem) {
      problems.push(`partie ${seed}, mois ${state.month} : ${problem}`);
    }
  };
  const findToken = (texts: string[]) => texts.find((text) => /[{}]/.test(text));

  while (state.month < MONTHS && state.status === 'playing' && problems.length === 0) {
    const result = advanceMonth(state);
    if (!result.ok) {
      note(result.error);
      break;
    }
    state = rescue(result.state, seed);
    note(findContradiction(state));
    const event = events.find(({ id }) => id === state.pendingEventId);
    if (event) {
      cards.add(event.id);
      const choices = getFittingChoices(event, state);
      findFalseStories(event, choices, state).forEach(note);
      note(findToken(getVisibleTexts(event, choices).map((text) => tellEvent(text, state))));
      const answer = chooseEventOption(state, pick(getAvailableChoices(state), random).id);
      if (!answer.ok) {
        note(answer.error);
        break;
      }
      note(findToken([answer.outcome.text]));
      note(findDisplayProblem(event, state, answer.state, answer.outcome));
      state = answer.state;
      note(findContradiction(state));
    }
    for (let i = 0; i < 2 && chance(0.4, random); i++) {
      state = actAtRandom(state, TEMPERS[seed % TEMPERS.length], random);
      note(findContradiction(state));
    }
  }
  note(findToken(state.journal.flatMap((entry) => ('text' in entry ? entry.text : []))));
  expectCleanNumbers(state);
  return { problems, cards, state };
}

describe('cohérence de vies entières', () => {
  const lives = Array.from({ length: LIVES }, (_, seed) => liveRandomly(seed));

  it(`ne contredit jamais la vie du joueur, sur ${LIVES} vies de 40 ans jouées au hasard`, () => {
    expect(lives.flatMap(({ problems }) => problems)).toEqual([]);
  });

  it('ouvre des vies radicalement différentes', () => {
    const share = (matches: (state: GameState) => boolean) =>
      lives.filter(({ state }) => matches(state)).length / LIVES;
    expect(share(({ privateLife: { love } }) => love === 'married')).toBeGreaterThan(0.1);
    expect(share(({ privateLife: { love } }) => love === 'single')).toBeGreaterThan(0.1);
    expect(share((state) => agesOf(state).length === 0)).toBeGreaterThan(0.1);
    expect(share((state) => agesOf(state).length >= 2)).toBeGreaterThan(0.1);
    expect(share((state) => homeOf(state).building === 'house')).toBeGreaterThan(0.1);
    expect(share(({ privateLife: { car } }) => car === null)).toBeGreaterThan(0.1);
    expect(
      share(({ journal }) =>
        journal.some((entry) => entry.kind === 'purchase' && entry.assetId === 'main-home'),
      ),
    ).toBeGreaterThan(0.05);
  });

  it('finit par montrer presque toutes les cartes', () => {
    const seen = new Set(lives.flatMap(({ cards }) => [...cards]));
    const unseen = lifeEvents.filter(({ id }) => !seen.has(id)).map(({ id }) => id);
    expect(unseen.length, unseen.join(', ')).toBeLessThan(8);
  });
});
