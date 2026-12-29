import { describe, expect, it } from 'vitest';
import { GAME_DATA } from '../src/core/engine';
import type { EventChoice } from '../src/types';
import { describeEffect, previewChoice } from '../src/ui/eventPreview';
import {
  floorToCents,
  formatEuros,
  formatGameDate,
  formatSignedEuros,
  getAge,
  parseAmount,
} from '../src/ui/format';

/** Intl utilise des espaces insécables : on les ramène à des espaces simples pour comparer. */
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('format', () => {
  it('affiche des euros arrondis, sans « −0 € »', () => {
    expect(plain(formatEuros(1_234.56))).toBe('1 235 €');
    expect(plain(formatEuros(-308.2))).toBe('−308 €');
    expect(plain(formatEuros(-0.3))).toBe('0 €');
    expect(plain(formatSignedEuros(428))).toBe('+428 €');
    expect(plain(formatSignedEuros(-0.3))).toBe('0 €');
  });

  it('lit les montants saisis à la française', () => {
    expect(parseAmount('1 000,50')).toBe(1_000.5);
    expect(parseAmount('250 €')).toBe(250);
    expect(parseAmount('12.5')).toBe(12.5);
    for (const invalid of ['', 'abc', '-50', '1,2,3', '1e5']) {
      expect(parseAmount(invalid)).toBeNaN();
    }
  });

  it('ne propose jamais plus que le montant réel', () => {
    expect(floorToCents(10.999)).toBe(10.99);
    expect(floorToCents(0)).toBe(0);
  });

  it('fait avancer la date et l’âge', () => {
    expect(formatGameDate(0)).toBe('janvier 2027');
    expect(formatGameDate(13)).toBe('février 2028');
    expect([getAge(0, 22), getAge(11, 22), getAge(12, 34)]).toEqual([22, 22, 35]);
  });
});

describe('aperçu des choix', () => {
  const findChoice = (eventId: string, choiceId: string): EventChoice =>
    GAME_DATA.events
      .find(({ id }) => id === eventId)!
      .choices.find(({ id }) => id === choiceId)!;
  const texts = (choice: EventChoice, priceLevel = 1) =>
    previewChoice(choice, priceLevel).lines.map(({ text }) => plain(text));

  it('montre toutes les conséquences d’un choix certain, aux prix du jour', () => {
    const repair = findChoice('car-breakdown', 'repair');
    expect(texts(repair)).toEqual(['−900 €', 'Moral −2']);
    expect(texts(repair, 1.5)).toEqual(['−1 350 €', 'Moral −2']);
    expect(previewChoice(repair, 1).isUncertain).toBe(false);
  });

  it('ne dévoile que le coût commun d’un choix incertain', () => {
    const scam = findChoice('miracle-investment', 'invest');
    expect(texts(scam)).toEqual(['−1 500 €']);
    expect(previewChoice(scam, 1).isUncertain).toBe(true);
    expect(texts(findChoice('salary-review', 'negotiate'))).toEqual([]);
  });

  it('précise les délais et les durées, et juge une baisse de dépenses positive', () => {
    const lines = describeEffect({ monthlyExpenses: -20, durationMonths: 3, delayMonths: 6 }, 1);
    expect(lines.map(({ text, tone }) => [plain(text), tone])).toEqual([
      ['Dépenses −20 €/mois pendant 3 mois dans 6 mois', 'good'],
    ]);
  });
});
