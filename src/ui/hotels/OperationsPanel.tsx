import { setHotelPolicies } from '../../core/hotelActions';
import {
  ALL_YEAR,
  forecastMonths,
  forecastSettledYear,
  getDeadMonths,
  getDestination,
  getExpectedRating,
  getMonthlyWear,
  type HotelContext,
} from '../../core/hotel';
import { useGameStore } from '../../store/gameStore';
import type { GameState, Hotel, HotelGroup, HotelPolicies } from '../../types';
import { Button } from '../components/Button';
import { Choices } from '../components/Choices';
import { OptionList } from '../components/OptionList';
import { SignedValue } from '../components/SignedValue';
import { formatRating, formatSignedShortEuros } from '../format';
import { describeMonths } from './hotelText';
import { PriceEditor } from './PriceEditor';

interface OperationsPanelProps {
  game: GameState;
  group: HotelGroup;
  hotel: Hotel;
  context: HotelContext;
}

/** Réglages de tous les jours : prix, équipe, entretien et réservations. */
export function OperationsPanel({ game, group, hotel, context }: OperationsPanelProps) {
  const act = useGameStore((store) => store.act);
  const { policies } = hotel;
  const { services, upkeeps, channels } = context.data;
  // Les prévisions portent sur une année normale, sans les travaux en cours.
  const idle: Hotel = { ...hotel, project: null };
  const settledProfit = forecastSettledYear(idle, context).operatingProfit;

  const applyTo = (hotelIds: string[], next: HotelPolicies) =>
    act((state) => setHotelPolicies(state, hotelIds, next));
  const change = (changes: Partial<HotelPolicies>) =>
    applyTo([hotel.id], { ...policies, ...changes });

  const applyChange = (changes: Partial<HotelPolicies>): Hotel => ({
    ...idle,
    policies: { ...policies, ...changes },
  });
  /** Bénéfice annuel en plus ou en moins, une fois que la note aura suivi le réglage. */
  const renderDifference = (changes: Partial<HotelPolicies>) => {
    const difference =
      forecastSettledYear(applyChange(changes), context).operatingProfit - settledProfit;
    return Math.abs(difference) < 1 ? (
      <span className="text-ink-soft">Choix actuel</span>
    ) : (
      <SignedValue value={difference}>{formatSignedShortEuros(difference)}/an</SignedValue>
    );
  };
  /** Points d'état perdus en un an, à l'occupation prévue. */
  const getYearlyWear = (upkeepId: string): number => {
    const changed = applyChange({ upkeepId });
    const { occupancy } = forecastSettledYear(changed, context);
    return Math.round(getMonthlyWear(changed, occupancy, context) * 12 * 100);
  };

  const deadMonths = getDeadMonths(getDestination(context.data, hotel));
  const others = group.hotels.filter(({ id }) => id !== hotel.id);
  const isEverywhere = others.every(
    (other) => JSON.stringify(other.policies) === JSON.stringify(policies),
  );

  return (
    <div className="space-y-9">
      <Forecast hotel={idle} context={context} settledProfit={settledProfit} />
      <PriceEditor
        hotel={idle}
        context={context}
        month={game.month}
        onChange={(prices) => change({ prices })}
      />
      <OptionList
        legend="Équipe"
        options={services.map(({ id, name, description }) => ({
          value: id,
          name,
          description,
          aside: (
            <>
              <span className="block font-medium">
                Note {formatRating(getExpectedRating(applyChange({ serviceId: id }), context))}
              </span>
              {renderDifference({ serviceId: id })}
            </>
          ),
        }))}
        selected={policies.serviceId}
        onSelect={(serviceId) => change({ serviceId })}
      />
      <OptionList
        legend="Réservations"
        options={channels.map(({ id, name, description }) => ({
          value: id,
          name,
          description,
          aside: renderDifference({ channelId: id }),
        }))}
        selected={policies.channelId}
        onSelect={(channelId) => change({ channelId })}
      />
      <OptionList
        legend="Entretien"
        options={upkeeps.map(({ id, name, description }) => ({
          value: id,
          name,
          description,
          aside: (
            <>
              <span className="block font-medium">État −{getYearlyWear(id)}/an</span>
              {renderDifference({ upkeepId: id })}
            </>
          ),
        }))}
        selected={policies.upkeepId}
        onSelect={(upkeepId) => change({ upkeepId })}
      />
      {deadMonths.length > 0 && (
        <div>
          <Choices
            legend={`Mois morts\u00a0: ${describeMonths(deadMonths)}`}
            options={[
              { value: 'open', label: 'Rester ouvert' },
              { value: 'closed', label: 'Fermer l’hôtel' },
            ]}
            selected={policies.isClosedOffSeason ? 'closed' : 'open'}
            onSelect={(value) => change({ isClosedOffSeason: value === 'closed' })}
          />
          <p className="mt-3 text-sm text-ink-soft">
            {policies.isClosedOffSeason ? 'Rouvrir' : 'Fermer'} changerait le bénéfice de{' '}
            {renderDifference({ isClosedOffSeason: !policies.isClosedOffSeason })}.
          </p>
        </div>
      )}
      {others.length > 0 && (
        <Button
          className="w-full"
          disabled={isEverywhere}
          onClick={() => applyTo(group.hotels.map(({ id }) => id), policies)}
        >
          {isEverywhere
            ? 'Tous tes hôtels ont ces réglages'
            : `Appliquer ces réglages à mes ${group.hotels.length} hôtels`}
        </Button>
      )}
    </div>
  );
}

/** Bénéfice d'une année normale : tout de suite, puis quand la note aura suivi les réglages. */
function Forecast({
  hotel,
  context,
  settledProfit,
}: {
  hotel: Hotel;
  context: HotelContext;
  settledProfit: number;
}) {
  const profit = forecastMonths(hotel, ALL_YEAR, context).operatingProfit;
  const rating = getExpectedRating(hotel, context);
  return (
    <section aria-live="polite" className="grid grid-cols-2 gap-4 rounded-2xl bg-raised p-4">
      <div>
        <h3 className="text-sm text-ink-soft">Bénéfice par an</h3>
        <p className="mt-1 text-lg font-semibold tabular-nums">
          <SignedValue value={profit}>{formatSignedShortEuros(profit)}</SignedValue>
        </p>
        <p className="text-xs text-ink-soft">avec la note actuelle</p>
      </div>
      <div>
        <h3 className="text-sm text-ink-soft">À terme</h3>
        <p className="mt-1 text-lg font-semibold tabular-nums">
          <SignedValue value={settledProfit}>{formatSignedShortEuros(settledProfit)}</SignedValue>
        </p>
        <p className="text-xs text-ink-soft">avec une note de {formatRating(rating)}</p>
      </div>
    </section>
  );
}
