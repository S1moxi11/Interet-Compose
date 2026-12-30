import { useId, useState } from 'react';
import {
  forecastMonths,
  getDestination,
  getExpectedRating,
  getReferencePrice,
  getSeasonBand,
  getSeasonMonths,
  hasDynamicPricing,
  PRICE_RANGE,
  type HotelContext,
} from '../../core/hotel';
import type { Hotel, SeasonBand } from '../../types';
import { buildChart, getVerticalPosition } from '../chart';
import { Facts } from '../components/AssetCard';
import { PillTabs } from '../components/PillTabs';
import { SignedValue } from '../components/SignedValue';
import { Slider } from '../components/Slider';
import {
  formatEuros,
  formatRating,
  formatSignedShortEuros,
  formatWholePercent,
} from '../format';
import { describeMonths } from './hotelText';

const BANDS: { value: SeasonBand; label: string }[] = [
  { value: 'low', label: 'Basse' },
  { value: 'mid', label: 'Moyenne' },
  { value: 'high', label: 'Haute' },
];

/** Prix essayés pour tracer la courbe, en part du prix du marché. */
const PRICE_STEP = 0.05;
const RATIOS = Array.from(
  { length: Math.round((PRICE_RANGE.max - PRICE_RANGE.min) / PRICE_STEP) + 1 },
  (_, index) => PRICE_RANGE.min + index * PRICE_STEP,
);
const toPosition = (ratio: number): number =>
  ((ratio - PRICE_RANGE.min) / (PRICE_RANGE.max - PRICE_RANGE.min)) * 100;

interface PriceEditorProps {
  hotel: Hotel;
  context: HotelContext;
  month: number;
  onChange: (prices: Record<SeasonBand, number>) => void;
}

/** Prix de la nuit par saison : la courbe montre le bénéfice que chaque prix rapporterait. */
export function PriceEditor({ hotel, context, month, onChange }: PriceEditorProps) {
  const gradientId = useId();
  const destination = getDestination(context.data, hotel);
  const [band, setBand] = useState(getSeasonBand(destination, month % 12));
  /** Prix en cours de réglage, pas encore appliqué. */
  const [draft, setDraft] = useState<number | null>(null);

  const months = getSeasonMonths(destination, band);
  const { prices } = hotel.policies;
  const ratio = draft ?? prices[band];
  const priceAt = (value: number): Hotel => ({
    ...hotel,
    policies: { ...hotel.policies, prices: { ...prices, [band]: value } },
  });
  const forecastAt = (value: number) => {
    const { operatingProfit, occupancy } = forecastMonths(priceAt(value), months, context);
    return { profit: operatingProfit / months.length, occupancy };
  };

  const referencePrice = getReferencePrice(hotel, context);
  const bands = BANDS.filter(({ value }) => getSeasonMonths(destination, value).length > 0);
  if (hasDynamicPricing(context)) {
    return <DynamicPrices hotel={hotel} context={context} bands={bands} />;
  }

  const profits = RATIOS.map((value) => forecastAt(value).profit);
  const { linePath, areaPath } = buildChart(profits);
  const shown = forecastAt(ratio);
  const commit = () => {
    if (draft !== null && draft !== prices[band]) {
      onChange({ ...prices, [band]: draft });
    }
    setDraft(null);
  };

  return (
    <section>
      <h3 className="font-medium">Prix de la nuit</h3>
      <PillTabs
        label="Saison"
        className="mt-2 -ml-1"
        options={bands}
        selected={band}
        onSelect={(next) => {
          setDraft(null);
          setBand(next);
        }}
      />
      <p className="mt-1 text-sm text-ink-soft first-letter:uppercase">{describeMonths(months)}</p>

      <div className="mt-4 flex items-baseline justify-between gap-3">
        <p>
          <span className="text-3xl font-semibold tracking-tight tabular-nums">
            {formatEuros(referencePrice * ratio)}
          </span>{' '}
          <span className="text-sm text-ink-soft">la nuit</span>
        </p>
        <p className="text-right font-medium tabular-nums">
          <SignedValue value={shown.profit}>{formatSignedShortEuros(shown.profit)}</SignedValue>
          <span className="text-sm font-normal text-ink-soft"> /mois</span>
        </p>
      </div>

      {/* Les marges de 11 px alignent la courbe sur la pastille du curseur. */}
      <div aria-hidden="true" className="relative mx-[11px] mt-4 h-32">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0.16" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#${gradientId})`} />
          <path
            d={linePath}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {/* Sous cette ligne, l'hôtel perd de l'argent. */}
        {Math.min(...profits) < 0 && Math.max(...profits) > 0 && (
          <span
            className="absolute inset-x-0 border-t border-dashed border-ink-soft/40"
            style={{ top: `${getVerticalPosition(0, profits)}%` }}
          >
            <span className="absolute right-0 bottom-0.5 text-xs text-ink-soft">0&nbsp;€</span>
          </span>
        )}
        <span
          className="absolute inset-y-0 border-l border-dashed border-ink-soft/40"
          style={{ left: `${toPosition(1)}%` }}
        />
        <span
          className="absolute size-2.5 -translate-1/2 rounded-full bg-ink ring-4 ring-card"
          style={{
            left: `${toPosition(ratio)}%`,
            top: `${getVerticalPosition(shown.profit, profits)}%`,
          }}
        />
      </div>
      <Slider
        label="Prix de la nuit"
        valueText={`${formatEuros(referencePrice * ratio)}, ${formatSignedShortEuros(shown.profit)} par mois`}
        value={ratio}
        {...PRICE_RANGE}
        step={PRICE_STEP}
        onChange={setDraft}
        onCommit={commit}
      />
      <p className="relative mx-[11px] h-4 text-xs text-ink-soft tabular-nums">
        <span
          className="absolute -translate-x-1/2 whitespace-nowrap"
          style={{ left: `${toPosition(1)}%` }}
        >
          Prix du marché&nbsp;: {formatEuros(referencePrice)}
        </span>
      </p>

      <Facts
        items={[
          { label: 'Occupation', value: formatWholePercent(shown.occupancy) },
          {
            label: 'Note visée sur l’année',
            value: formatRating(getExpectedRating(priceAt(ratio), context)),
          },
        ]}
      />
    </section>
  );
}

function DynamicPrices({
  hotel,
  context,
  bands,
}: Pick<PriceEditorProps, 'hotel' | 'context'> & { bands: typeof BANDS }) {
  const destination = getDestination(context.data, hotel);
  const director = context.talents.find(({ effects }) => effects.hasDynamicPricing);
  return (
    <section>
      <h3 className="font-medium">Prix de la nuit</h3>
      <p className="mt-1 text-sm text-pretty text-ink-soft">
        {director?.name} choisit chaque mois le prix le plus rentable.
      </p>
      <Facts
        items={bands.map(({ value, label }) => ({
          label: `${label} saison`,
          value: formatEuros(
            forecastMonths(hotel, getSeasonMonths(destination, value), context).averagePrice,
          ),
        }))}
      />
    </section>
  );
}
