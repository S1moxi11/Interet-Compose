import { describe, expect, it } from 'vitest';
import { getCareerOptions, makeCareerMove } from '../src/core/career';
import { getMonthlySalary } from '../src/core/work';
import { clamp, getMarketGap, getMarketSalary } from '../src/core/common';
import { advanceMonth, createInitialState } from '../src/core/engine';
import { GAME_DATA } from '../src/core/gameData';
import type { CareerMove, GameData, GameState } from '../src/types';
import { PLAYER, quietData, quietDataWith, refusal, unwrap } from './fixtures';

const { careers } = GAME_DATA;
const findMove = (id: string): CareerMove => careers.moves.find((move) => move.id === id)!;

const worker = (overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialState(123, PLAYER, quietData),
  cash: 10_000,
  month: 12,
  ...overrides,
});

const play = (state: GameState, months: number, data: GameData = quietData): GameState => {
  let current = state;
  for (let i = 0; i < months; i++) {
    current = unwrap(advanceMonth(current, data)).state;
  }
  return current;
};

/** Mêmes démarches, qui réussissent toujours (1) ou jamais (0). */
const withLuck = (chance: 0 | 1): GameData => ({
  ...quietData,
  careers: {
    ...careers,
    chances: { ...careers.chances, min: chance, max: chance },
    moves: careers.moves.map((move) => ({ ...move, chance })),
  },
});
const lucky = withLuck(1);
const unlucky = withLuck(0);

const getOption = (state: GameState, id: string) =>
  getCareerOptions(state).find(({ move }) => move.id === id)!;

describe('marché du travail', () => {
  it('ne donne aucun écart au départ, puis suit les prix quand le salaire reste fixe', () => {
    const state = createInitialState(123, PLAYER, quietData);
    expect(getMarketGap(state)).toBe(0);
    const later = play(state, 60);
    expect(later.baseSalary).toBe(1_800);
    expect(getMarketSalary(later)).toBeCloseTo(
      1_800 * later.market.priceLevel * (1 + careers.experience.annualGrowth) ** 5,
      6,
    );
    expect(getMarketGap(later)).toBeGreaterThan(0.08);
  });

  it('ne compte plus d’expérience après l’âge prévu, ni pendant les études', () => {
    const { untilAge } = careers.experience;
    const grow = (state: GameState) => play(state, 12).marketSalary / state.marketSalary;
    expect(grow(worker({ startAge: untilAge - 2 }))).toBeGreaterThan(1);
    expect(grow(worker({ startAge: untilAge }))).toBe(1);
    expect(grow(worker({ workStatus: 'student' }))).toBe(1);
  });

  it('reconnaît le diplôme de l’étudiant', () => {
    const student = createInitialState(1, { ...PLAYER, profileId: 'student' });
    const graduate = play(student, 24, { ...GAME_DATA, events: [] });
    expect(graduate.workStatus).toBe('employee');
    expect(graduate.marketSalary).toBeCloseTo(student.marketSalary * 2.05, 8);
    // Le diplôme vient d'être payé au prix du marché, à l'inflation des études près.
    expect(Math.abs(getMarketGap(graduate))).toBeLessThan(0.08);
  });

  it('ne divise jamais par zéro sans revenu', () => {
    expect(getMarketGap(worker({ baseSalary: 0 }))).toBe(0);
    expect(getOption(worker({ baseSalary: 0 }), 'ask-raise').raise).toBeGreaterThan(0);
  });
});

describe('démarches professionnelles', () => {
  it('dépendent du métier', () => {
    const idsFor = (workStatus: GameState['workStatus']) =>
      getCareerOptions(worker({ workStatus })).map(({ move }) => move.id);
    expect(idsFor('employee')).toEqual(['ask-raise', 'change-job', 'train']);
    expect(idsFor('freelance')).toEqual(['raise-rates', 'bigger-clients', 'train']);
    expect(idsFor('student')).toEqual(['extra-shifts', 'tutoring']);
    expect(idsFor('founder')).toEqual(['train']);
  });

  it('attendent les premiers mois, puis un délai entre deux tentatives', () => {
    const { firstMonth, cooldownMonths } = findMove('ask-raise');
    expect(getOption(worker({ month: 0 }), 'ask-raise').monthsLeft).toBe(firstMonth);
    expect(getOption(worker({ month: firstMonth }), 'ask-raise').monthsLeft).toBe(0);
    const tried = worker({ month: 20, careerHistory: { 'ask-raise': 20 } });
    expect(getOption(tried, 'ask-raise').monthsLeft).toBe(cooldownMonths);
    expect(makeCareerMove(tried, 'ask-raise')).toEqual(refusal('too-soon'));
    const rested = { ...tried, month: 20 + cooldownMonths };
    expect(getOption(rested, 'ask-raise').monthsLeft).toBe(0);
  });

  it('refusent une démarche impossible', () => {
    expect(makeCareerMove(worker(), 'raise-rates')).toEqual(refusal('unknown-option'));
    expect(makeCareerMove(worker(), 'inconnue')).toEqual(refusal('unknown-option'));
    expect(makeCareerMove(worker({ status: 'bankrupt' }), 'ask-raise')).toEqual(
      refusal('game-over'),
    );
    expect(makeCareerMove(worker({ cash: 1_599 }), 'train')).toEqual(refusal('insufficient-funds'));
  });

  it('restent possibles à découvert quand elles sont gratuites', () => {
    expect(makeCareerMove(worker({ cash: -10 }), 'ask-raise').ok).toBe(true);
    expect(makeCareerMove(worker({ cash: -10 }), 'train')).toEqual(refusal('insufficient-funds'));
  });

  it('ont plus de chances avec du retard et du moral, moins en récession', () => {
    const chance = (overrides: Partial<GameState>) =>
      getOption(worker({ morale: 60, ...overrides }), 'ask-raise').chance;
    const base = chance({});
    expect(chance({ baseSalary: 1_600 })).toBeGreaterThan(base);
    expect(chance({ baseSalary: 2_200 })).toBeLessThan(base);
    expect(chance({ morale: 80 })).toBeGreaterThan(base);
    const { market } = worker();
    expect(chance({ market: { ...market, phase: 'recession' } })).toBeLessThan(base);
    for (const extreme of [{ baseSalary: 1, morale: 100 }, { baseSalary: 1e6, morale: 0 }]) {
      expect(chance(extreme)).toBeGreaterThanOrEqual(careers.chances.min);
      expect(chance(extreme)).toBeLessThanOrEqual(careers.chances.max);
    }
  });

  it('annoncent la hausse que le joueur obtient vraiment', () => {
    const late = worker({ baseSalary: 1_700 });
    const { catchUp, bonus, min, max } = findMove('ask-raise').raise!;
    const { raise } = getOption(late, 'ask-raise');
    expect(raise).toBeCloseTo(clamp((1_800 / 1_700 - 1) * catchUp + bonus, min, max), 10);
    const after = unwrap(makeCareerMove(late, 'ask-raise', lucky)).state;
    expect(after.baseSalary).toBeCloseTo(1_700 * (1 + raise), 8);
    expect(getMonthlySalary(after)).toBe(after.baseSalary);
    // Une hausse ne rattrape jamais plus que son maximum, et vaut toujours la peine d'être demandée.
    expect(getOption(worker({ baseSalary: 900 }), 'ask-raise').raise).toBe(max);
    expect(getOption(worker({ baseSalary: 5_000 }), 'ask-raise').raise).toBe(min);
  });

  it('coûtent du moral en cas d’échec, sans toucher au salaire', () => {
    const before = worker({ morale: 60 });
    const { state, outcome } = unwrap(makeCareerMove(before, 'ask-raise', unlucky));
    expect(state.baseSalary).toBe(1_800);
    expect(state.morale).toBeLessThan(60);
    expect(state.careerHistory).toEqual({ 'ask-raise': 12 });
    expect(findMove('ask-raise').failures.map(({ text }) => text)).toContain(outcome.text);
  });

  it('repoussent la prochaine augmentation après un changement d’entreprise réussi', () => {
    const moved = unwrap(makeCareerMove(worker(), 'change-job', lucky)).state;
    expect(moved.careerHistory).toEqual({ 'change-job': 12, 'ask-raise': 12 });
    expect(moved.baseSalary).toBeGreaterThan(1_800);
    const stayed = unwrap(makeCareerMove(worker(), 'change-job', unlucky)).state;
    expect(stayed.careerHistory).toEqual({ 'change-job': 12 });
  });

  it('font payer une formation aux prix du jour, puis la reconnaissent plus tard', () => {
    const before = worker();
    before.market = { ...before.market, priceLevel: 1.5 };
    expect(getOption(before, 'train').cost).toBe(2_400);
    const { state, outcome } = unwrap(makeCareerMove(before, 'train', lucky));
    expect(state.cash).toBe(7_600);
    expect(outcome.effects[0]).toEqual({ cash: -1_600 });
    const [{ effect, dueMonth }] = state.scheduledEffects;
    const trained = play(state, dueMonth - state.month);
    const untrained = play({ ...state, scheduledEffects: [] }, dueMonth - state.month);
    expect(trained.marketSalary / untrained.marketSalary).toBeCloseTo(1 + effect.skillRate!, 10);
    // Le salaire, lui, ne bouge pas : il faut encore le demander.
    expect(trained.baseSalary).toBe(1_800);
    expect(getMarketGap(trained)).toBeGreaterThan(getMarketGap(untrained));
  });

  it('laissent un étudiant gagner un peu plus, un temps', () => {
    const student = worker({ workStatus: 'student', month: 1 });
    const busy = unwrap(makeCareerMove(student, 'extra-shifts')).state;
    expect(getMonthlySalary(busy)).toBeCloseTo(1_800 * 1.25, 8);
    expect(getMonthlySalary(play(busy, 4))).toBe(1_800);
  });

  it('donnent la même issue pour la même graine, sans changer le marché', () => {
    const before = worker();
    const [first, second] = [0, 1].map(() => unwrap(makeCareerMove(before, 'ask-raise')));
    expect(first).toEqual(second);
    expect(first.state.randomStates.life).not.toBe(before.randomStates.life);
    expect(first.state.randomStates.market).toBe(before.randomStates.market);
  });

  it('réussissent aussi souvent qu’annoncé', () => {
    const before = worker();
    const { chance } = getOption(before, 'ask-raise');
    const wins = Array.from({ length: 4_000 }, (_, life) =>
      unwrap(
        makeCareerMove(
          { ...before, randomStates: { ...before.randomStates, life: life * 7_919 } },
          'ask-raise',
        ),
      ).state,
    ).filter(({ baseSalary }) => baseSalary > 1_800).length;
    expect(Math.abs(wins / 4_000 - chance)).toBeLessThan(0.03);
  });
});

describe('salaire face à l’inflation', () => {
  /** Vingt ans de carrière, en demandant une augmentation ou un nouveau poste dès que possible. */
  const live = (seed: number, isActive: boolean): number => {
    const data = quietDataWith();
    let state = createInitialState(seed, PLAYER, data);
    for (let month = 0; month < 240; month++) {
      for (const { move, monthsLeft } of isActive ? getCareerOptions(state, data) : []) {
        if (move.raise && monthsLeft === 0 && state.cash > 0) {
          state = unwrap(makeCareerMove(state, move.id, data)).state;
        }
      }
      state = unwrap(advanceMonth({ ...state, cash: 5_000 }, data)).state;
    }
    return state.baseSalary / state.market.priceLevel;
  };
  const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
  const seeds = Array.from({ length: 40 }, (_, seed) => seed + 1);

  it('s’effrite sans rien faire, et progresse en le demandant', () => {
    const passive = median(seeds.map((seed) => live(seed, false)));
    const active = median(seeds.map((seed) => live(seed, true)));
    expect(passive).toBeLessThan(1_350);
    expect(active).toBeGreaterThan(1_800);
    expect(active).toBeLessThan(2_500);
  });
});
