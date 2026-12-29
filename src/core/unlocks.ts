import type { AssetDefinition, UnlockLevel } from '../types';

/** Situation du joueur utile aux déblocages. */
export interface UnlockMetrics {
  month: number;
  netWorth: number;
  /** Nombre de mois de dépenses couverts par les livrets. */
  emergencyFundMonths: number;
}

export interface UnlockRequirement {
  metric: keyof UnlockMetrics;
  required: number;
}

export interface UnlockProgress extends UnlockRequirement {
  current: number;
  met: boolean;
}

/**
 * Conditions d'accès à chaque niveau, à remplir toutes en même temps.
 * Elles suivent l'ordre d'une gestion prudente : épargne de précaution d'abord,
 * puis investissement, puis crédit, puis actifs risqués.
 */
const LEVEL_REQUIREMENTS: Record<UnlockLevel, UnlockRequirement[]> = {
  1: [],
  2: [{ metric: 'emergencyFundMonths', required: 3 }],
  3: [
    { metric: 'month', required: 24 },
    { metric: 'netWorth', required: 20_000 },
  ],
  4: [
    { metric: 'month', required: 60 },
    { metric: 'netWorth', required: 100_000 },
  ],
};

const MAX_LEVEL: UnlockLevel = 4;

/** Avancement de chaque condition d'un niveau, pour l'afficher au joueur. */
export function getUnlockProgress(level: UnlockLevel, metrics: UnlockMetrics): UnlockProgress[] {
  return LEVEL_REQUIREMENTS[level].map(({ metric, required }) => ({
    metric,
    required,
    current: metrics[metric],
    met: metrics[metric] >= required,
  }));
}

/**
 * Niveau atteint par le joueur. Les niveaux se débloquent dans l'ordre
 * et restent acquis, même si le patrimoine baisse ensuite.
 */
export function updateUnlockedLevel(
  currentLevel: UnlockLevel,
  metrics: UnlockMetrics,
): UnlockLevel {
  let level = currentLevel;
  while (level < MAX_LEVEL) {
    const next = (level + 1) as UnlockLevel;
    if (!getUnlockProgress(next, metrics).every((requirement) => requirement.met)) {
      break;
    }
    level = next;
  }
  return level;
}

export function isAssetUnlocked(
  asset: Pick<AssetDefinition, 'unlockLevel'>,
  level: UnlockLevel,
): boolean {
  return level >= asset.unlockLevel;
}
