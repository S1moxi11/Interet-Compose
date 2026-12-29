import { getPlayerMetrics } from '../../core/engine';
import { getUnlockProgress } from '../../core/unlocks';
import type { GameState, UnlockLevel } from '../../types';
import { ExpandableRow } from './AssetCard';
import { Requirements } from './Requirements';

interface LockedRowProps {
  title: string;
  description: string;
  /** Niveau à atteindre. */
  level: UnlockLevel;
  game: GameState;
}

/** Ligne verrouillée : elle s'ouvre sur les conditions à remplir. */
export function LockedRow({ title, description, level, game }: LockedRowProps) {
  const isNextLevel = level === game.unlockedLevel + 1;
  return (
    <ExpandableRow
      title={title}
      aside={
        <span className="flex shrink-0 items-center gap-2 text-sm text-ink-soft">
          <LockIcon />
          Niveau {level}
        </span>
      }
    >
      <p className="mb-5 text-sm text-pretty text-ink-soft">{description}</p>
      {!isNextLevel && (
        <p className="mb-4 text-sm font-medium">Atteins d’abord le niveau {level - 1}, puis&nbsp;:</p>
      )}
      <Requirements items={getUnlockProgress(level, getPlayerMetrics(game))} />
    </ExpandableRow>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-4 shrink-0" role="img" aria-label="Verrouillé">
      <path
        d="M6 9V6.5a4 4 0 0 1 8 0V9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="4" y="9" width="12" height="8.5" rx="2" fill="currentColor" />
    </svg>
  );
}
