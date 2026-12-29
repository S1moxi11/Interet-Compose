import { GAME_DATA, getPlayerMetrics, sellSecurity } from '../core/engine';
import { getUnlockProgress, isAssetUnlocked } from '../core/unlocks';
import { useGameStore } from '../store/gameStore';
import type {
  AssetDefinition,
  CheckingAsset,
  GameState,
  MonthlySnapshot,
  SavingsAsset,
  SecurityAsset,
} from '../types';
import { getChange, getPricePoints, keepLastMonths } from './chart';
import { AssetCard, AssetList, ExpandableRow, Facts } from './components/AssetCard';
import { BusinessCard } from './components/BusinessCard';
import { HistoryChart } from './components/Chart';
import { RealEstateCard } from './components/RealEstateCard';
import { SignedValue } from './components/SignedValue';
import { TradePanel } from './components/TradePanel';
import { Requirements } from './components/Requirements';
import {
  floorToCents,
  formatCents,
  formatEuros,
  formatPercent,
  formatSignedCents,
  formatSignedEuros,
  formatSignedPercent,
  formatUnits,
} from './format';

interface PortfolioProps {
  game: GameState;
  history: MonthlySnapshot[];
}

export function Portfolio({ game, history }: PortfolioProps) {
  const unlocked = GAME_DATA.assets.filter((asset) => isAssetUnlocked(asset, game.unlockedLevel));
  const locked = GAME_DATA.assets.filter((asset) => !isAssetUnlocked(asset, game.unlockedLevel));

  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 px-1 text-sm text-ink-soft">Tes placements</h2>
        <AssetList>
          {unlocked.map((asset) => (
            <UnlockedAsset key={asset.id} asset={asset} game={game} history={history} />
          ))}
        </AssetList>
      </section>
      {locked.length > 0 && (
        <section>
          <h2 className="mb-3 px-1 text-sm text-ink-soft">À débloquer</h2>
          <AssetList>
            {locked.map((asset) => (
              <LockedAsset key={asset.id} asset={asset} game={game} />
            ))}
          </AssetList>
        </section>
      )}
    </div>
  );
}

function UnlockedAsset({ asset, game, history }: PortfolioProps & { asset: AssetDefinition }) {
  switch (asset.kind) {
    case 'checking':
      return <CheckingCard asset={asset} game={game} />;
    case 'savings':
      return <SavingsCard asset={asset} game={game} />;
    case 'security':
      return <SecurityCard asset={asset} game={game} history={history} />;
    case 'realEstate':
      return <RealEstateCard asset={asset} game={game} history={history} />;
    case 'business':
      return <BusinessCard asset={asset} game={game} />;
  }
}

function LockedAsset({ asset, game }: { asset: AssetDefinition; game: GameState }) {
  const isNextLevel = asset.unlockLevel === game.unlockedLevel + 1;
  return (
    <ExpandableRow
      title={asset.name}
      aside={
        <span className="flex shrink-0 items-center gap-2 text-sm text-ink-soft">
          <LockIcon />
          Niveau {asset.unlockLevel}
        </span>
      }
    >
      <p className="mb-5 text-sm text-pretty text-ink-soft">{asset.description}</p>
      {!isNextLevel && (
        <p className="mb-4 text-sm font-medium">
          Atteins d’abord le niveau {asset.unlockLevel - 1}, puis :
        </p>
      )}
      <Requirements items={getUnlockProgress(asset.unlockLevel, getPlayerMetrics(game))} />
    </ExpandableRow>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-4 shrink-0" role="img" aria-label="Verrouillé">
      <path
        d="M6 9V6.5a4 4 0 0 1 8 0V9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="4" y="9" width="12" height="8.5" rx="2" fill="currentColor" />
    </svg>
  );
}

function CheckingCard({ asset, game }: { asset: CheckingAsset; game: GameState }) {
  return (
    <AssetCard
      name={asset.name}
      description={asset.description}
      subtitle="Disponible tout de suite"
      value={game.cash}
    >
      <Facts
        items={[
          { label: 'Rendement', value: '0 %' },
          { label: 'Découvert autorisé', value: formatEuros(asset.overdraftLimit) },
          { label: 'Taux du découvert', value: `${formatPercent(asset.overdraftAnnualRate)}/an` },
        ]}
      />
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
          { label: 'Plafond de versement', value: formatEuros(asset.depositCap) },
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

function getRiskLabel(volatility: number): string {
  if (volatility < 0.08) return 'Modéré';
  if (volatility < 0.2) return 'Élevé';
  return volatility < 0.5 ? 'Très élevé' : 'Extrême';
}

function SecurityCard({ asset, game, history }: PortfolioProps & { asset: SecurityAsset }) {
  const { buyUnits, sellUnits } = useGameStore.getState();
  const price = game.market.prices[asset.id];
  const holding = game.holdings[asset.id];
  const value = holding ? holding.units * price : 0;
  const gain = holding ? value - holding.costBasis : 0;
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
          ...(holding
            ? [
                { label: 'Parts détenues', value: formatUnits(holding.units) },
                { label: 'Total investi', value: formatEuros(holding.costBasis) },
                {
                  label: 'Gain ou perte',
                  value: (
                    <SignedValue value={gain}>
                      {formatSignedEuros(gain)} ({formatSignedPercent(gain / holding.costBasis)})
                    </SignedValue>
                  ),
                },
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
              `Dont ${formatCents(amount * asset.transactionFeeRate)} de frais de courtage.`,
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
              return preview.ok
                ? `Tu recevras ${formatCents(preview.state.cash - game.cash)}, frais et impôt sur le gain déduits.`
                : null;
            },
          },
        ]}
      />
    </AssetCard>
  );
}
