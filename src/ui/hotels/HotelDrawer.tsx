import { useState } from 'react';
import {
  ALL_YEAR,
  forecastMonth,
  getExpectedRating,
  isUnderConstruction,
  type HotelContext,
} from '../../core/hotel';
import type { GameState, Hotel, HotelGroup } from '../../types';
import { Dialog } from '../components/Dialog';
import { MonthBars } from '../components/MonthBars';
import { PillTabs } from '../components/PillTabs';
import { Render } from '../components/Render';
import { SignedValue } from '../components/SignedValue';
import {
  formatRating,
  formatRooms,
  formatSignedShortEuros,
  formatWholePercent,
} from '../format';
import { getHotelRender } from '../renders';
import { HotelFinancePanel } from './HotelFinancePanel';
import { describePlace, describeStatus, getStyleName } from './hotelText';
import { Laurels } from './Laurels';
import { OperationsPanel } from './OperationsPanel';
import { WorksPanel } from './WorksPanel';

type Panel = 'operations' | 'works' | 'finance';

const PANELS: { value: Panel; label: string }[] = [
  { value: 'operations', label: 'Exploitation' },
  { value: 'works', label: 'Travaux' },
  { value: 'finance', label: 'Finances' },
];

interface HotelDrawerProps {
  game: GameState;
  group: HotelGroup;
  hotel: Hotel;
  context: HotelContext;
  onClose: () => void;
}

/** Tout ce qu'on peut savoir et décider sur un hôtel. */
export function HotelDrawer({ game, group, hotel, context, onClose }: HotelDrawerProps) {
  const isUnopened = isUnderConstruction(hotel);
  const [panel, setPanel] = useState<Panel>(isUnopened ? 'works' : 'operations');
  const status = describeStatus(hotel, game.month);

  return (
    <Dialog
      title={hotel.name}
      eyebrow={`${describePlace(hotel)} · ${formatRooms(hotel.rooms)}`}
      onClose={onClose}
      isDrawer
      isWide
    >
      <p className="flex items-center gap-2 text-sm text-ink-soft">
        {getStyleName(hotel.styleId)}
        <Laurels count={hotel.laurels} />
      </p>
      {status && <p className="mt-2 text-sm font-medium">{status}</p>}
      {/* Un hôtel en construction n'est encore qu'un projet. */}
      <Render
        name={getHotelRender(hotel.stars)}
        className={`mt-5 ${isUnopened ? 'opacity-40' : ''}`}
      />
      {!isUnopened && <KeyFigures hotel={hotel} context={context} month={game.month} />}
      <PillTabs
        label="Sujet"
        className="mt-7 mb-6 -ml-1"
        options={PANELS}
        selected={panel}
        onSelect={setPanel}
      />
      {/* La clé rejoue l'animation à chaque onglet. */}
      <div key={panel} className="animate-rise">
        {panel === 'operations' && (
          <OperationsPanel game={game} group={group} hotel={hotel} context={context} />
        )}
        {panel === 'works' && <WorksPanel game={game} hotel={hotel} context={context} />}
        {panel === 'finance' && <HotelFinancePanel game={game} hotel={hotel} context={context} />}
      </div>
    </Dialog>
  );
}

function KeyFigures({
  hotel,
  context,
  month,
}: {
  hotel: Hotel;
  context: HotelContext;
  month: number;
}) {
  const idle: Hotel = { ...hotel, project: null };
  const year = ALL_YEAR.map((calendarMonth) => forecastMonth(idle, calendarMonth, context));
  const target = getExpectedRating(hotel, context);
  const change = target - hotel.rating;
  const lastYear = hotel.recentMonths.slice(-12);
  const profit = lastYear.reduce((total, { operatingProfit }) => total + operatingProfit, 0);
  return (
    <>
      <dl className="mt-6 grid grid-cols-2 gap-4">
        <div>
          <dt className="text-sm text-ink-soft">Note des clients</dt>
          <dd className="mt-0.5 text-4xl font-semibold tracking-tight tabular-nums">
            {formatRating(hotel.rating)}
          </dd>
          {Math.abs(change) >= 0.1 && (
            <dd className="mt-1 text-sm">
              <SignedValue value={change}>
                {change > 0 ? 'Monte' : 'Descend'} vers {formatRating(target)}
              </SignedValue>
            </dd>
          )}
        </div>
        <div>
          <dt className="text-sm text-ink-soft">
            {lastYear.length < 12 ? 'Bénéfice jusqu’ici' : 'Bénéfice sur 12 mois'}
          </dt>
          <dd className="mt-0.5 text-2xl leading-10 font-semibold tracking-tight tabular-nums">
            <SignedValue value={profit}>{formatSignedShortEuros(profit)}</SignedValue>
          </dd>
        </div>
      </dl>
      <div className="mt-7">
        <MonthBars
          label="Occupation prévue, mois par mois"
          values={year.map(({ occupancy }) => occupancy)}
          currentMonth={month % 12}
          describe={(calendarMonth) => {
            const { isClosed, occupancy, operatingProfit } = year[calendarMonth];
            const profitText = formatSignedShortEuros(operatingProfit);
            return isClosed
              ? `Fermé, ${profitText}`
              : `${formatWholePercent(occupancy)} occupé, ${profitText}`;
          }}
        />
      </div>
    </>
  );
}
