import { describe, expect, it } from 'vitest';
import { createInitialState, GAME_DATA, getPlayerMetrics } from '../src/core/engine';
import { calculateMonthlyTax } from '../src/core/finance';
import type { EventEffect } from '../src/types';
import { PLAYER } from './fixtures';

// TypeScript ne vérifie pas le contenu des JSON : ces tests le font à sa place.

const { assets, events, profiles, goals } = GAME_DATA;
const ids = (items: { id: string }[]) => items.map(({ id }) => id);
const isRate = (value: number) => value >= 0 && value < 1;

describe('assets.json', () => {
  it('contient les sept actifs prévus, avec des identifiants uniques', () => {
    expect(ids(assets)).toEqual([
      'checking-account',
      'regulated-savings',
      'world-etf',
      'single-stock',
      'rental-apartment',
      'crypto',
      'own-company',
    ]);
    expect(new Set(ids(assets)).size).toBe(assets.length);
  });

  it('respecte les paliers de déblocage de CLAUDE.md', () => {
    const idsAtLevel = (level: number) =>
      ids(assets.filter(({ unlockLevel }) => unlockLevel === level));
    expect(idsAtLevel(1)).toEqual(['checking-account', 'regulated-savings']);
    expect(idsAtLevel(2)).toEqual(['world-etf', 'single-stock']);
    expect(idsAtLevel(3)).toEqual(['rental-apartment']);
    expect(idsAtLevel(4)).toEqual(['crypto', 'own-company']);
  });

  it('définit des taux et des montants plausibles', () => {
    for (const asset of assets) {
      expect(asset.name, asset.id).not.toBe('');
      switch (asset.kind) {
        case 'checking':
          expect(asset.overdraftLimit).toBeGreaterThan(0);
          expect(isRate(asset.overdraftAnnualRate)).toBe(true);
          break;
        case 'savings':
          expect(isRate(asset.annualRate)).toBe(true);
          expect(asset.depositCap).toBeGreaterThan(0);
          break;
        case 'security':
          expect(asset.initialPrice).toBeGreaterThan(0);
          expect(isRate(asset.annualVolatility)).toBe(true);
          expect(isRate(asset.transactionFeeRate)).toBe(true);
          break;
        case 'realEstate':
          expect(asset.initialPrice).toBeGreaterThan(0);
          expect(asset.monthlyRent).toBeGreaterThan(asset.monthlyCharges);
          for (const rate of [
            asset.notaryFeeRate,
            asset.resaleFeeRate,
            asset.vacancyRate,
            asset.loan.annualRate,
            asset.loan.minDownPaymentRate,
            asset.loan.maxDebtRatio,
          ]) {
            expect(isRate(rate)).toBe(true);
          }
          break;
        case 'business':
          expect(asset.startupCost).toBeGreaterThan(0);
          expect(asset.targetMonthlyProfit).toBeGreaterThan(0);
          expect(asset.valuationMultiple).toBeGreaterThan(0);
          expect(asset.rampUpMonths).toBeGreaterThan(0);
          expect(asset.launchProfitRatio).toBeLessThan(0);
          expect(asset.failureMorale).toBeLessThan(0);
          for (const rate of [
            asset.saleFeeRate,
            asset.launchValueRatio,
            asset.earlyStage.monthlyFailureRate,
            asset.matureStage.monthlyFailureRate,
          ]) {
            expect(isRate(rate)).toBe(true);
          }
      }
    }
  });

  it('classe les risques dans l’ordre : immobilier, ETF, action, crypto', () => {
    const volatility = (id: string) => {
      const asset = assets.find((candidate) => candidate.id === id);
      return asset && 'annualVolatility' in asset ? asset.annualVolatility : NaN;
    };
    expect(volatility('rental-apartment')).toBeLessThan(volatility('world-etf'));
    expect(volatility('world-etf')).toBeLessThan(volatility('single-stock'));
    expect(volatility('single-stock')).toBeLessThan(volatility('crypto'));
  });
});

describe('events.json', () => {
  it('contient 12 événements avec des identifiants uniques', () => {
    expect(events).toHaveLength(12);
    expect(new Set(ids(events)).size).toBe(12);
  });

  it('réserve l’entretien annuel et le licenciement aux salariés, et les clients aux indépendants', () => {
    const idsFor = (workStatus: string) =>
      ids(events.filter(({ conditions }) => conditions?.workStatus === workStatus));
    expect(idsFor('employee')).toEqual(['salary-review', 'layoff']);
    expect(idsFor('freelance')).toEqual(['client-rates', 'lost-client']);
  });

  it.each(events.map((event) => [event.id, event] as const))('%s est valide', (_id, event) => {
    expect(event.title).not.toBe('');
    expect(event.description).not.toBe('');
    expect(event.weight).toBeGreaterThan(0);
    if (event.cooldownMonths !== null) {
      expect(event.cooldownMonths).toBeGreaterThan(0);
    }

    expect(event.choices.length).toBeGreaterThanOrEqual(2);
    expect(event.choices.length).toBeLessThanOrEqual(3);
    expect(new Set(ids(event.choices)).size).toBe(event.choices.length);

    for (const choice of event.choices) {
      const total = choice.outcomes.reduce((sum, { probability }) => sum + probability, 0);
      expect(total, choice.id).toBeCloseTo(1, 10);
      for (const outcome of choice.outcomes) {
        expect(outcome.text).not.toBe('');
        expect(outcome.effects.some(hasConsequence), choice.id).toBe(true);
        outcome.effects.forEach(expectValidEffect);
      }
    }
  });
});

describe('profiles.json', () => {
  it('propose trois profils, un par situation professionnelle', () => {
    expect(ids(profiles)).toEqual(['student', 'first-job', 'freelance']);
    expect(profiles.map(({ workStatus }) => workStatus)).toEqual([
      'student',
      'employee',
      'freelance',
    ]);
  });

  it.each(profiles.map((profile) => [profile.id, profile] as const))(
    '%s est valide et peut épargner dès le premier mois',
    (_id, profile) => {
      for (const text of [profile.name, profile.description, profile.bonus, profile.malus]) {
        expect(text).not.toBe('');
      }
      expect(Number.isInteger(profile.age) && profile.age >= 18).toBe(true);
      expect(profile.cash).toBeGreaterThan(0);
      expect(profile.morale).toBeGreaterThan(35);
      expect(profile.morale).toBeLessThanOrEqual(100);
      profile.effects.forEach(expectValidEffect);

      const extraExpenses = profile.effects
        .filter(({ delayMonths }) => !delayMonths)
        .reduce((sum, { monthlyExpenses = 0 }) => sum + monthlyExpenses, 0);
      const tax = calculateMonthlyTax(profile.monthlyIncome, 0);
      expect(profile.monthlyIncome - tax).toBeGreaterThan(profile.monthlyExpenses + extraExpenses);
    },
  );

  it('annonce au joueur les vrais montants des bonus et malus', () => {
    const [student, firstJob, freelance] = profiles;
    expect(student.malus).toContain(`+${student.effects[0].monthlyExpenses} €`);
    expect(student.bonus).toContain(`${student.effects[0].delayMonths! / 12} ans`);
    expect(student.effects[0].salaryRate).toBeGreaterThan(1);
    expect(firstJob.malus).toContain(`${firstJob.effects[0].monthlyExpenses} € par mois`);
    expect(firstJob.malus).toContain(`${firstJob.effects[0].durationMonths! / 12} ans`);
    expect(freelance.bonus.replace(/\s/g, '')).toContain(`${freelance.cash}€`);
  });
});

describe('goals.json', () => {
  it('propose trois objectifs mesurables, jamais atteints au départ', () => {
    expect(ids(goals)).toEqual(['security', 'freedom', 'real-estate']);
    for (const goal of goals) {
      expect(goal.name).not.toBe('');
      expect(goal.description).not.toBe('');
      expect(goal.requirements.length).toBeGreaterThan(0);
      for (const profileId of ids(profiles)) {
        const state = createInitialState(1, { ...PLAYER, profileId, goalId: goal.id });
        const metrics = getPlayerMetrics(state);
        for (const { metric, required } of goal.requirements) {
          expect(metrics[metric], `${goal.id} ${metric}`).toBeLessThan(required);
        }
      }
    }
  });
});

function hasConsequence({ cash, salaryRate, monthlyExpenses, morale }: EventEffect): boolean {
  return [cash, salaryRate, monthlyExpenses, morale].some((value) => value !== undefined);
}

function expectValidEffect(effect: EventEffect): void {
  const allowedKeys = [
    'delayMonths',
    'durationMonths',
    'cash',
    'salaryRate',
    'monthlyExpenses',
    'morale',
  ];
  const { memory, workStatus, ...amounts } = effect;
  expect(memory).not.toBe('');
  expect([undefined, 'student', 'employee', 'freelance']).toContain(workStatus);
  for (const [key, value] of Object.entries(amounts)) {
    expect(allowedKeys).toContain(key);
    expect(Number.isFinite(value) && value !== 0, key).toBe(true);
  }
  for (const months of [effect.delayMonths, effect.durationMonths]) {
    if (months !== undefined) {
      expect(Number.isInteger(months) && months > 0).toBe(true);
    }
  }
  if (effect.salaryRate !== undefined) {
    // Un salaire peut doubler, mais jamais devenir négatif.
    expect(effect.salaryRate).toBeGreaterThan(-1);
    expect(effect.salaryRate).toBeLessThan(1.5);
  }
}
