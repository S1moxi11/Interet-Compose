import type { BalanceChange } from '../eventPreview';

interface BalanceBarProps {
  change: BalanceChange;
  formatValue: (value: number) => string;
  /** Choix grisé : la barre perd ses couleurs. */
  isMuted?: boolean;
}

/** Ce qu'un choix laisse sur le compte : la part qui reste, puis celle qui part ou qui s'ajoute. */
export function BalanceBar({ change, formatValue, isMuted = false }: BalanceBarProps) {
  const { after, kept, moved, isGain } = change;
  const color = isMuted ? 'bg-ink-soft/40' : isGain ? 'bg-gain' : 'bg-loss';
  return (
    <span className="mt-3 block">
      <span aria-hidden="true" className="flex h-1 gap-0.5 overflow-hidden rounded-full bg-line">
        {kept > 0 && (
          <span
            className="animate-fade rounded-full bg-ink-soft"
            style={{ width: `${kept * 100}%` }}
          />
        )}
        <span
          className={`animate-fade rounded-full [animation-delay:350ms] ${color}`}
          style={{ width: `${moved * 100}%` }}
        />
      </span>
      <span className="mt-1.5 block text-sm text-ink-soft tabular-nums">
        {after < 0 ? 'Découvert de' : 'Il te restera'}{' '}
        <span className={isMuted ? '' : 'font-medium text-ink'}>{formatValue(Math.abs(after))}</span>
      </span>
    </span>
  );
}
