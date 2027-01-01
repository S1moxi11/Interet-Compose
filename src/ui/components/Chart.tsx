import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  buildChart,
  getChange,
  getChartRanges,
  getGrowth,
  keepLastMonths,
  splitGrowth,
  type ChartGeometry,
  type ChartPoint,
} from '../chart';
import { formatGameDate, formatShortDate, formatSignedPercent } from '../format';
import { Label, type Term } from './Explain';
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

/**
 * Courbe mensuelle avec sa variation et un choix de durée. Quand ses points distinguent l'épargne du
 * joueur, elle montre aussi ce que son argent a gagné.
 */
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
  const values = points.map(({ value }) => value);
  const growth = splitGrowth(points);
  const scale = growth ? [...values, ...growth.savedValues] : values;
  const { positions, linePath, areaPath, abovePath } = buildChart(values, scale);
  const shown = points[index];
  const change = getChange(first.value, shown.value);
  // Un patrimoine grossit aussi de ce que le joueur y ajoute : son pourcentage ne dirait rien.
  const rate = last.saved === undefined ? change.rate : null;
  const parts = growth ? describeGrowth(getGrowth(growth, points, index), formatChange) : [];

  return (
    <div>
      <p className="flex items-baseline justify-between gap-3 text-sm tabular-nums">
        <span className="font-medium">
          <SignedValue value={change.amount}>
            {formatChange(change.amount)}
            {rate !== null && ` (${formatSignedPercent(rate)})`}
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
        aria-valuetext={[
          `${formatShortDate(shown.month)}, ${formatValue(shown.value)}`,
          ...parts.map(({ label: part, value }) => `${part}\u00a0: ${value}`),
        ].join('. ')}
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
          {growth ? (
            <GrowthArea
              areaPath={areaPath}
              abovePath={abovePath}
              saved={buildChart(growth.savedValues, scale, growth.start)}
            />
          ) : (
            <path d={areaPath} fill={`url(#${gradientId})`} />
          )}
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
      {growth && (
        <div className="mt-3 text-sm tabular-nums">
          {growth.start > 0 && (
            <p className="mb-1 text-xs text-ink-soft">
              Depuis {formatGameDate(points[growth.start].month)}
            </p>
          )}
          <dl className="space-y-1">
            {parts.map((part) => (
              <LegendRow key={part.color} {...part} />
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}

/** Les deux raisons pour lesquelles un patrimoine bouge : l'épargne, et ce qu'elle rapporte. */
function describeGrowth(
  { saved, gained }: { saved: number; gained: number },
  formatChange: (value: number) => string,
): LegendRowProps[] {
  const isLoss = gained < 0;
  return [
    {
      color: 'bg-ink-soft',
      label: saved < 0 ? 'Pris sur ton épargne' : 'Mis de côté',
      value: formatChange(saved),
    },
    {
      color: isLoss ? 'bg-loss' : 'bg-gain',
      label: `${isLoss ? 'Perdu' : 'Gagné'} par tes placements`,
      term: 'compound-interest',
      value: formatChange(gained),
    },
  ];
}

/** Entre la ligne du patrimoine et celle de l'épargne : ce que l'argent a gagné, ou perdu. */
function GrowthArea({
  areaPath,
  abovePath,
  saved,
}: Pick<ChartGeometry, 'areaPath' | 'abovePath'> & { saved: ChartGeometry }) {
  const id = useId();
  return (
    <>
      <clipPath id={`${id}-value`}>
        <path d={areaPath} />
      </clipPath>
      <clipPath id={`${id}-saved`}>
        <path d={saved.areaPath} />
      </clipPath>
      <path d={saved.abovePath} clipPath={`url(#${id}-value)`} className="fill-gain/25" />
      <path d={abovePath} clipPath={`url(#${id}-saved)`} className="fill-loss/25" />
      <path
        d={saved.linePath}
        fill="none"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className="stroke-ink-soft"
      />
    </>
  );
}

interface LegendRowProps {
  color: string;
  label: string;
  term?: Term;
  value: string;
}

/** Ligne de légende : la couleur d'une courbe, son nom et sa valeur. */
export function LegendRow({ color, label, term, value }: LegendRowProps) {
  return (
    <div className="flex items-center gap-2">
      <span aria-hidden="true" className={`h-0.5 w-3 rounded-full ${color}`} />
      <dt className="flex-1 text-ink-soft">
        <Label text={label} term={term} />
      </dt>
      <dd className="font-medium">{value}</dd>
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
