import { describe, expect, it } from 'vitest';
import { createInitialState } from '../src/core/engine';
import { fitsSituation, getFittingChoices } from '../src/core/events';
import { GAME_DATA } from '../src/core/gameData';
import { getPrivateMoves } from '../src/core/lifeActions';
import { createRandom, type RandomGenerator } from '../src/core/market';
import { fitsPlace } from '../src/core/privateLife';
import type { Car, GameState, HomePurchase, LoveStatus, PrivateMove } from '../src/types';
import { chance, pick, PLAYER } from './fixtures';
import { findContradiction, findFalseStories, homeOf } from './storyJudge';

// Aucune carte ne doit contredire la vie du joueur : un juge indépendant relit chacune d'elles dans
// des milliers de situations tirées au sort. `lives.test.ts` fait de même au fil de vies entières.

const { events, privateLife, wardrobe } = GAME_DATA;
const lifeEvents = events.filter(({ scope }) => !scope);

const drawCar = (month: number, random: RandomGenerator): Car | null => {
  if (chance(0.35, random)) {
    return null;
  }
  const { id, price, leasePayment } = pick(privateLife.cars, random);
  const sinceMonth = month - Math.floor(random.next() * 80);
  const isLeased = chance(0.4, random);
  return {
    carId: id,
    sinceMonth,
    price: isLeased ? 0 : price,
    lease: isLeased ? { monthlyPayment: leasePayment, lastMonth: sinceMonth + 48 } : null,
  };
};

/** Une vie au hasard, à n'importe quel âge ; null si elle ne tient pas debout. */
function drawSituation(random: RandomGenerator): GameState | null {
  const month = 24 + Math.floor(random.next() * 480);
  const love = pick<LoveStatus>(['single', 'dating', 'cohabiting', 'married'], random);
  const home = pick(privateLife.homes, random);
  const isShared = chance(0.5, random);
  const purchase: HomePurchase | null =
    home.purchase && chance(0.45, random)
      ? { share: isShared ? 0.5 : 1, costBasis: 100_000, loan: null }
      : null;
  const childCount = chance(0.5, random) ? 0 : 1 + Math.floor(random.next() * 4);
  const outfit = pick(
    wardrobe.items.filter(({ slot }) => slot === 'outfit'),
    random,
  );
  const base = createInitialState(7, { ...PLAYER, profileId: 'first-job' });
  const state: GameState = {
    ...base,
    month,
    startAge: 20 + Math.floor(random.next() * 14),
    workStatus: pick(['student', 'employee', 'freelance', 'founder'] as const, random),
    marketSalary: base.marketSalary * pick([1, 1.4], random),
    businesses: chance(0.3, random)
      ? [
          {
            id: 'business-1',
            assetId: 'own-company',
            costBasis: 10_000,
            monthsActive: 40,
            normalMonthlyProfit: 1_000,
            commitment: 'side',
          },
        ]
      : [],
    unlockedLevel: pick([1, 2, 3, 4, 5, 6, 7] as const, random),
    morale: 20 + Math.floor(random.next() * 80),
    cash: 200_000,
    character: {
      ...base.character,
      ownedItemIds: [outfit.id],
      worn: { ...base.character.worn, outfit: outfit.id },
    },
    privateLife: {
      ...base.privateLife,
      love,
      loveSince: Math.max(0, month - Math.floor(random.next() * 160)),
      partner: love === 'single' ? null : 'Camille',
      children: ['Lou', 'Nour', 'Sasha', 'Robin'].slice(0, childCount).map((firstName) => ({
        firstName,
        birthMonth: month - Math.floor(random.next() * 34 * 12),
      })),
      expectedBirth: chance(0.12, random) ? month + 4 : null,
      home: { homeId: home.id, sinceMonth: 0, purchase },
      car: drawCar(month, random),
      dogSince: chance(0.3, random) ? month - 20 : null,
      lifestyleId: pick(privateLife.lifestyles, random).id,
      father: pick(['well', 'well', 'helped', 'hosted', 'gone'] as const, random),
      abroadUntil: chance(0.05, random) ? month + 6 : null,
    },
  };
  return findContradiction(state) === null ? state : null;
}

/** Une démarche se juge comme une carte : son nom, et tout ce qui peut en sortir. */
const toStory = ({ id, name, description, successes, failures }: PrivateMove) => ({
  story: { id, title: name, description },
  choices: [{ id: 'try', label: name, outcomes: [...successes, ...failures] }],
});

describe('cohérence des cartes', () => {
  const random = createRandom(2_027);
  const situations = Array.from({ length: 9_000 }, () => drawSituation(random)).filter(
    (state) => state !== null,
  );
  const seen = new Set<string>();
  const problems = new Set<string>();
  for (const state of situations) {
    for (const event of lifeEvents) {
      const { id, conditions = {} } = event;
      if (!fitsPlace(conditions, state) || !fitsSituation(conditions, state)) {
        continue;
      }
      seen.add(id);
      const choices = getFittingChoices(event, state);
      if (choices.length < 2 || choices.length > 3) {
        problems.add(`${id} : ${choices.map((choice) => choice.id)} en ${homeOf(state).id}`);
      }
      findFalseStories(event, choices, state).forEach((problem) => problems.add(problem));
    }
    for (const { move, isMissingRoom } of getPrivateMoves(state)) {
      seen.add(move.id);
      if (!isMissingRoom) {
        const { story, choices } = toStory(move);
        findFalseStories(story, choices, state).forEach((problem) => problems.add(problem));
      }
    }
  }

  it('fait rencontrer toutes les cartes et les démarches à des milliers de situations', () => {
    expect(situations.length).toBeGreaterThan(1_500);
    const stories = [...lifeEvents, ...privateLife.moves].map(({ id }) => id);
    expect(stories.filter((id) => !seen.has(id))).toEqual([]);
  });

  it('ne raconte jamais une vie qui n’est pas celle du joueur, avec deux ou trois choix', () => {
    expect([...problems]).toEqual([]);
  });

  it('loge toujours la plus grande famille possible', () => {
    const largest = Math.max(...privateLife.homes.map(({ capacity }) => capacity));
    // Le joueur, la personne aimée, tous les enfants et le grand-père.
    expect(largest).toBeGreaterThanOrEqual(3 + privateLife.family.maxChildren);
  });
});
