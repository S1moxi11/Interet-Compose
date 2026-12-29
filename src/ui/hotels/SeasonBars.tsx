import type { Destination } from '../../types';
import { MonthBars } from '../components/MonthBars';
import { SignedValue } from '../components/SignedValue';
import { formatSignedPercent } from '../format';
import { describeTrend } from './hotelText';

interface SeasonBarsProps {
  destination: Destination;
  /** Mode du moment, en part de demande. */
  trend: number;
  month: number;
}

/** Une ville en un coup d'œil : son caractère, sa mode et ses saisons. */
export function SeasonBars({ destination, trend, month }: SeasonBarsProps) {
  const { name, description, season } = destination;
  const busiest = Math.max(...season);
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-medium">{name}</h3>
        <p className="text-sm">
          {describeTrend(trend)}{' '}
          <SignedValue value={Math.round(trend * 100)}>
            {formatSignedPercent(Math.round(trend * 100) / 100)}
          </SignedValue>
        </p>
      </div>
      <p className="mt-1 mb-5 text-sm text-pretty text-ink-soft">{description}</p>
      <MonthBars
        label={`Fréquentation à ${name}, mois par mois`}
        values={season.map((level) => level / busiest)}
        currentMonth={month % 12}
        describe={(calendarMonth) => describeSeasonLevel(season[calendarMonth])}
      />
    </section>
  );
}

const describeSeasonLevel = (level: number): string => {
  const change = Math.round((level - 1) * 100) / 100;
  return change === 0
    ? 'Fréquentation moyenne'
    : `${formatSignedPercent(change)} par rapport à la moyenne`;
};
