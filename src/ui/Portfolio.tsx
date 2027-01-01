import { FLAT_TAX_RATE } from '../core/finance';
import { GAME_DATA } from '../core/gameData';
import { countRooms, getGroupValue, getOpenedHotels } from '../core/hotelGroup';
import { sellSecurity } from '../core/securities';
import { isAssetUnlocked } from '../core/unlocks';
import { getDeductibleLosses } from '../core/wealth';
import { useGameStore } from '../store/gameStore';
import type {
  AssetDefinition,
  CheckingAsset,
  GameState,
  HotelGroupAsset,
  MonthlySnapshot,
  SavingsAsset,
  SecurityAsset,
} from '../types';
import { getChange, getPricePoints, keepLastMonths } from './chart';
import { AssetCard, AssetList, Facts } from './components/AssetCard';
import { BusinessCard } from './components/BusinessCard';
import { Button } from './components/Button';
import { HistoryChart } from './components/Chart';
import { LockedRow } from './components/LockedRow';
import { PeaCard } from './components/PeaCard';
import { RealEstateCard } from './components/RealEstateCard';
import { SignedValue } from './components/SignedValue';
import { TradePanel } from './components/TradePanel';
import {
  floorToCents,
  formatCents,
  formatEuros,
  formatPercent,
  formatRooms,
  formatSignedCents,
  formatSignedEuros,
  formatSignedPercent,
  formatUnits,
} from './format';
import { describeSecuritySale, getRiskLabel } from './messages';

interface PortfolioProps {
  game: GameState;
  history: MonthlySnapshot[];
  onOpenHotels: () => void;
  onOpenAutoInvest: () => void;
}

export function Portfolio({ game, history, onOpenHotels, onOpenAutoInvest }: PortfolioProps) {
  const unlocked = GAME_DATA.assets.filter((asset) => isAssetUnlocked(asset, game.unlockedLevel));
  const locked = GAME_DATA.assets.filter((asset) => !isAssetUnlocked(asset, game.unlockedLevel));

  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 px-1 text-sm text-ink-soft">Tes placements</h2>
        <AssetList>
          {unlocked.map((asset) => (
            <UnlockedAsset
              key={asset.id}
              asset={asset}
              game={game}
              history={history}
              onOpenHotels={onOpenHotels}
              onOpenAutoInvest={onOpenAutoInvest}
            />
          ))}
        </AssetList>
      </section>
      {locked.length > 0 && (
        <section>
          <h2 className="mb-3 px-1 text-sm text-ink-soft">À débloquer</h2>
          <AssetList>
            {locked.map(({ id, name, description, unlockLevel }) => (
              <LockedRow
                key={id}
                title={name}
                description={description}
                level={unlockLevel}
                game={game}
              />
            ))}
          </AssetList>
        </section>
      )}
    </div>
  );
}

function UnlockedAsset({
  asset,
  game,
  history,
  onOpenHotels,
  onOpenAutoInvest,
}: PortfolioProps & { asset: AssetDefinition }) {
  switch (asset.kind) {
    case 'checking':
      return <CheckingCard asset={asset} game={game} onOpenAutoInvest={onOpenAutoInvest} />;
    case 'savings':
      return <SavingsCard asset={asset} game={game} />;
    case 'security':
      return <SecurityCard asset={asset} game={game} history={history} />;
    case 'realEstate':
      return <RealEstateCard asset={asset} game={game} history={history} />;
    case 'pea':
      return <PeaCard asset={asset} game={game} />;
    case 'business':
      return <BusinessCard asset={asset} game={game} />;
    case 'hotelGroup':
      return <HotelGroupCard asset={asset} game={game} onOpenHotels={onOpenHotels} />;
  }
}

/** Le groupe hôtelier a son propre onglet : le portefeuille n'en montre que la valeur. */
function HotelGroupCard({
  asset,
  game,
  onOpenHotels,
}: {
  asset: HotelGroupAsset;
  game: GameState;
  onOpenHotels: () => void;
}) {
  const { hotelGroup: group, market } = game;
  const hotels = group ? getOpenedHotels(group) : [];
  return (
    <AssetCard
      name={group?.name ?? asset.name}
      description={asset.description}
      subtitle={
        group
          ? `${hotels.length} hôtel${hotels.length > 1 ? 's' : ''}, ${formatRooms(countRooms(hotels))}`
          : 'Pas encore fondé'
      }
      value={group ? getGroupValue(group, market.priceLevel, GAME_DATA.hotels) : 0}
    >
      <Button className="mt-5 w-full" onClick={onOpenHotels}>
        {group ? 'Diriger mon groupe' : 'Découvrir l’hôtellerie'}
      </Button>
    </AssetCard>
  );
}

interface CheckingCardProps {
  asset: CheckingAsset;
  game: GameState;
  onOpenAutoInvest: () => void;
}

function CheckingCard({ asset, game, onOpenAutoInvest }: CheckingCardProps) {
  return (
    <AssetCard
      name={asset.name}
      description={asset.description}
      subtitle="Disponible tout de suite"
      value={game.cash}
    >
      <Facts
        items={[
          { label: 'Rendement', value: '0\u00a0%' },
          { label: 'Découvert autorisé', value: formatEuros(asset.overdraftLimit) },
          { label: 'Taux du découvert', value: `${formatPercent(asset.overdraftAnnualRate)}/an` },
        ]}
      />
      <Button className="mt-5 w-full" onClick={onOpenAutoInvest}>
        {game.autoInvest ? 'Régler le placement automatique' : 'Placer l’argent en trop, chaque mois'}
      </Button>
    </AssetCard>
  );
}

function SavingsCard({ asset, game }: { asset: SavingsAsset; game: GameState }) {
  const { deposit, withdraw } = useGameStore.getState();
  const balance = game.savings[asset.id] ?? 0;
  const room = floorToCents(Math.max(0, asset.depositCap - balance));
  const isFull = room < 0.01;

  return (
    <AssetCard
      name={asset.name}
      description={asset.description}
      subtitle={`${formatPercent(asset.annualRate)}/an garanti`}
      value={balance}
      // Le premier placement du joueur : il doit trouver le bouton sans chercher.
      isOpenAtFirst={game.unlockedLevel === 1}
    >
      <Facts
        items={[
          { label: 'Rendement garanti', value: `${formatPercent(asset.annualRate)}/an` },
          {
            label: 'Plafond de versement',
            term: 'savings-cap',
            value: formatEuros(asset.depositCap),
          },
          { label: 'Encore possible', value: isFull ? 'Plafond atteint' : formatEuros(room) },
        ]}
      />
      <TradePanel
        assetName={asset.name}
        sides={[
          {
            tabLabel: 'Verser',
            label: 'Montant à verser',
            submitLabel: 'Verser sur le livret',
            max: Math.max(0, Math.min(game.cash, room)),
            maxLabel: 'Maximum possible',
            isDisabled: isFull || game.cash < 0.01,
            onSubmit: (amount) => deposit(asset.id, amount),
          },
          {
            tabLabel: 'Retirer',
            label: 'Montant à retirer',
            submitLabel: 'Remettre sur le compte courant',
            max: balance,
            maxLabel: 'Disponible sur le livret',
            isDisabled: balance < 0.01,
            onSubmit: (amount) => withdraw(asset.id, amount),
          },
        ]}
      />
    </AssetCard>
  );
}

/** Prix du moment et variation depuis le mois dernier. */
function PriceWithChange({ price, previousPrice }: { price: number; previousPrice?: number }) {
  const rate = previousPrice === undefined ? null : getChange(previousPrice, price).rate;
  return (
    <>
      {formatCents(price)}
      {rate !== null && (
        <>
          {' '}
          <SignedValue value={rate}>{formatSignedPercent(rate)}</SignedValue>
        </>
      )}
    </>
  );
}

function SecurityCard({
  asset,
  game,
  history,
}: Pick<PortfolioProps, 'game' | 'history'> & { asset: SecurityAsset }) {
  const { buyUnits, sellUnits } = useGameStore.getState();
  const price = game.market.prices[asset.id];
  const holding = game.holdings[asset.id];
  const value = holding ? holding.units * price : 0;
  const gain = holding ? value - holding.costBasis : 0;
  const deductibleLosses = asset.isListed ? getDeductibleLosses(game) : 0;
  const points = getPricePoints(history, asset.id);

  /** Convertit un montant en parts ; tout vendre ne laisse aucun reste dû aux arrondis. */
  const toUnits = (amount: number) =>
    holding && amount >= value ? holding.units : amount / price;

  return (
    <AssetCard
      name={asset.name}
      description={asset.description}
      subtitle={<PriceWithChange price={price} previousPrice={points.at(-2)?.value} />}
      value={value}
      note={
        holding && (
          <SignedValue value={gain}>{formatSignedPercent(gain / holding.costBasis)}</SignedValue>
        )
      }
      recentPrices={keepLastMonths(points, 12).map((point) => point.value)}
    >
      <div className="mt-5">
        <HistoryChart
          label={`Courbe du prix, ${asset.name}`}
          points={points}
          formatValue={formatCents}
          formatChange={formatSignedCents}
        />
      </div>
      <Facts
        items={[
          { label: 'Prix de la part', value: formatCents(price) },
          { label: 'Rendement typique', value: `${formatPercent(asset.annualReturn)}/an` },
          { label: 'Risque', value: getRiskLabel(asset.annualVolatility) },
          {
            label: 'Impôt à la vente',
            term: 'flat-tax',
            value: `${formatPercent(FLAT_TAX_RATE)} du gain`,
          },
          ...(holding
            ? [
                { label: 'Parts détenues', value: formatUnits(holding.units) },
                { label: 'Prix moyen payé', value: formatCents(holding.costBasis / holding.units) },
                { label: 'Total investi', value: formatEuros(holding.costBasis) },
                {
                  label: 'Gain ou perte',
                  // Expliquée ici quand il n'y a pas encore de perte reportée à montrer.
                  term:
                    asset.isListed && gain < 0 && deductibleLosses === 0
                      ? 'capital-losses'
                      : undefined,
                  value: (
                    <SignedValue value={gain}>
                      {formatSignedEuros(gain)} ({formatSignedPercent(gain / holding.costBasis)})
                    </SignedValue>
                  ),
                } as const,
              ]
            : []),
          ...(deductibleLosses > 0
            ? [
                {
                  label: 'Pertes à déduire',
                  term: 'capital-losses',
                  value: formatEuros(deductibleLosses),
                } as const,
              ]
            : []),
        ]}
      />
      <TradePanel
        assetName={asset.name}
        sides={[
          {
            tabLabel: 'Acheter',
            label: 'Montant à investir',
            submitLabel: `Acheter ${asset.name}`,
            max: Math.max(0, game.cash),
            maxLabel: 'Disponible sur ton compte',
            isDisabled: game.cash < 0.01,
            onSubmit: (amount) => buyUnits(asset.id, amount),
            renderDetail: (amount) =>
              `Dont ${formatCents(amount * asset.transactionFeeRate)} de frais de courtage.${
                asset.isListed && game.pea ? ' Ton PEA peut aussi l’accueillir\u00a0: ouvre sa ligne.' : ''
              }`,
          },
          {
            tabLabel: 'Vendre',
            label: 'Montant à vendre',
            submitLabel: `Vendre ${asset.name}`,
            max: value,
            maxLabel: 'Valeur détenue',
            isDisabled: !holding,
            onSubmit: (amount) => sellUnits(asset.id, toUnits(amount)),
            renderDetail: (amount) => {
              // Simule la vente avec le moteur : l'interface ne refait aucun calcul d'impôt.
              const preview = sellSecurity(game, asset.id, toUnits(amount));
              return preview.ok ? describeSecuritySale(game, preview.state, asset) : null;
            },
          },
        ]}
      />
    </AssetCard>
  );
}
