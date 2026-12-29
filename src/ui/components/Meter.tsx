interface MeterProps {
  label: string;
  /** Entre 0 et 1. */
  ratio: number;
  /** Texte lu par les lecteurs d'écran. */
  valueText: string;
  tone?: 'default' | 'good' | 'bad';
}

const TONES = { default: 'bg-ink', good: 'bg-gain', bad: 'bg-loss' };

export function Meter({ label, ratio, valueText, tone = 'default' }: MeterProps) {
  const percentage = Math.round(Math.min(1, Math.max(0, ratio)) * 100);
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percentage}
      aria-valuetext={valueText}
      className="h-1 overflow-hidden rounded-full bg-line"
    >
      <div
        className={`h-full rounded-full transition-[width] duration-700 ease-soft ${TONES[tone]}`}
        style={{ width: `${percentage}%` }}
      />
    </div>
  );
}
