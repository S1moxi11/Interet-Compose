import type { ReactNode } from 'react';
import type { EventTone, LifeEvent } from '../../types';

/** Un événement ordinaire n'a pas d'étiquette : seuls les moments à part se signalent. */
const TONES: Record<Exclude<EventTone, 'routine'>, { label: string; style: string; icon: string }> = {
  opportunity: {
    label: 'Opportunité',
    style: 'bg-gain-soft text-gain',
    // Une flèche qui monte.
    icon: 'M4 12 12 4M6 4h6v6',
  },
  crisis: {
    label: 'Coup dur',
    style: 'bg-loss-soft text-loss',
    // Un point d'exclamation dans un triangle.
    icon: 'M8 2.5 14.5 13.5h-13zM8 6.75v3M8 11.6v.01',
  },
};

/** Ce qui se voit d'un coup d'œil : une grande occasion, un coup dur, ou la suite d'un vieux choix. */
export function EventBadges({ event }: { event: LifeEvent }) {
  const tone = event.tone === 'routine' ? null : TONES[event.tone];
  // Un événement sans poids n'est jamais tiré au sort : il vient d'un choix du joueur.
  const isFollowUp = event.weight === undefined;
  return (
    <>
      {tone && (
        <Badge style={tone.style} icon={tone.icon}>
          {tone.label}
        </Badge>
      )}
      {isFollowUp && (
        <Badge style="bg-raised text-ink-soft" icon="M6.5 3.5 3 7l3.5 3.5M3 7h6a4 4 0 0 1 4 4v1.5">
          Suite d’un ancien choix
        </Badge>
      )}
    </>
  );
}

function Badge({ style, icon, children }: { style: string; icon: string; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-medium ${style}`}
    >
      <svg
        viewBox="0 0 16 16"
        aria-hidden="true"
        className="size-3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={icon} />
      </svg>
      {children}
    </span>
  );
}
