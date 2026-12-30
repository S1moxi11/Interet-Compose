import type { HotelContext } from '../../core/hotel';
import { countRooms, getOpenedHotels, getRanking } from '../../core/hotelGroup';
import type { GameState, HotelGroup } from '../../types';
import { CARD } from '../components/BudgetCard';
import { Label } from '../components/Explain';
import { Meter } from '../components/Meter';
import { SignedValue } from '../components/SignedValue';
import {
  formatPercent,
  formatRating,
  formatRooms,
  formatShortEuros,
  formatSignedPercent,
  getYear,
} from '../format';
import { describeMarketRate, describeTourism, describeTrend } from './hotelText';

interface InsightProps {
  game: GameState;
  group: HotelGroup;
  context: HotelContext;
}

/** Place parmi les groupes hôteliers, et le prochain à dépasser. */
export function Ranking({ game, group, context }: InsightProps) {
  const rooms = countRooms(getOpenedHotels(group));
  const { rank, groups } = getRanking(rooms, game.month, context.data);
  // `groups` est trié du plus grand au plus petit : le concurrent juste devant est au rang - 2.
  const ahead = groups[rank - 2];
  const behind = groups[rank - 1];
  const from = behind?.rooms ?? 0;
  const neighbours = [
    ...(ahead ? [{ position: rank - 1, name: ahead.name, rooms: ahead.rooms, isPlayer: false }] : []),
    { position: rank, name: group.name, rooms, isPlayer: true },
    ...(behind ? [{ position: rank + 1, name: behind.name, rooms: behind.rooms, isPlayer: false }] : []),
  ];
  return (
    <section className={CARD}>
      <h2 className="text-sm text-ink-soft">Classement des groupes hôteliers</h2>
      <p className="mt-1.5 text-3xl font-semibold tracking-tight tabular-nums">
        {rank === 1 ? '1ᵉʳ' : `${rank}ᵉ`}{' '}
        <span className="text-sm font-normal tracking-normal text-ink-soft">
          sur {groups.length + 1}
        </span>
      </p>
      {ahead ? (
        <>
          <p className="mt-5 mb-2.5 text-sm">
            Encore {formatRooms(ahead.rooms - rooms + 1)} pour dépasser {ahead.name}
          </p>
          <Meter
            label={`Vers le rang ${rank - 1}`}
            ratio={(rooms - from) / (ahead.rooms + 1 - from)}
            valueText={`${rooms} chambres sur ${ahead.rooms + 1}`}
          />
        </>
      ) : (
        <p className="mt-5 text-sm">Plus personne devant toi. Reste à garder ta place.</p>
      )}
      <ol className="mt-5 space-y-2 text-sm">
        {neighbours.map(({ position, name, rooms: count, isPlayer }) => (
          <li
            key={position}
            className={`flex gap-3 tabular-nums ${isPlayer ? 'font-medium' : 'text-ink-soft'}`}
          >
            <span className="w-5">{position}</span>
            <span className="min-w-0 flex-1 truncate">{name}</span>
            <span>{formatRooms(count)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

const TOURISM_ADVICE = {
  Porteuse: 'Les voyageurs dépensent, et les acheteurs d’hôtels aussi.',
  Normale: 'Rien à signaler.',
  'En baisse': 'Les chambres se remplissent moins bien. Garde de la trésorerie.',
  'En crise':
    'Les voyages s’effondrent, comme le prix des hôtels. Mauvais moment pour vendre, bon moment pour acheter.',
} as const;

/** Santé du tourisme, taux des crédits et mode des villes ouvertes au joueur. */
export function Climate({ game, group, context }: InsightProps) {
  const tourism = describeTourism(group.tourismIndex);
  const destinations = context.data.destinations
    .filter(({ unlockLevel }) => unlockLevel <= game.unlockedLevel)
    .map(({ id, name }) => ({ id, name, trend: Math.round((group.trends[id] ?? 0) * 100) / 100 }))
    .sort((a, b) => b.trend - a.trend);
  return (
    <section className={CARD}>
      <h2 className="text-sm text-ink-soft">Conjoncture du tourisme</h2>
      <p className="mt-1 font-medium">{tourism}</p>
      <p className="mt-0.5 text-sm text-pretty text-ink-soft">{TOURISM_ADVICE[tourism]}</p>
      <h3 className="mt-5 text-sm text-ink-soft">
        <Label text="Taux du marché" term="variable-rate" />
      </h3>
      <p className="mt-1 font-medium tabular-nums">{formatPercent(context.marketRate)}</p>
      <p className="mt-0.5 text-sm text-pretty text-ink-soft">{describeMarketRate(context)}</p>
      <ul className="mt-5 space-y-2 border-t border-line pt-5 text-sm">
        {destinations.map(({ id, name, trend }) => (
          <li key={id} className="flex gap-3">
            <span className="flex-1">{name}</span>
            <span className="text-ink-soft">{describeTrend(trend)}</span>
            <span className="w-12 text-right tabular-nums">
              <SignedValue value={trend}>{formatSignedPercent(trend)}</SignedValue>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const SHOWN_YEARS = 5;

/** Bilans des dernières années, du plus récent au plus ancien. */
export function YearlyResults({ years }: Pick<HotelGroup, 'years'>) {
  if (years.length === 0) {
    return null;
  }
  return (
    <section className={CARD}>
      <h2 className="mb-4 text-sm text-ink-soft">Bilans annuels</h2>
      <table className="w-full text-right text-sm tabular-nums">
        <thead className="text-xs text-ink-soft">
          <tr>
            <th scope="col" className="pb-2 text-left font-normal">
              Année
            </th>
            <th scope="col" className="pb-2 font-normal">
              Chiffre d’affaires
            </th>
            <th scope="col" className="pb-2 font-normal">
              Bénéfice
            </th>
            <th scope="col" className="pb-2 font-normal">
              Note
            </th>
          </tr>
        </thead>
        <tbody>
          {years
            .slice(-SHOWN_YEARS)
            .reverse()
            .map(({ month, revenue, operatingProfit, rating }) => (
              <tr key={month}>
                <th scope="row" className="py-1 text-left font-medium">
                  {getYear(month)}
                </th>
                <td className="py-1">{formatShortEuros(revenue)}</td>
                <td className="py-1">
                  <SignedValue value={operatingProfit}>
                    {operatingProfit > 0 && '+'}
                    {formatShortEuros(operatingProfit)}
                  </SignedValue>
                </td>
                <td className="py-1">{rating > 0 ? formatRating(rating) : 'Aucune'}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </section>
  );
}
