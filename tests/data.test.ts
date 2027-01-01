import { describe, expect, it } from 'vitest';
import { getFailureRisk } from '../src/core/business';
import { createInitialState } from '../src/core/engine';
import {
  calculateMonthlyTax,
  FLAT_TAX_RATE,
  MATURE_PEA_TAX_RATE,
} from '../src/core/finance';
import { GAME_DATA } from '../src/core/gameData';
import { areValidPolicies, PRICE_RANGE } from '../src/core/hotel';
import { getPlayerMetrics } from '../src/core/wealth';
import glossary from '../src/data/glossary.json';
import wealth from '../src/data/wealth.json';
import type { BusinessPlan, EventConditions, LifeEvent, WorkStatus } from '../src/types';
import { formatEuros, formatPercent } from '../src/ui/format';
import { expectCleanText, expectValidEffect, hasConsequence, ids, isRate } from './dataChecks';
import { PLAYER } from './fixtures';

// TypeScript ne vérifie pas le contenu des JSON : ces tests le font à sa place.

const { assets, events, profiles, goals, hotels, careers, retirement } = GAME_DATA;

describe('assets.json', () => {
  it('contient les dix actifs prévus, avec des identifiants uniques', () => {
    expect(ids(assets)).toEqual([
      'checking-account',
      'regulated-savings',
      'world-etf',
      'single-stock',
      'rental-apartment',
      'main-home',
      'equity-savings-plan',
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
    expect(idsAtLevel(3)).toEqual(['rental-apartment', 'main-home']);
    expect(idsAtLevel(4)).toEqual(['equity-savings-plan', 'crypto', 'own-company']);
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
        case 'home':
          // Son prix suit celui d'un autre logement, dont le cours est simulé.
          expect(assets.find(({ id }) => id === asset.priceAssetId)?.kind).toBe('realEstate');
          for (const rate of [
            asset.notaryFeeRate,
            asset.resaleFeeRate,
            asset.buyOutFeeRate,
            asset.loan.annualRate,
            asset.loan.minDownPaymentRate,
            asset.loan.maxDebtRatio,
          ]) {
            expect(rate > 0 && isRate(rate)).toBe(true);
          }
          break;
        case 'pea':
          expect(asset.depositCap).toBeGreaterThan(0);
          expect(Number.isInteger(asset.maturityMonths) && asset.maturityMonths > 0).toBe(true);
          break;
        case 'business':
          expect(asset.startupCost).toBeGreaterThan(0);
          expect(isRate(asset.saleFeeRate)).toBe(true);
          expect(asset.failureMorale).toBeLessThan(0);
          expect(Object.keys(asset.commitments)).toEqual(['side', 'full-time']);
          Object.values(asset.commitments).forEach(expectValidPlan);
      }
    }
  });

  it('ne met que des titres cotés dans le PEA', () => {
    const securities = assets.filter((asset) => asset.kind === 'security');
    expect(ids(securities.filter(({ isListed }) => isListed))).toEqual(['world-etf', 'single-stock']);
    expect(ids(securities.filter(({ isListed }) => !isListed))).toEqual(['crypto']);
  });

  it('oppose vraiment les deux façons d’entreprendre', () => {
    const company = assets.find((asset) => asset.kind === 'business')!;
    const { side, 'full-time': fullTime } = company.commitments;
    // À côté : un salaire presque entier, mais une petite activité et des soirées en moins.
    expect(side.launchSalaryShare).toBeLessThan(side.salaryShare);
    expect(side.salaryShare).toBe(1);
    expect(side.launchMorale).toBeLessThan(fullTime.launchMorale);
    // À plein temps : aucun salaire, un bénéfice bien plus haut et moins d'échecs.
    expect([fullTime.launchSalaryShare, fullTime.salaryShare]).toEqual([0, 0]);
    expect(fullTime.targetMonthlyProfit).toBeGreaterThan(2 * side.targetMonthlyProfit);
    expect(getFailureRisk(fullTime, 60)).toBeLessThan(getFailureRisk(side, 60));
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

describe('events.json et hotelEvents.json', () => {
  const followUps = events.flatMap(({ choices }) =>
    choices.flatMap(({ outcomes }) => outcomes.flatMap((outcome) => outcome.followUps ?? [])),
  );
  const getTexts = ({ title, description, choices }: LifeEvent): string[] => [
    title,
    description,
    ...choices.flatMap(({ label, outcomes }) => [
      label,
      ...outcomes.flatMap(({ text, effects }) => [
        text,
        ...effects.flatMap(({ memory }) => memory ?? []),
      ]),
    ]),
  ];

  it('contient plus de 150 événements de vie et plus de 50 d’hôtels, tous différents', () => {
    expect(events.filter(({ scope }) => !scope).length).toBeGreaterThan(150);
    expect(events.filter(({ scope }) => scope).length).toBeGreaterThan(50);
    expect(new Set(ids(events)).size).toBe(events.length);
  });

  it('garde les événements des anciennes versions, qu’une sauvegarde peut attendre', () => {
    expect(ids(events)).toEqual(
      expect.arrayContaining([
        ...['car-breakdown', 'salary-review', 'training', 'layoff', 'inheritance', 'burnout'],
        ...['housing-notice', 'energy-bills', 'friend-loan', 'miracle-investment'],
        ...['client-rates', 'lost-client', 'hotel-influencer', 'hotel-heatwave', 'hotel-strike'],
        ...['hotel-film', 'hotel-overbooking', 'hotel-leak', 'hotel-inspector', 'hotel-festival'],
        ...['hotel-bedbugs', 'hotel-idea', 'hotel-review', 'hotel-boiler', 'hotel-apprentices'],
        ...['hotel-regular', 'hotel-shutdown'],
      ]),
    );
  });

  it('relie de vraies histoires, dont beaucoup reviennent un à cinq ans plus tard', () => {
    for (const { eventId, minMonths, maxMonths } of followUps) {
      expect(ids(events)).toContain(eventId);
      expect(Number.isInteger(minMonths) && Number.isInteger(maxMonths), eventId).toBe(true);
      expect(minMonths, eventId).toBeGreaterThan(0);
      expect(maxMonths, eventId).toBeGreaterThanOrEqual(minMonths);
      expect(maxMonths, eventId).toBeLessThanOrEqual(180);
    }
    const slow = followUps.filter(({ minMonths, maxMonths }) => minMonths >= 12 && maxMonths <= 60);
    expect(new Set(slow.map(({ eventId }) => eventId)).size).toBeGreaterThanOrEqual(12);
  });

  it('donne une origine à chaque suite, dans le même monde qu’elle', () => {
    const { moves, family, carRules } = GAME_DATA.privateLife;
    // Une naissance, une location ou une démarche privée programme aussi ses propres cartes.
    const lifeStories = new Set([
      ...family.milestones.map(({ eventId }) => eventId),
      carRules.returnEventId,
      ...moves.flatMap(({ successes, failures }) =>
        [...successes, ...failures].flatMap(({ followUps = [] }) =>
          followUps.map(({ eventId }) => eventId),
        ),
      ),
    ]);
    for (const event of events.filter(({ weight }) => weight === undefined)) {
      const origins = events.filter(({ choices }) =>
        choices.some(({ outcomes }) =>
          outcomes.some((outcome) => outcome.followUps?.some(({ eventId }) => eventId === event.id)),
        ),
      );
      expect(origins.length > 0 || lifeStories.has(event.id), event.id).toBe(true);
      for (const origin of origins) {
        expect(origin.scope, event.id).toBe(event.scope);
      }
    }
  });

  it('distingue le quotidien, les occasions et les coups durs', () => {
    for (const { id, tone } of events) {
      expect(['routine', 'opportunity', 'crisis'], id).toContain(tone);
    }
    // Un piège garde l'air d'un événement ordinaire : c'est au joueur de le voir.
    const traps = ['miracle-investment', 'parcel-text', 'fake-banker', 'trading-course', 'betting'];
    for (const trap of [...traps, 'store-card', 'car-lease', 'hotel-fake-reviews']) {
      expect(events.find(({ id }) => id === trap)?.tone, trap).toBe('routine');
    }
  });

  it('soigne la typographie et la longueur des textes', () => {
    for (const event of events) {
      for (const text of getTexts(event)) {
        expectCleanText(text, event.id);
      }
      expect(event.title.length, event.id).toBeLessThanOrEqual(45);
      expect(event.description.length, event.id).toBeLessThanOrEqual(190);
      for (const { label } of event.choices) {
        expect(label.length, `${event.id} : ${label}`).toBeLessThanOrEqual(56);
      }
    }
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

  it('ne nomme un hôtel, la personne aimée ou un enfant que si la carte en parle', () => {
    for (const event of events) {
      const texts = getTexts(event);
      const isNamed = texts.some((text) => text.includes('{hotel}'));
      expect(isNamed && event.scope !== 'hotel', event.id).toBe(false);
      const { love, childAge } = event.conditions ?? {};
      const mentions = (token: string) => texts.some((text) => text.includes(token));
      const meetsSomeone = event.choices.some(({ outcomes }) =>
        outcomes.some(({ effects }) => effects.some(({ life }) => life?.love)),
      );
      if (mentions('{partner}')) {
        expect((love && !love.includes('single')) || meetsSomeone, event.id).toBe(true);
      }
      if (mentions('{child}')) {
        expect(childAge, event.id).toBeDefined();
      }
      // Aucune autre accolade : ce serait un texte à remplacer oublié.
      expect(texts.join(' ').replace(/\{(hotel|partner|child)\}/g, '')).not.toMatch(/[{}]/);
    }
  });

  it('réserve certaines histoires aux salariés, aux indépendants ou aux études', () => {
    const idsFor = (workStatus: string) =>
      ids(events.filter(({ conditions }) => conditions?.workStatus === workStatus));
    expect(idsFor('employee')).toEqual(expect.arrayContaining(['salary-review', 'layoff']));
    expect(idsFor('employee').length).toBeGreaterThanOrEqual(12);
    expect(idsFor('freelance')).toEqual(expect.arrayContaining(['client-rates', 'lost-client']));
    expect(idsFor('freelance').length).toBeGreaterThanOrEqual(10);
    expect(idsFor('student')).toEqual(['erasmus', 'exams']);
  });

  it('aide à rattraper un salaire en retard, quel que soit le choix', () => {
    const reminders = events.filter(({ conditions }) => conditions?.minMarketGap !== undefined);
    expect(reminders.map(({ conditions }) => conditions?.workStatus).sort()).toEqual([
      'employee',
      'employee',
      'employee',
      'freelance',
      'freelance',
      'freelance',
    ]);
    for (const { id, conditions, choices } of reminders) {
      const gap = conditions?.minMarketGap ?? 0;
      expect(gap, id).toBeGreaterThanOrEqual(0.1);
      // Une hausse ne dépasse guère le retard, et ne change pas ce que vaut le travail du joueur.
      const effects = choices.flatMap(({ outcomes }) => outcomes.flatMap((o) => o.effects));
      const raises = effects.map(({ salaryRate = 0 }) => salaryRate);
      expect(Math.max(...raises), id).toBeLessThanOrEqual(gap + 0.02);
      expect(Math.min(...raises), id).toBe(0);
      expect(effects.some(({ skillRate }) => skillRate), id).toBe(false);
    }
  });

  it('réserve les histoires d’entreprise à qui en dirige une', () => {
    for (const event of events) {
      const changesBusiness = event.choices.some(({ outcomes }) =>
        outcomes.some(({ effects }) => effects.some(({ businessRate }) => businessRate)),
      );
      if (changesBusiness) {
        expect(event.conditions?.ownsBusiness, event.id).toBe(true);
      }
    }
  });

  it('garde de quoi raconter chaque façon de vivre', () => {
    const count = (fits: (conditions: EventConditions) => unknown) =>
      events.filter(({ weight, conditions = {} }) => weight && fits(conditions)).length;
    expect(count(({ ownsBusiness }) => ownsBusiness)).toBeGreaterThanOrEqual(12);
    expect(count(({ lifestyleIds }) => lifestyleIds?.includes('lavish'))).toBeGreaterThanOrEqual(5);
    expect(count(({ lifestyleIds }) => lifestyleIds?.includes('frugal'))).toBeGreaterThanOrEqual(4);
    expect(count(({ love }) => love && !love.includes('single'))).toBeGreaterThanOrEqual(12);
    expect(count(({ love }) => love?.includes('single'))).toBeGreaterThanOrEqual(8);
    expect(count(({ childAge }) => childAge)).toBeGreaterThanOrEqual(9);
  });

  it.each(events.map((event) => [event.id, event] as const))('%s est valide', (_id, event) => {
    expect(event.title).not.toBe('');
    expect(event.description).not.toBe('');
    if (event.weight === undefined) {
      // Une suite n'est jamais tirée au sort : un délai n'aurait aucun effet.
      expect(event.cooldownMonths).toBeUndefined();
    } else {
      expect(event.weight).toBeGreaterThan(0);
      // Au moins trois ans avant de revoir la même carte ; un an pour l'épuisement.
      const { cooldownMonths } = event;
      expect(cooldownMonths).toBeDefined();
      expect(cooldownMonths ?? Infinity).toBeGreaterThanOrEqual(event.id === 'burnout' ? 12 : 36);
    }

    // Des variantes selon la vie du joueur peuvent s'ajouter : `coherence.test.ts` compte celles
    // qu'il voit vraiment.
    expect(event.choices.length).toBeGreaterThanOrEqual(2);
    expect(event.choices.filter(({ conditions }) => !conditions).length).toBeLessThanOrEqual(3);
    expect(new Set(ids(event.choices)).size).toBe(event.choices.length);

    for (const choice of event.choices) {
      const total = choice.outcomes.reduce((sum, { probability }) => sum + probability, 0);
      expect(total, choice.id).toBeCloseTo(1, 10);
      for (const outcome of choice.outcomes) {
        expect(outcome.text).not.toBe('');
        expect(outcome.effects.some(hasConsequence) || outcome.followUps, choice.id).toBeTruthy();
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
    // La fin des études change aussi de loyer : le joueur voit la hausse entière.
    const rent = (homeId: string) =>
      GAME_DATA.privateLife.homes.find(({ id }) => id === homeId)!.monthlyRent;
    const { monthlyExpenses = 0, life } = student.effects[0];
    const extraRent = rent(life!.home!.id) - rent(student.homeId);
    expect(student.malus.replace(/\s/g, ' ')).toContain(`+${monthlyExpenses + extraRent} €`);
    expect(student.bonus).toContain(`${student.effects[0].delayMonths! / 12} ans`);
    expect(student.effects[0].salaryRate).toBeGreaterThan(1);
    expect(firstJob.malus.replace(/\s/g, ' ')).toContain(
      `${firstJob.effects[0].monthlyExpenses} € par mois`,
    );
    expect(firstJob.malus).toContain(`${firstJob.effects[0].durationMonths! / 12} ans`);
    expect(freelance.bonus.replace(/\s/g, '')).toContain(`${freelance.cash}€`);
  });
});

describe('careers.json', () => {
  const { experience, chances, comeback, moves } = careers;

  it('garde des règles plausibles', () => {
    expect(experience.annualGrowth).toBeGreaterThan(0);
    expect(experience.annualGrowth).toBeLessThan(0.02);
    expect(chances.min).toBeGreaterThan(0);
    expect(chances.max).toBeLessThan(1);
    expect(chances.min).toBeLessThan(chances.max);
    expect(chances.phases.recession).toBeLessThan(0);
    expect(isRate(comeback.salaryShare) && isRate(comeback.searchIncomeShare)).toBe(true);
    expect(comeback.searchMonths).toBeGreaterThan(0);
  });

  it('propose des démarches à chaque métier dès la première année', () => {
    const movesFor = (status: WorkStatus) =>
      moves.filter(({ workStatuses }) => workStatuses.includes(status));
    expect(ids(movesFor('employee'))).toEqual(['ask-raise', 'change-job', 'train']);
    expect(ids(movesFor('freelance'))).toEqual(['raise-rates', 'bigger-clients', 'train']);
    expect(ids(movesFor('student'))).toEqual(['extra-shifts', 'tutoring']);
    expect(ids(movesFor('founder'))).toEqual(['train']);
    for (const { firstMonth, id } of moves) {
      expect(firstMonth, id).toBeLessThanOrEqual(12);
    }
  });

  it.each(moves.map((move) => [move.id, move] as const))('%s est valide', (_id, move) => {
    expect(move.chance).toBeGreaterThan(0);
    expect(move.chance).toBeLessThanOrEqual(1);
    expect(move.cooldownMonths).toBeGreaterThanOrEqual(8);
    for (const id of move.postpones ?? []) {
      expect(ids(moves)).toContain(id);
    }
    if (move.raise) {
      expect(move.raise.min).toBeGreaterThan(0);
      expect(move.raise.max).toBeGreaterThan(move.raise.min);
    }
    expect(move.failures.length > 0).toBe(move.chance < 1);
    for (const outcomes of [move.successes, move.failures].filter(({ length }) => length > 0)) {
      expect(outcomes.reduce((sum, { probability }) => sum + probability, 0)).toBeCloseTo(1, 10);
      for (const { text, effects, followUps } of outcomes) {
        expectCleanText(text, move.id);
        expect(followUps).toBeUndefined();
        effects.forEach(expectValidEffect);
      }
    }
    expect(move.name.length).toBeLessThanOrEqual(32);
    expect(move.description.length).toBeLessThanOrEqual(150);
  });
});

describe('retirement.json', () => {
  it('compare le joueur à un livret et un ETF qui existent', () => {
    const { age, minMonths, withdrawalRate, passive } = retirement;
    expect(age).toBe(65);
    expect(minMonths).toBeGreaterThanOrEqual(12);
    expect(withdrawalRate).toBe(0.04);
    expect(assets.find(({ id }) => id === passive.savingsAssetId)?.kind).toBe('savings');
    expect(assets.find(({ id }) => id === passive.securityAssetId)?.kind).toBe('security');
    expect(passive.reserveMonths).toBeGreaterThan(0);
  });
});

describe('wealth.json', () => {
  it('propose des réserves raisonnables, de la plus petite à la plus grande', () => {
    const { reserveChoices, defaultReserve, idleMonths } = wealth.autoInvest;
    expect(reserveChoices).toEqual([...new Set(reserveChoices)].sort((a, b) => a - b));
    expect(reserveChoices[0]).toBeGreaterThan(0);
    expect(reserveChoices).toContain(defaultReserve);
    // Un argent n'est « dormant » que s'il dépasse la plus grande réserve possible.
    expect(idleMonths).toBeGreaterThanOrEqual(Math.max(...reserveChoices));
  });
});

describe('glossary.json', () => {
  it('explique chaque notion en deux phrases au plus', () => {
    expect(Object.keys(glossary)).toEqual([
      'compound-interest',
      'regular-investing',
      'inflation',
      'savings-cap',
      'flat-tax',
      'capital-losses',
      'pea',
      'rental-vacancy',
      'leverage',
      'variable-rate',
      'four-percent-rule',
    ]);
    for (const [term, { title, text }] of Object.entries(glossary)) {
      expectCleanText(title, term);
      expectCleanText(text, term);
      expect(text.match(/[.!?](?=\s|$)/g)?.length, term).toBeLessThanOrEqual(2);
      expect(text.length, term).toBeLessThanOrEqual(200);
    }
  });

  it('donne les mêmes chiffres que le moteur', () => {
    const plain = (text: string) => text.replace(/\s/g, ' ');
    const expectText = (term: keyof typeof glossary, ...numbers: string[]) => {
      for (const number of numbers) {
        expect(plain(glossary[term].text), term).toContain(plain(number));
      }
    };
    const byKind = Object.fromEntries(assets.map((asset) => [asset.kind, asset]));
    const [flatTax, peaTax] = [FLAT_TAX_RATE, MATURE_PEA_TAX_RATE].map(formatPercent);
    expectText('flat-tax', flatTax);
    expectText('pea', flatTax, peaTax, 'cinq ans');
    expect(byKind.pea).toMatchObject({ maturityMonths: 5 * 12 });
    const savings = assets.find((asset) => asset.kind === 'savings');
    expectText('savings-cap', formatEuros(savings!.depositCap));
    expectText('rental-vacancy', 'trois semaines');
    const property = assets.find((asset) => asset.kind === 'realEstate');
    expect(Math.round(property!.vacancyRate * 52)).toBe(3);
    expectText('leverage', formatPercent(property!.loan.minDownPaymentRate));
    expectText('four-percent-rule', formatPercent(retirement.withdrawalRate));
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

function expectValidPlan(plan: BusinessPlan): void {
  expect(plan.name).not.toBe('');
  expect(plan.description).not.toBe('');
  expect(plan.targetMonthlyProfit).toBeGreaterThan(0);
  expect(plan.valuationMultiple).toBeGreaterThan(0);
  expect(plan.rampUpMonths).toBeGreaterThan(0);
  expect(plan.launchProfitRatio).toBeLessThan(0);
  for (const morale of [plan.launchMorale, plan.morale]) {
    // Assez haut pour ne pas condamner le joueur à l'épuisement.
    expect(morale).toBeGreaterThan(40);
    expect(morale).toBeLessThan(80);
  }
  for (const rate of [
    plan.launchValueRatio,
    plan.earlyStage.monthlyFailureRate,
    plan.matureStage.monthlyFailureRate,
  ]) {
    expect(isRate(rate)).toBe(true);
  }
}
