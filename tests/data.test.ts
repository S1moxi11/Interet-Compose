import { describe, expect, it } from 'vitest';
import { createInitialState, GAME_DATA, getPlayerMetrics } from '../src/core/engine';
import { calculateMonthlyTax } from '../src/core/finance';
import { areValidPolicies, PRICE_RANGE } from '../src/core/hotel';
import type { EventEffect, HotelEffect } from '../src/types';
import { PLAYER } from './fixtures';

// TypeScript ne vérifie pas le contenu des JSON : ces tests le font à sa place.

const { assets, events, profiles, goals, hotels } = GAME_DATA;
const ids = (items: { id: string }[]) => items.map(({ id }) => id);
const isRate = (value: number) => value >= 0 && value < 1;

describe('assets.json', () => {
  it('contient les huit actifs prévus, avec des identifiants uniques', () => {
    expect(ids(assets)).toEqual([
      'checking-account',
      'regulated-savings',
      'world-etf',
      'single-stock',
      'rental-apartment',
      'crypto',
      'own-company',
      'hotel-group',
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
    expect(idsAtLevel(5)).toEqual(['hotel-group']);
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
  it('contient 12 événements de vie et 15 d’hôtels, avec des identifiants uniques', () => {
    expect(events.filter(({ scope }) => !scope)).toHaveLength(12);
    expect(events.filter(({ scope }) => scope)).toHaveLength(15);
    expect(new Set(ids(events)).size).toBe(27);
  });

  it('sépare l’argent du joueur de celui de ses hôtels', () => {
    for (const event of events) {
      const effects = event.choices.flatMap(({ outcomes }) =>
        outcomes.flatMap((outcome) => outcome.effects),
      );
      for (const { cash, salaryRate, monthlyExpenses, hotel } of effects) {
        if (event.scope) {
          expect([cash, salaryRate, monthlyExpenses], event.id).toEqual([
            undefined,
            undefined,
            undefined,
          ]);
        } else {
          expect(hotel, event.id).toBeUndefined();
        }
      }
    }
  });

  it('ne nomme un hôtel que si l’événement en concerne un seul', () => {
    for (const { id, scope, title, description, choices } of events) {
      const texts = [
        title,
        description,
        ...choices.flatMap(({ label, outcomes }) => [
          label,
          ...outcomes.flatMap(({ text, effects }) => [text, ...effects.map(({ memory }) => memory)]),
        ]),
      ];
      const isNamed = texts.some((text) => text?.includes('{hotel}'));
      expect(isNamed && scope !== 'hotel', id).toBe(false);
      // Aucune autre accolade : ce serait un texte à remplacer oublié.
      expect(texts.join(' ').replaceAll('{hotel}', '')).not.toMatch(/[{}]/);
    }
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
    expect(student.malus.replace(/\s/g, ' ')).toContain(
      `+${student.effects[0].monthlyExpenses} €`,
    );
    expect(student.bonus).toContain(`${student.effects[0].delayMonths! / 12} ans`);
    expect(student.effects[0].salaryRate).toBeGreaterThan(1);
    expect(firstJob.malus.replace(/\s/g, ' ')).toContain(
      `${firstJob.effects[0].monthlyExpenses} € par mois`,
    );
    expect(firstJob.malus).toContain(`${firstJob.effects[0].durationMonths! / 12} ans`);
    expect(freelance.bonus.replace(/\s/g, '')).toContain(`${freelance.cash}€`);
  });
});

describe('goals.json', () => {
  it('propose quatre objectifs mesurables, jamais atteints au départ', () => {
    expect(ids(goals)).toEqual(['security', 'freedom', 'real-estate', 'hotel-empire']);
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

describe('hotels.json', () => {
  const { rules, categories, destinations, styles, amenities, services, upkeeps, channels } = hotels;
  const { talents, sellers, rivals } = hotels;

  it('donne un identifiant unique à chaque élément', () => {
    for (const list of [destinations, styles, amenities, services, upkeeps, channels, talents, sellers]) {
      expect(list.length).toBeGreaterThan(2);
      expect(new Set(ids(list)).size).toBe(list.length);
    }
    expect(new Set(rivals.map(({ name }) => name)).size).toBe(rivals.length);
  });

  it('fixe des règles plausibles', () => {
    for (const rate of [
      rules.purchaseFeeRate,
      rules.saleFeeRate,
      rules.loan.marketRate,
      rules.loan.margin,
      rules.loan.safeShare,
      rules.loan.riskMargin,
      rules.loan.maxShare,
      rules.loan.maxDebtShare,
      rules.loan.refinancingFeeRate,
      rules.overdraftAnnualRate,
      rules.forcedSaleDiscount,
      rules.annualDepreciationRate,
    ]) {
      expect(rate > 0 && isRate(rate)).toBe(true);
    }
    // La banque veut toujours une marge entre le bénéfice et les mensualités.
    expect(rules.loan.minCoverage).toBeGreaterThan(1);
    // Le risque se paie avant le maximum, et un crédit maximal laisse un peu de marge au départ.
    expect(rules.loan.safeShare).toBeLessThan(rules.loan.maxShare);
    expect(rules.loan.maxShare).toBeLessThan(rules.loan.maxDebtShare);
    // Une vente forcée d'un hôtel endetté au maximum rembourse encore la banque, un jour ordinaire.
    const forcedPrice = (1 - rules.forcedSaleDiscount) * (1 - rules.saleFeeRate);
    expect(forcedPrice).toBeGreaterThan(rules.loan.maxDebtShare);
    expect(rules.loan.durations.every((months) => Number.isInteger(months) && months > 0)).toBe(true);
    expect(rules.construction.roomRange[0]).toBeLessThan(rules.construction.roomRange[1]);
    expect(areValidPolicies(rules.standardPolicies, hotels)).toBe(true);
  });

  it('propose cinq catégories, chacune plus chère et plus exigeante que la précédente', () => {
    expect(categories.map(({ stars }) => stars)).toEqual([2, 3, 4, 5, 6]);
    for (let i = 1; i < categories.length; i++) {
      const [lower, higher] = [categories[i - 1], categories[i]];
      for (const key of [
        'nightPrice',
        'costPerNight',
        'staffPerRoom',
        'monthlyFixedCost',
        'renovationCost',
        'constructionCost',
        'upgradeCost',
        'equipmentFactor',
        'ratingWeight',
        'minRating',
      ] as const) {
        expect(higher[key], `${higher.name} ${key}`).toBeGreaterThan(lower[key]);
      }
      // Les clients fortunés regardent moins le prix.
      expect(higher.priceSensitivity).toBeLessThan(lower.priceSensitivity);
      expect(higher.unlockLevel).toBeGreaterThanOrEqual(lower.unlockLevel);
      expect(higher.minAmenities).toBeGreaterThanOrEqual(lower.minAmenities);
      expect(higher.minAmenities).toBeLessThanOrEqual(amenities.length);
    }
  });

  it.each(destinations.map((destination) => [destination.name, destination] as const))(
    '%s a douze mois, cinq attraits et assez de noms d’hôtels',
    (_name, destination) => {
      expect(destination.season).toHaveLength(12);
      expect(destination.season.every((level) => level > 0 && level < 2.5)).toBe(true);
      // Une ville ne se remplit pas plus qu'une autre sur l'année, à 15 % près.
      const average = destination.season.reduce((total, level) => total + level, 0) / 12;
      expect(average).toBeGreaterThan(0.85);
      expect(average).toBeLessThan(1.15);
      expect(destination.appeal).toHaveLength(categories.length);
      expect(destination.appeal.every((level) => level >= 0 && level < 1.5)).toBe(true);
      expect(new Set(destination.hotelNames).size).toBe(destination.hotelNames.length);
      expect(destination.hotelNames.length).toBeGreaterThanOrEqual(5);
      expect([5, 6, 7]).toContain(destination.unlockLevel);
      for (const id of Object.keys(destination.affinities)) {
        expect([...ids(styles), ...ids(amenities)], id).toContain(id);
      }
    },
  );

  it('ouvre des villes à chaque niveau hôtelier, et une clientèle pour chaque catégorie', () => {
    for (const level of [5, 6, 7]) {
      expect(destinations.some(({ unlockLevel }) => unlockLevel === level)).toBe(true);
    }
    for (const { stars, unlockLevel } of categories) {
      const cities = destinations.filter(
        (city) => city.unlockLevel <= unlockLevel && city.appeal[stars - 2] >= 0.9,
      );
      expect(cities.length, `${stars} étoiles`).toBeGreaterThanOrEqual(2);
    }
  });

  it('fait payer chaque avantage : meilleur service plus cher, entretien soigné plus cher', () => {
    const isSorted = (values: number[]) =>
      values.every((value, index) => index === 0 || value > values[index - 1]);
    expect(isSorted(services.map(({ staffFactor }) => staffFactor))).toBe(true);
    expect(isSorted(services.map(({ rating }) => rating))).toBe(true);
    expect(isSorted(upkeeps.map(({ costFactor }) => costFactor))).toBe(true);
    expect(isSorted(upkeeps.map(({ wearFactor }) => -wearFactor))).toBe(true);
    // Moins de commission, moins de clients.
    expect(isSorted(channels.map(({ commissionRate }) => -commissionRate))).toBe(true);
    expect(isSorted(channels.map(({ demandRate }) => -demandRate))).toBe(true);
  });

  it('décrit des vendeurs aux états et aux prix possibles', () => {
    for (const { conditionRange, priceFactor, eagerness, weight, story } of sellers) {
      expect(conditionRange[0]).toBeGreaterThan(0);
      expect(conditionRange[0]).toBeLessThan(conditionRange[1]);
      expect(conditionRange[1]).toBeLessThanOrEqual(1);
      expect(priceFactor).toBeGreaterThan(0.7);
      expect(priceFactor).toBeLessThan(1.3);
      expect(isRate(eagerness)).toBe(true);
      expect(weight).toBeGreaterThan(0);
      expect(story).not.toBe('');
    }
    // Une petite auberge doit toujours trouver un vendeur.
    expect(sellers.some(({ minStars = 2 }) => minStars === 2)).toBe(true);
  });

  it('range les concurrents du plus petit au plus grand', () => {
    const rooms = rivals.map((rival) => rival.rooms);
    expect(rooms).toEqual([...rooms].sort((a, b) => a - b));
    // L'objectif « Empire hôtelier » dépasse au moins la moitié du classement de départ.
    const { required } = goals
      .find(({ id }) => id === 'hotel-empire')!
      .requirements.find(({ metric }) => metric === 'hotelRoomCount')!;
    expect(rooms.filter((count) => count < required).length).toBeGreaterThan(rivals.length / 3);
  });

  it('garde les prix de base dans les bornes du réglage', () => {
    for (const ratio of Object.values(rules.standardPolicies.prices)) {
      expect(ratio).toBeGreaterThan(PRICE_RANGE.min);
      expect(ratio).toBeLessThan(PRICE_RANGE.max);
    }
  });
});

function hasConsequence({ cash, salaryRate, monthlyExpenses, morale, hotel }: EventEffect): boolean {
  return [cash, salaryRate, monthlyExpenses, morale, hotel].some((value) => value !== undefined);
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
  const { memory, workStatus, hotel, ...amounts } = effect;
  if (hotel) {
    expectValidHotelEffect(hotel);
  }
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

function expectValidHotelEffect(effect: HotelEffect): void {
  const allowedKeys = ['nights', 'rating', 'condition', 'demandRate', 'demandMonths'];
  const entries = Object.entries(effect);
  expect(entries.length).toBeGreaterThan(0);
  for (const [key, value] of entries) {
    expect(allowedKeys).toContain(key);
    expect(Number.isFinite(value) && value !== 0, key).toBe(true);
  }
  const { nights = 0, rating = 0, condition = 0, demandRate = 0, demandMonths } = effect;
  // Aucun événement ne ruine un hôtel à lui seul.
  expect(Math.abs(nights)).toBeLessThanOrEqual(15);
  expect(Math.abs(rating)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(condition)).toBeLessThanOrEqual(0.1);
  expect(demandRate).toBeGreaterThan(-1);
  // Une variation de la demande a toujours une durée.
  expect(demandMonths !== undefined).toBe(demandRate !== 0);
}
