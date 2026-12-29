import { useState, type ReactNode } from 'react';
import type { HotelContext } from '../../core/hotel';
import { getPurchaseQuote } from '../../core/hotelActions';
import type { GameState, Hotel, HotelGroup, HotelListing } from '../../types';
import { AssetList } from '../components/AssetCard';
import { Button } from '../components/Button';
import { DrawerRow } from '../components/DrawerRow';
import { SignedValue } from '../components/SignedValue';
import {
  formatRating,
  formatRooms,
  formatShortEuros,
  formatSignedShortEuros,
} from '../format';
import { DEFAULT_LOAN, toFinancing } from './FinancingPicker';
import { describePlace, describeStatus, isWornOut } from './hotelText';
import { Laurels } from './Laurels';

/** Au-delà, la liste se replie : un grand groupe reste lisible. */
const SHORT_LIST_LENGTH = 6;

interface HotelsSectionProps {
  game: GameState;
  group: HotelGroup;
  onOpen: (hotelId: string) => void;
}

/** Place dans la liste : d'abord les hôtels à rénover, puis ceux en travaux, puis les autres. */
const getListRank = (hotel: Hotel): number => {
  if (hotel.project) return 1;
  return isWornOut(hotel) ? 0 : 2;
};

export function HotelsSection({ game, group, onOpen }: HotelsSectionProps) {
  const [isLong, setIsLong] = useState(false);
  const hotels = [...group.hotels].sort((a, b) => getListRank(a) - getListRank(b));
  const shown = isLong ? hotels : hotels.slice(0, SHORT_LIST_LENGTH);
  return (
    <ListSection title="Tes hôtels">
      {hotels.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line px-6 py-8 text-center text-pretty text-ink-soft">
          Rien encore. Ta première adresse est peut-être dans les annonces ci-dessous.
        </p>
      ) : (
        <AssetList>
          {shown.map((hotel) => (
            <HotelRow
              key={hotel.id}
              hotel={hotel}
              month={game.month}
              onOpen={() => onOpen(hotel.id)}
            />
          ))}
        </AssetList>
      )}
      {hotels.length > SHORT_LIST_LENGTH && (
        <Button className="mt-3 w-full" aria-expanded={isLong} onClick={() => setIsLong(!isLong)}>
          {isLong ? 'Réduire la liste' : `Voir tes ${hotels.length} hôtels`}
        </Button>
      )}
    </ListSection>
  );
}

function HotelRow({ hotel, month, onOpen }: { hotel: Hotel; month: number; onOpen: () => void }) {
  const profit = hotel.recentMonths.at(-1)?.operatingProfit;
  return (
    <DrawerRow
      title={
        <>
          {hotel.name} <Laurels count={hotel.laurels} />
        </>
      }
      value={formatRating(hotel.rating)}
      subtitle={`${describePlace(hotel)} · ${formatRooms(hotel.rooms)}`}
      note={
        profit !== undefined && (
          <SignedValue value={profit}>{formatSignedShortEuros(profit)}</SignedValue>
        )
      }
      status={describeStatus(hotel, month)}
      onOpen={onOpen}
    />
  );
}

interface ListingsSectionProps extends HotelsSectionProps {
  context: HotelContext;
}

/** Hôtels à vendre, du moins cher au plus cher. */
export function ListingsSection({ game, group, context, onOpen }: ListingsSectionProps) {
  const listings = [...group.listings].sort((a, b) => a.price - b.price);
  return (
    <ListSection title="À vendre">
      {listings.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line px-6 py-8 text-center text-pretty text-ink-soft">
          Aucune annonce ce mois-ci. Le marché bouge vite, reviens bientôt.
        </p>
      ) : (
        <AssetList>
          {listings.map((listing) => (
            <ListingRow
              key={listing.id}
              listing={listing}
              // Le mois de la fondation, toutes les annonces sont nouvelles : autant ne rien dire.
              isNew={listing.listedMonth === game.month && game.month > group.foundedMonth}
              treasury={group.cash}
              context={context}
              onOpen={() => onOpen(listing.id)}
            />
          ))}
        </AssetList>
      )}
    </ListSection>
  );
}

function ListingRow({
  listing,
  isNew,
  treasury,
  context,
  onOpen,
}: {
  listing: HotelListing;
  isNew: boolean;
  treasury: number;
  context: HotelContext;
  onOpen: () => void;
}) {
  const { price, fees, maxLoan } = getPurchaseQuote(listing, DEFAULT_LOAN.durationMonths, context);
  const isAffordable = price + fees - toFinancing(DEFAULT_LOAN, maxLoan).borrowed <= treasury;
  return (
    <DrawerRow
      title={listing.name}
      value={formatShortEuros(price)}
      subtitle={`${describePlace(listing)} · ${formatRooms(listing.rooms)}`}
      status={[isNew && 'Nouveau', isAffordable && 'À ta portée'].filter(Boolean).join(' · ')}
      onOpen={onOpen}
    />
  );
}

export function ListSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 px-1 text-sm text-ink-soft">{title}</h2>
      {children}
    </section>
  );
}
