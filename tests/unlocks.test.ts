import { describe, expect, it } from 'vitest';
import {
  getUnlockProgress,
  isAssetUnlocked,
  updateUnlockedLevel,
} from '../src/core/unlocks';
import type { PlayerMetrics } from '../src/types';

const metrics = (overrides: Partial<PlayerMetrics> = {}): PlayerMetrics => ({
  month: 0,
  netWorth: 0,
  emergencyFundMonths: 0,
  yearsOfExpenses: 0,
  propertyCount: 0,
  ...overrides,
});

describe('updateUnlockedLevel', () => {
  it('reste au niveau 1 avec un solde à 0 ou négatif', () => {
    expect(updateUnlockedLevel(1, metrics())).toBe(1);
    expect(updateUnlockedLevel(1, metrics({ netWorth: -5_000 }))).toBe(1);
  });

  it('ouvre le niveau 2 avec trois mois d’épargne de précaution, pas avant', () => {
    expect(updateUnlockedLevel(1, metrics({ emergencyFundMonths: 2.99 }))).toBe(1);
    expect(updateUnlockedLevel(1, metrics({ emergencyFundMonths: 3 }))).toBe(2);
  });

  it('exige toutes les conditions du niveau 3', () => {
    expect(updateUnlockedLevel(2, metrics({ month: 24, netWorth: 19_999 }))).toBe(2);
    expect(updateUnlockedLevel(2, metrics({ month: 23, netWorth: 50_000 }))).toBe(2);
    expect(updateUnlockedLevel(2, metrics({ month: 24, netWorth: 20_000 }))).toBe(3);
  });

  it('ne saute pas un niveau dont les conditions manquent', () => {
    expect(updateUnlockedLevel(1, metrics({ month: 100, netWorth: 500_000 }))).toBe(1);
  });

  it('franchit plusieurs niveaux d’un coup si tout est rempli', () => {
    const rich = metrics({ month: 60, netWorth: 100_000, emergencyFundMonths: 6 });
    expect(updateUnlockedLevel(1, rich)).toBe(4);
    expect(updateUnlockedLevel(4, rich)).toBe(4);
  });

  it('ne reprend jamais un niveau acquis, même après un krach', () => {
    expect(updateUnlockedLevel(3, metrics({ netWorth: -10_000 }))).toBe(3);
  });
});

describe('getUnlockProgress', () => {
  it('détaille ce qui manque pour le niveau suivant', () => {
    expect(getUnlockProgress(3, metrics({ month: 30, netWorth: 12_000 }))).toEqual([
      { metric: 'month', required: 24, current: 30, met: true },
      { metric: 'netWorth', required: 20_000, current: 12_000, met: false },
    ]);
    expect(getUnlockProgress(1, metrics())).toEqual([]);
  });
});

describe('isAssetUnlocked', () => {
  it('compare le niveau du joueur à celui de l’actif', () => {
    expect(isAssetUnlocked({ unlockLevel: 2 }, 1)).toBe(false);
    expect(isAssetUnlocked({ unlockLevel: 2 }, 2)).toBe(true);
    expect(isAssetUnlocked({ unlockLevel: 2 }, 4)).toBe(true);
  });
});
