import { expect } from 'vitest';
import { GAME_DATA } from '../src/core/gameData';
import type { EventEffect, HotelEffect, LifeEffect } from '../src/types';

// Contrôles partagés par les tests des fichiers JSON, dont TypeScript ne vérifie pas le contenu.

export const ids = (items: { id: string }[]) => items.map(({ id }) => id);
export const isRate = (value: number) => value >= 0 && value < 1;

/** Apostrophes droites, tirets longs, espaces en trop ou sécables : tout ce qu'un texte évite. */
export function expectCleanText(text: string, source: string): void {
  expect(text, source).not.toMatch(/['"—]| {2}|^\s|\s$/);
  // Espace insécable avant la ponctuation double et les unités, et après «.
  expect(text, source).not.toMatch(/[^\u00a0][:;?!%»€](?!\d)|«[^\u00a0]| [:;?!%»€]/);
}

export function hasConsequence(effect: EventEffect): boolean {
  const { cash, salaryRate, businessRate, monthlyExpenses, morale, hotel, life } = effect;
  return [cash, salaryRate, businessRate, monthlyExpenses, morale, hotel, life].some(
    (value) => value !== undefined,
  );
}

export function expectValidEffect(effect: EventEffect): void {
  const allowedKeys = [
    'delayMonths',
    'durationMonths',
    'cash',
    'salaryRate',
    'skillRate',
    'businessRate',
    'monthlyExpenses',
    'morale',
  ];
  const { memory, workStatus, hotel, life, ...amounts } = effect;
  if (hotel) {
    expectValidHotelEffect(hotel);
  }
  if (life) {
    expectValidLifeEffect(life);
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
    // Un salaire peut doubler ou s'arrêter quelques mois, mais jamais devenir négatif.
    expect(effect.salaryRate).toBeGreaterThanOrEqual(effect.durationMonths ? -1 : -0.5);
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

function expectValidLifeEffect({ home, car, abroadMonths }: LifeEffect): void {
  const { homes, cars } = GAME_DATA.privateLife;
  if (home) {
    expect(ids(homes)).toContain(home.id);
    expect([undefined, ...ids(homes)]).toContain(home.onlyFrom);
  }
  if (car) {
    expect(ids(cars)).toContain(car.id);
    // Une voiture est achetée, louée ou donnée, mais jamais achetée et louée à la fois.
    expect(car.price !== undefined && car.leasePayment !== undefined).toBe(false);
  }
  if (abroadMonths !== undefined) {
    expect(Number.isInteger(abroadMonths) && abroadMonths >= 0).toBe(true);
  }
}
