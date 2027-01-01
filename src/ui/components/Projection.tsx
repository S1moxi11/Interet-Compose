import { projectSavings } from '../../core/finance';
import { GAME_DATA, requireAsset } from '../../core/gameData';
import { buildChart } from '../chart';
import { formatEuros, formatPercent } from '../format';
import { LegendRow, useChartPointer } from './Chart';

interface ProjectionProps {
  /** La somme en question, par exemple « 60 € de plus par mois ». */
  title: string;
  monthlyAmount: number;
  years: number;
  annualRate: number;
  /** Versements que le placement accepte en tout, s'il a un plafond. */
  maxDeposits?: number;
  savedLabel: string;
  investedLabel: string;
  /** Hypothèses du calcul, sous les montants. */
  note: string;
}

/** Ce que devient une somme de tous les mois, année après année : l'argent seul, ou placé. */
export function Projection({
  title,
  monthlyAmount,
  years,
  annualRate,
  maxDeposits,
  savedLabel,
  investedLabel,
  note,
}: ProjectionProps) {
  const points = projectSavings(monthlyAmount, annualRate, years, maxDeposits);
  const { index, isPointed, handlers } = useChartPointer(years);
  const { year, saved, invested } = points[index];

  const savedValues = points.map((point) => point.saved);
  const investedValues = points.map((point) => point.invested);
  const scale = [...savedValues, ...investedValues];
  const isGain = annualRate >= 0;
  const lines = [
    {
      id: 'invested',
      color: isGain ? 'text-gain' : 'text-loss',
      chart: buildChart(investedValues, scale),
    },
    { id: 'saved', color: 'text-ink-soft', chart: buildChart(savedValues, scale) },
  ];

  return (
    <section
      aria-label={`Projection sur ${years}\u00a0ans`}
      className="mt-5 rounded-2xl bg-raised p-4"
    >
      <p className="text-sm text-ink-soft tabular-nums">
        <span className="font-medium text-ink">{title}</span>,{' '}
        {year === 0 ? 'aujourd’hui' : `au bout de ${year === 1 ? 'un an' : `${year}\u00a0ans`}`}
      </p>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Années écoulées"
        aria-valuemin={0}
        aria-valuemax={years}
        aria-valuenow={year}
        aria-valuetext={`${year} ans. ${savedLabel}\u00a0: ${formatEuros(saved)}. ${investedLabel}\u00a0: ${formatEuros(invested)}.`}
        {...handlers}
        className="relative mt-3 h-20 cursor-crosshair touch-pan-y rounded-lg"
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 size-full animate-reveal [animation-delay:300ms]"
        >
          {lines.map(({ id, color, chart }) => (
            <path
              key={id}
              d={chart.linePath}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              className={color}
            />
          ))}
        </svg>
        {isPointed && (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 w-px bg-ink-soft/50"
            style={{ left: `${index * (100 / years)}%` }}
          />
        )}
        {lines.map(({ id, color, chart }) => (
          <span
            key={id}
            aria-hidden="true"
            className={`absolute size-2 -translate-1/2 animate-fade rounded-full bg-current ring-2 ring-raised [animation-delay:900ms] ${color}`}
            style={{ left: `${chart.positions[index].x}%`, top: `${chart.positions[index].y}%` }}
          />
        ))}
      </div>
      <dl className="mt-3 space-y-1 text-sm tabular-nums">
        <LegendRow
          color={isGain ? 'bg-gain' : 'bg-loss'}
          label={investedLabel}
          value={formatEuros(invested)}
        />
        <LegendRow color="bg-ink-soft" label={savedLabel} value={formatEuros(saved)} />
      </dl>
      <p className="mt-2 text-xs text-pretty text-ink-soft">{note}</p>
    </section>
  );
}

/** Dix ans d'une dépense de tous les mois, ou d'une économie si `monthlyAmount` est négatif. */
export function SpendingProjection({ monthlyAmount }: { monthlyAmount: number }) {
  const { securityAssetId } = GAME_DATA.retirement.passive;
  const { annualReturn } = requireAsset(GAME_DATA, securityAssetId, 'security');
  const amount = Math.abs(monthlyAmount);
  const isExpense = monthlyAmount > 0;
  return (
    <Projection
      title={`${formatEuros(amount)} de ${isExpense ? 'plus' : 'moins'} par mois`}
      monthlyAmount={amount}
      years={10}
      annualRate={annualReturn}
      savedLabel={isExpense ? 'Dépensés' : 'Mis de côté'}
      investedLabel={isExpense ? 'Placés en bourse, ils vaudraient' : 'Placés en bourse'}
      note={`À ${formatPercent(annualReturn)} par an en moyenne, avant impôt et inflation.`}
    />
  );
}
