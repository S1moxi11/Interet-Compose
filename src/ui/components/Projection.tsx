import { projectSavings } from '../../core/finance';
import { GAME_DATA, requireAsset } from '../../core/gameData';
import { buildChart } from '../chart';
import { formatEuros, formatPercent } from '../format';
import { useChartPointer } from './Chart';

const YEARS = 10;

/**
 * Ce que devient, année après année, une dépense de tous les mois : l'argent seul, ou placé en
 * bourse. `monthlyAmount` est positif si le joueur dépense plus, négatif s'il économise.
 */
export function Projection({ monthlyAmount }: { monthlyAmount: number }) {
  const { securityAssetId } = GAME_DATA.retirement.passive;
  const { annualReturn } = requireAsset(GAME_DATA, securityAssetId, 'security');
  const amount = Math.abs(monthlyAmount);
  const isExpense = monthlyAmount > 0;
  const years = projectSavings(amount, annualReturn, YEARS);
  const { index, isPointed, handlers } = useChartPointer(YEARS);
  const { year, saved, invested } = years[index];

  const savedValues = years.map((point) => point.saved);
  const investedValues = years.map((point) => point.invested);
  const lines = [
    { id: 'invested', color: 'text-gain', chart: buildChart(investedValues, investedValues) },
    { id: 'saved', color: 'text-ink-soft', chart: buildChart(savedValues, investedValues) },
  ];
  const savedLabel = isExpense ? 'Dépensés' : 'Mis de côté';
  const investedLabel = isExpense ? 'Placés en bourse, ils vaudraient' : 'Placés en bourse';

  return (
    <section aria-label="Projection sur dix ans" className="mt-5 rounded-2xl bg-raised p-4">
      <p className="text-sm text-ink-soft tabular-nums">
        <span className="font-medium text-ink">
          {formatEuros(amount)} de {isExpense ? 'plus' : 'moins'} par mois
        </span>
        , {year === 0 ? 'aujourd’hui' : `au bout de ${year === 1 ? 'un an' : `${year} ans`}`}
      </p>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Années écoulées"
        aria-valuemin={0}
        aria-valuemax={YEARS}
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
            style={{ left: `${index * (100 / YEARS)}%` }}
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
        <Row label={investedLabel} color="bg-gain" value={invested} />
        <Row label={savedLabel} color="bg-ink-soft" value={saved} />
      </dl>
      <p className="mt-2 text-xs text-ink-soft">
        À {formatPercent(annualReturn)} par an en moyenne, avant impôt.
      </p>
    </section>
  );
}

function Row({ label, color, value }: { label: string; color: string; value: number }) {
  return (
    <div className="flex items-center gap-2">
      <span aria-hidden="true" className={`h-0.5 w-3 rounded-full ${color}`} />
      <dt className="flex-1 text-ink-soft">{label}</dt>
      <dd className="font-medium">{formatEuros(value)}</dd>
    </div>
  );
}
