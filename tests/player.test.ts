import { describe, expect, it } from 'vitest';
import { getMonthlySalary } from '../src/core/work';
import {
  advanceMonth,
  buyProperty,
  createInitialState,
  getLifeGoal,
  MAX_FIRST_NAME_LENGTH,
  normalizeFirstName,
} from '../src/core/engine';
import { calculateMonthlyTax } from '../src/core/finance';
import { GAME_DATA } from '../src/core/gameData';
import { getMonthlyExpenses, getNetWorth, getPlayerMetrics } from '../src/core/wealth';
import type { ActionResult, GameData, GameState, StartingProfile } from '../src/types';
import { PLAYER, quietDataWith } from './fixtures';

const FLAT = 'rental-apartment';
/** Vrais profils du jeu, sans événement aléatoire. */
const calmGame: GameData = { ...GAME_DATA, events: [] };

const begin = (profileId: string, seed = 1, data = calmGame): GameState =>
  createInitialState(seed, { ...PLAYER, profileId }, data);

const unwrap = (result: ActionResult): GameState => {
  if (!result.ok) {
    throw new Error(`Unexpected failure: ${result.error}`);
  }
  return result.state;
};

const play = (state: GameState, months: number, data = calmGame): GameState => {
  let current = state;
  for (let i = 0; i < months; i++) {
    current = unwrap(advanceMonth(current, data));
  }
  return current;
};

describe('normalizeFirstName', () => {
  it('retire les espaces superflus, met une majuscule et limite la longueur', () => {
    expect(normalizeFirstName('  Anna   Lou ')).toBe('Anna Lou');
    expect(normalizeFirstName('élodie')).toBe('Élodie');
    expect(normalizeFirstName('Jean-Zoé')).toBe('Jean-Zoé');
    expect(normalizeFirstName('a'.repeat(50))).toHaveLength(MAX_FIRST_NAME_LENGTH);
    expect(normalizeFirstName(`${'a'.repeat(MAX_FIRST_NAME_LENGTH - 1)} b`)).toBe(
      `A${'a'.repeat(MAX_FIRST_NAME_LENGTH - 2)}`,
    );
  });

  it('renvoie un texte vide quand rien n’est utilisable', () => {
    expect(normalizeFirstName('')).toBe('');
    expect(normalizeFirstName(' \t\n ')).toBe('');
  });
});

describe('création du personnage', () => {
  it.each(GAME_DATA.profiles.map((profile) => [profile.id, profile] as const))(
    '%s fixe le capital, les revenus, les dépenses, le moral et l’âge',
    (id, profile) => {
      const state = begin(id);
      const { appearance, ...player } = PLAYER;
      expect(state).toMatchObject({
        player: { ...player, profileId: id },
        character: { appearance, worn: { outfit: profile.outfitId } },
        startAge: profile.age,
        workStatus: profile.workStatus,
        cash: profile.cash,
        baseSalary: profile.monthlyIncome,
        morale: profile.morale,
        unlockedLevel: 1,
      });
      expect(getNetWorth(state)).toBe(profile.cash);
      // Le logement et la voiture sont compris dans les dépenses annoncées.
      expect(getMonthlyExpenses({ ...state, modifiers: [] })).toBeCloseTo(
        profile.monthlyExpenses,
        8,
      );
      expect(state.baseExpenses).toBeGreaterThan(400);
    },
  );

  it('enregistre le prénom nettoyé', () => {
    const state = createInitialState(1, { ...PLAYER, profileId: 'student', firstName: '  Léa ' });
    expect(state.player?.firstName).toBe('Léa');
  });

  it.each([
    ['sans prénom', { firstName: '   ' }],
    ['au profil inconnu', { profileId: 'king' }],
    ['à l’objectif inconnu', { profileId: 'student', goalId: 'moon' }],
    ['aux cheveux inconnus', { appearance: { ...PLAYER.appearance, hairStyleId: 'flame' } }],
  ])('refuse un personnage %s', (_label, change) => {
    const player = { ...PLAYER, profileId: 'student', ...change };
    expect(() => createInitialState(1, player)).toThrow(RangeError);
  });

  it('donne le même marché à tous les profils pour une même graine', () => {
    const [student, employee, freelance] = ['student', 'first-job', 'freelance'].map((id) =>
      play(begin(id, 42), 60),
    );
    expect(employee.market).toEqual(student.market);
    expect(freelance.market).toEqual(student.market);
  });
});

describe('bonus et malus de départ', () => {
  it('fait doubler les revenus de l’étudiant au diplôme, pas avant', () => {
    const [{ effects }] = GAME_DATA.profiles;
    const before = play(begin('student'), 23);
    expect(before).toMatchObject({ baseSalary: 1_050, workStatus: 'student' });

    const after = play(before, 1);
    expect(after.baseSalary).toBeCloseTo(1_050 * (1 + effects[0].salaryRate!), 8);
    expect(after.workStatus).toBe('employee');
    // Plus de chambre étudiante ni de petits tarifs : 520 € de plus par mois, aux prix du jour.
    const realExpenses = (state: GameState) =>
      getMonthlyExpenses(state) / state.market.priceLevel;
    expect(after.privateLife.home.homeId).toBe('studio');
    expect(realExpenses(before)).toBeCloseTo(850, 6);
    // Les 220 € du quotidien sont ceux du départ : l'inflation de deux ans en grignote un peu.
    expect(realExpenses(after)).toBeGreaterThan(1_355);
    expect(realExpenses(after)).toBeLessThan(1_370);
    expect(play(after, 24).baseSalary).toBe(after.baseSalary);
  });

  it('fait rembourser le prêt étudiant du premier CDI pendant 36 mois exactement', () => {
    const start = begin('first-job');
    expect(getMonthlyExpenses(start)).toBe(1_300);
    const extra = (state: GameState) =>
      getMonthlyExpenses(state) - getMonthlyExpenses({ ...state, modifiers: [] });
    expect(extra(play(start, 35))).toBeCloseTo(80, 8);
    expect(extra(play(start, 36))).toBe(0);
  });

  it('applique aussitôt un effet de départ sans délai', () => {
    const data = quietDataWith({ effects: [{ cash: -500, morale: -5 }] });
    const state = createInitialState(1, PLAYER, data);
    expect(state.cash).toBe(1_000);
    expect(state.morale).toBe(55);
    expect(state.scheduledEffects).toEqual([]);
  });
});

describe('revenus variables', () => {
  const freelance = (profile: Partial<StartingProfile> = {}) =>
    quietDataWith({ workStatus: 'freelance', cash: 1_000_000, ...profile });

  const salaries = (data: GameData, seeds: number, months: number): number[] =>
    Array.from({ length: seeds }, (_, seed) => {
      let state = createInitialState(seed, PLAYER, data);
      return Array.from({ length: months }, () => {
        state = unwrap(advanceMonth(state, data));
        return state.lastReport!.salary;
      });
    }).flat();

  it('varient chaque mois autour de la moyenne annoncée', () => {
    const drawn = salaries(freelance(), 60, 100);
    const mean = drawn.reduce((sum, salary) => sum + salary, 0) / drawn.length;
    expect(mean / 1_800).toBeGreaterThan(0.98);
    expect(mean / 1_800).toBeLessThan(1.02);
    expect(Math.min(...drawn)).toBeGreaterThan(0);

    const usual = drawn.filter((salary) => salary > 0.6 * 1_800 && salary < 1.47 * 1_800);
    expect(usual.length / drawn.length).toBeGreaterThan(0.77);
    expect(usual.length / drawn.length).toBeLessThan(0.83);
  });

  it('restent fixes pour un salarié ou un étudiant', () => {
    for (const workStatus of ['employee', 'student'] as const) {
      expect(new Set(salaries(quietDataWith({ workStatus }), 2, 12))).toEqual(new Set([1_800]));
    }
  });

  it('sont imposés sur le montant réellement reçu', () => {
    const data = freelance();
    const { salary, tax } = play(createInitialState(3, PLAYER, data), 1, data).lastReport!;
    expect(salary).not.toBe(1_800);
    expect(tax).toBeCloseTo(calculateMonthlyTax(salary, 0), 8);
  });

  it('restent à exactement 0 quand la moyenne est à 0', () => {
    const data = freelance({ monthlyIncome: 0 });
    const { salary, tax } = play(createInitialState(3, PLAYER, data), 1, data).lastReport!;
    expect(Object.is(salary, 0)).toBe(true);
    expect(Object.is(tax, 0)).toBe(true);
  });
});

describe('regard de la banque', () => {
  /** Même dossier pour chaque situation : seule la part de revenus comptée change. */
  const askLoan = (workStatus: StartingProfile['workStatus'], monthlyIncome: number) => {
    const data = quietDataWith({ workStatus, monthlyIncome, cash: 60_000 });
    const state = { ...createInitialState(1, PLAYER, data), unlockedLevel: 3 as const };
    return buyProperty(state, FLAT, { downPayment: 20_000, durationMonths: 300 }, data).ok;
  };
  /** Plus petit revenu accepté, à 10 € près. */
  const minimumIncome = (workStatus: StartingProfile['workStatus']) => {
    for (let income = 0; income < 10_000; income += 10) {
      if (askLoan(workStatus, income)) {
        return income;
      }
    }
    return Infinity;
  };

  it('ne compte que 70 % des revenus d’un indépendant', () => {
    const employee = minimumIncome('employee');
    expect(employee).toBeGreaterThan(500);
    expect(minimumIncome('freelance') / employee).toBeCloseTo(1 / 0.7, 1);
  });

  it('refuse un crédit à un étudiant, quelle que soit sa bourse', () => {
    expect(minimumIncome('student')).toBe(Infinity);
  });
});

describe('objectif de vie', () => {
  it('retrouve l’objectif du joueur, ou aucun pour une ancienne partie', () => {
    expect(getLifeGoal({ ...PLAYER, goalId: 'freedom' })?.name).toBe('Indépendance financière');
    expect(getLifeGoal(null)).toBeUndefined();
  });

  it('mesure les années de dépenses couvertes et le nombre de logements', () => {
    const data = quietDataWith({ cash: 390_000 });
    const metrics = getPlayerMetrics(createInitialState(1, PLAYER, data), data);
    expect(metrics.yearsOfExpenses).toBeCloseTo(25, 10);
    expect(metrics.propertyCount).toBe(0);
  });

  it('ne divise jamais par zéro avec des dépenses nulles', () => {
    const data = quietDataWith({ monthlyExpenses: 0 });
    const metrics = getPlayerMetrics(createInitialState(1, PLAYER, data), data);
    expect(metrics.yearsOfExpenses).toBe(125);
    expect(metrics.emergencyFundMonths).toBe(0);
  });

  it('garde les revenus attendus au même niveau pour tous les affichages', () => {
    expect(getMonthlySalary(begin('freelance'))).toBe(2_300);
  });
});
