import { getUnlockMetrics } from '../../core/engine';
import { getUnlockProgress } from '../../core/unlocks';
import type { GameState, UnlockLevel } from '../../types';
import { describeRequirement } from '../messages';
import { Meter } from './Meter';

/** Conditions à remplir pour atteindre un niveau, avec l'avancement du joueur. */
export function UnlockConditions({ game, level }: { game: GameState; level: UnlockLevel }) {
  return (
    <ul className="space-y-3">
      {getUnlockProgress(level, getUnlockMetrics(game)).map((requirement) => {
        const { label, progress } = describeRequirement(requirement);
        return (
          <li key={requirement.metric}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span>{label}</span>
              <span
                className={`shrink-0 font-semibold tabular-nums ${requirement.met ? 'text-gain' : ''}`}
              >
                {requirement.met ? 'Rempli' : progress}
              </span>
            </div>
            <Meter
              label={label}
              ratio={requirement.current / requirement.required}
              valueText={requirement.met ? 'Rempli' : progress}
              tone={requirement.met ? 'good' : 'default'}
            />
          </li>
        );
      })}
    </ul>
  );
}
