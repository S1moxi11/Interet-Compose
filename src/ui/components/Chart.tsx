import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  buildChart,
  getChange,
  getChartRanges,
  keepLastMonths,
  type ChartPoint,
} from '../chart';
import { formatShortDate, formatSignedPercent } from '../format';
import { PillTabs } from './PillTabs';
import { SignedValue } from './SignedValue';

const getTrendColor = (change: number): string =>
  change > 0 ? 'text-gain' : change < 0 ? 'text-loss' : 'text-ink-soft';

/** Point d'une courbe choisi au doigt, à la souris ou au clavier. Sans choix, c'est le dernier. */
export function useChartPointer(lastIndex: number) {
  const [pointed, setPointed] = useState<number | null>(null);
  const release = () => setPointed(null);
  const pointAt = (event: PointerEvent<HTMLElement>) => {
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
  return {
    index: pointed === null ? lastIndex : Math.min(pointed, lastIndex),
    isPointed: pointed !== null,
    handlers: {
      onPointerMove: pointAt,
      onPointerDown: pointAt,
      onPointerLeave: release,
      onPointerCancel: release,
      onKeyDown: moveWithKeyboard,
      onBlur: release,
    },
  };
}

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
        <PillTabs
          label="Durée affichée"
          className="mt-3 justify-center"
          options={ranges.map((range) => ({ value: range.months, label: range.label }))}
          selected={current.months}
          onSelect={setMonths}
        />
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
  const { index, isPointed, handlers } = useChartPointer(points.length - 1);
  const first = points[0];
  const last = points[points.length - 1];
  const { positions, linePath, areaPath } = buildChart(points.map(({ value }) => value));
  const shown = points[index];
  const change = getChange(first.value, shown.value);

  return (
    <div>
      <p className="flex items-baseline justify-between gap-3 text-sm tabular-nums">
        <span className="font-medium">
          <SignedValue value={change.amount}>
            {formatChange(change.amount)}
            {change.rate !== null && ` (${formatSignedPercent(change.rate)})`}
          </SignedValue>
        </span>
        {isPointed && (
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
        {...handlers}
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
        {isPointed && (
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
