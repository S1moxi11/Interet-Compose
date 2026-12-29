import type { RequirementProgress } from '../../core/unlocks';
import { describeRequirement } from '../messages';
import { Meter } from './Meter';

/** Conditions d'un niveau ou d'un objectif, avec l'avancement du joueur. */
export function Requirements({ items }: { items: RequirementProgress[] }) {
  return (
    <ul className="space-y-4">
      {items.map((requirement) => {
        const { label, progress } = describeRequirement(requirement);
        return (
          <li key={requirement.metric}>
            <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
              <span>{label}</span>
              <span
                className={`shrink-0 font-medium tabular-nums ${requirement.met ? 'text-gain' : ''}`}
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
