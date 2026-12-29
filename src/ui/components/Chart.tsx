import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  buildChart,
  getChange,
  getChartRanges,
  keepLastMonths,
  type ChartPoint,
} from '../chart';
import { formatShortDate, formatSignedPercent } from '../format';
import { SignedValue } from './SignedValue';

const getTrendColor = (change: number): string =>
  change > 0 ? 'text-gain' : change < 0 ? 'text-loss' : 'text-ink-soft';

interface HistoryChartProps {
  /** Ce que montre la courbe, pour les lecteurs d'écran. */
  label: string;
  points: ChartPoint[];
  formatValue: (value: number) => string;
  formatChange: (value: number) => string;
  /** Hauteur de la courbe (classe Tailwind). */
  heightClass?: string;
}

/** Courbe mensuelle avec sa variation et un choix de durée. */
export function HistoryChart({ points, ...props }: HistoryChartProps) {
  const [months, setMonths] = useState(Infinity);
  const ranges = getChartRanges(points.length);
  const current = ranges.find((range) => range.months === months) ?? ranges[ranges.length - 1];

  if (points.length < 2) {
    return (
      <p className="flex h-24 items-center justify-center rounded-2xl border border-dashed border-line px-6 text-center text-sm text-ink-soft">
        La courbe se dessinera à partir du mois prochain.
      </p>
    );
  }
  return (
    <div>
      {/* La clé rejoue le tracé quand la durée change. */}
      <LineChart key={current.label} points={keepLastMonths(points, current.months)} {...props} />
      {ranges.length > 1 && (
        <div role="group" aria-label="Durée affichée" className="mt-3 flex justify-center gap-1">
          {ranges.map((range) => (
            <button
              key={range.label}
              type="button"
              aria-pressed={range === current}
              onClick={() => setMonths(range.months)}
              className={`min-h-11 rounded-full px-4 text-sm font-medium transition-colors ${range === current ? 'bg-raised text-ink' : 'text-ink-soft hover:text-ink'}`}
            >
              {range.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function LineChart({
  label,
  points,
  formatValue,
  formatChange,
  heightClass = 'h-28',
}: HistoryChartProps) {
  const gradientId = useId();
  /** Point survolé, touché ou choisi au clavier. */
  const [pointed, setPointed] = useState<number | null>(null);
  const lastIndex = points.length - 1;
  const first = points[0];
  const last = points[lastIndex];
  const { positions, linePath, areaPath } = buildChart(points.map(({ value }) => value));

  const index = pointed === null ? lastIndex : Math.min(pointed, lastIndex);
  const shown = points[index];
  const change = getChange(first.value, shown.value);

  const pointAt = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - left) / width));
    setPointed(Math.round(ratio * lastIndex));
  };
  const moveWithKeyboard = (event: KeyboardEvent) => {
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      Home: -lastIndex,
      End: lastIndex,
    };
    const step = steps[event.key];
    if (step !== undefined) {
      event.preventDefault();
      // Part de la dernière position connue, même si deux touches se suivent de très près.
      setPointed((current) => Math.min(lastIndex, Math.max(0, (current ?? lastIndex) + step)));
    }
  };

  return (
    <div>
      <p className="flex items-baseline justify-between gap-3 text-sm tabular-nums">
        <span className="font-medium">
          <SignedValue value={change.amount}>
            {formatChange(change.amount)}
            {change.rate !== null && ` (${formatSignedPercent(change.rate)})`}
          </SignedValue>
        </span>
        {pointed !== null && (
          <span className="text-ink-soft">
            {formatShortDate(shown.month)}{' '}
            <span className="font-medium text-ink">{formatValue(shown.value)}</span>
          </span>
        )}
      </p>

      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={first.month}
        aria-valuemax={last.month}
        aria-valuenow={shown.month}
        aria-valuetext={`${formatShortDate(shown.month)}, ${formatValue(shown.value)}`}
        onPointerMove={pointAt}
        onPointerDown={pointAt}
        onPointerLeave={() => setPointed(null)}
        onPointerCancel={() => setPointed(null)}
        onKeyDown={moveWithKeyboard}
        onBlur={() => setPointed(null)}
        className={`relative mt-3 cursor-crosshair touch-pan-y rounded-lg ${heightClass} ${getTrendColor(last.value - first.value)}`}
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 size-full animate-reveal"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0.2" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#${gradientId})`} />
          <path
            d={linePath}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {pointed !== null && (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 w-px bg-ink-soft/50"
            style={{ left: `${positions[index].x}%` }}
          />
        )}
        <span
          aria-hidden="true"
          className="absolute size-2 -translate-1/2 animate-fade rounded-full bg-current ring-2 ring-canvas [animation-delay:600ms]"
          style={{ left: `${positions[index].x}%`, top: `${positions[index].y}%` }}
        >
          {/* Une onde salue chaque nouveau mois. */}
          <span key={last.month} className="absolute inset-0 animate-halo rounded-full bg-current" />
        </span>
      </div>

      <p className="mt-2 flex justify-between text-xs text-ink-soft">
        <span>{formatShortDate(first.month)}</span>
        <span>{formatShortDate(last.month)}</span>
      </p>
    </div>
  );
}

/** Mini-courbe décorative : la variation est écrite à côté. */
export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) {
    return null;
  }
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`h-7 w-10 shrink-0 sm:w-16 ${getTrendColor(values[values.length - 1] - values[0])}`}
    >
      <path
        d={buildChart(values).linePath}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
