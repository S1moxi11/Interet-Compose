import { useMemo, useState } from 'react';
import { GAME_DATA } from '../../core/gameData';
import { getHotelContext } from '../../core/hotelGroup';
import type { GameState, HotelGroup } from '../../types';
import { AssetList } from '../components/AssetCard';
import { Button } from '../components/Button';
import { LockedRow } from '../components/LockedRow';
import { BuildDrawer } from './BuildDrawer';
import { FoundationForm } from './FoundationForm';
import { GroupDebt } from './GroupDebt';
import { Climate, Ranking, YearlyResults } from './GroupInsights';
import { GroupMonth, GroupNews, GroupValue, Treasury } from './GroupOverview';
import { Headquarters } from './Headquarters';
import { HotelDrawer } from './HotelDrawer';
import { HotelsSection, ListingsSection } from './HotelLists';
import { ListingDrawer } from './ListingDrawer';

/** Onglet « Hôtels » : fonder le groupe, puis le diriger. */
export function HotelsView({ game }: { game: GameState }) {
  return game.hotelGroup ? (
    <GroupView game={game} group={game.hotelGroup} />
  ) : (
    <FoundationForm game={game} />
  );
}

function GroupView({ game, group }: { game: GameState; group: HotelGroup }) {
  const { priceLevel } = game.market;
  const context = useMemo(
    () => getHotelContext(group, priceLevel, GAME_DATA.hotels),
    [group, priceLevel],
  );
  /** Un hôtel acheté garde l'identifiant de son annonce : son tiroir s'ouvre aussitôt. */
  const [openId, setOpenId] = useState<string | null>(null);
  const [isBuilding, setIsBuilding] = useState(false);

  const props = { game, group, context };
  const hotel = group.hotels.find(({ id }) => id === openId);
  const listing = group.listings.find(({ id }) => id === openId);
  const close = () => setOpenId(null);
  const { construction } = context.data.rules;

  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
      <div className="flex min-w-0 flex-col gap-4">
        <GroupValue {...props} />
        <GroupNews {...props} />
        <Treasury {...props} />
        <GroupDebt {...props} />
        {group.lastReport && <GroupMonth month={game.month} report={group.lastReport} />}
      </div>
      <div className="flex min-w-0 flex-col gap-8">
        <HotelsSection game={game} group={group} onOpen={setOpenId} />
        <ListingsSection {...props} onOpen={setOpenId} />
        {game.unlockedLevel >= construction.unlockLevel ? (
          <>
            <Button className="min-h-14 w-full" onClick={() => setIsBuilding(true)}>
              Construire un hôtel
            </Button>
            <Headquarters {...props} />
          </>
        ) : (
          <AssetList>
            <LockedRow
              title="Construire un hôtel"
              description="Choisis la ville, les étoiles, le style et le nom\u00a0: un hôtel neuf, dessiné par toi."
              level={construction.unlockLevel}
              game={game}
            />
            <Headquarters {...props} />
          </AssetList>
        )}
      </div>
      <div className="grid gap-4 lg:col-span-2 lg:grid-cols-3 lg:items-start">
        <Ranking {...props} />
        <Climate {...props} />
        <YearlyResults years={group.years} />
      </div>

      {hotel ? (
        <HotelDrawer key={hotel.id} {...props} hotel={hotel} onClose={close} />
      ) : listing ? (
        <ListingDrawer
          key={listing.id}
          game={game}
          listing={listing}
          context={context}
          onClose={close}
        />
      ) : (
        isBuilding && <BuildDrawer {...props} onClose={() => setIsBuilding(false)} />
      )}
    </div>
  );
}
