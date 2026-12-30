import type {
  ActionError,
  AssetDefinition,
  GameState,
  PlayerMetrics,
  Requirement,
  UnlockLevel,
} from '../types';
import { isPositiveAmount } from './common';

export interface RequirementProgress extends Requirement {
  current: number;
  met: boolean;
}

/**
 * Conditions d'accès à chaque niveau, à remplir toutes en même temps.
 * Elles suivent l'ordre d'une gestion prudente : épargne de précaution d'abord,
 * puis investissement, puis crédit, puis actifs risqués. À partir du niveau 5,
 * c'est la réussite du groupe hôtelier qui compte.
 */
const LEVEL_REQUIREMENTS: Record<UnlockLevel, Requirement[]> = {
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
  5: [
    { metric: 'month', required: 84 },
    { metric: 'netWorth', required: 160_000 },
  ],
  6: [
    { metric: 'hotelCount', required: 3 },
    { metric: 'hotelRating', required: 8 },
  ],
  7: [
    { metric: 'hotelRoomCount', required: 80 },
    { metric: 'hotelRating', required: 8.4 },
  ],
};

export const MAX_LEVEL: UnlockLevel = 7;

/** Avancement de chaque condition d'un niveau ou d'un objectif de vie. */
export function getProgress(
  requirements: Requirement[],
  metrics: PlayerMetrics,
): RequirementProgress[] {
  return requirements.map(({ metric, required }) => ({
    metric,
    required,
    current: metrics[metric],
    met: metrics[metric] >= required,
  }));
}

export const getUnlockProgress = (
  level: UnlockLevel,
  metrics: PlayerMetrics,
): RequirementProgress[] => getProgress(LEVEL_REQUIREMENTS[level], metrics);

/**
 * Niveau atteint par le joueur. Les niveaux se débloquent dans l'ordre
 * et restent acquis, même si le patrimoine baisse ensuite.
 */
export function updateUnlockedLevel(
  currentLevel: UnlockLevel,
  metrics: PlayerMetrics,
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

/** Vérifications communes à tout achat ou versement ; renvoie null si tout va bien. */
export function getPurchaseError(
  state: GameState,
  asset: AssetDefinition | undefined,
  amount: number,
): ActionError | null {
  if (state.status === 'bankrupt') return 'game-over';
  if (!asset) return 'unknown-asset';
  if (!isAssetUnlocked(asset, state.unlockedLevel)) return 'locked-asset';
  if (!isPositiveAmount(amount)) return 'invalid-amount';
  if (amount > state.cash) return 'insufficient-funds';
  return null;
}
