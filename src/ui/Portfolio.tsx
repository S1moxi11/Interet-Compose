import { GAME_DATA, sellSecurity } from '../core/engine';
import { isAssetUnlocked } from '../core/unlocks';
import { useGameStore } from '../store/gameStore';
import type {
  AssetDefinition,
  CheckingAsset,
  GameState,
  SavingsAsset,
  SecurityAsset,
} from '../types';
import { AssetCard, Facts, SignedValue } from './components/AssetCard';
import { BusinessCard } from './components/BusinessCard';
import { RealEstateCard } from './components/RealEstateCard';
import { TradePanel } from './components/TradePanel';
import { UnlockConditions } from './components/UnlockConditions';
import {
  floorToCents,
  formatCents,
  formatEuros,
  formatPercent,
  formatSignedEuros,
  formatSignedPercent,
  formatUnits,
} from './format';

export function Portfolio({ game }: { game: GameState }) {
  const unlocked = GAME_DATA.assets.filter((asset) => isAssetUnlocked(asset, game.unlockedLevel));
  const locked = GAME_DATA.assets.filter((asset) => !isAssetUnlocked(asset, game.unlockedLevel));

  return (
    <div className="space-y-4">
      <h2 className="sr-only">Portefeuille</h2>
      {unlocked.map((asset) => (
        <UnlockedAsset key={asset.id} asset={asset} game={game} />
      ))}
      {locked.length > 0 && (
        <section className="space-y-3 pt-2">
          <h2 className="font-bold">À débloquer</h2>
          {locked.map((asset) => (
            <LockedAsset key={asset.id} asset={asset} game={game} />
          ))}
        </section>
      )}
    </div>
  );
}

function UnlockedAsset({ asset, game }: { asset: AssetDefinition; game: GameState }) {
  switch (asset.kind) {
    case 'checking':
      return <CheckingCard asset={asset} game={game} />;
    case 'savings':
      return <SavingsCard asset={asset} game={game} />;
    case 'security':
      return <SecurityCard asset={asset} game={game} />;
    case 'realEstate':
      return <RealEstateCard asset={asset} game={game} />;
    case 'business':
      return <BusinessCard asset={asset} game={game} />;
  }
}

function LockedAsset({ asset, game }: { asset: AssetDefinition; game: GameState }) {
  const isNextLevel = asset.unlockLevel === game.unlockedLevel + 1;
  return (
    <article className="rounded-2xl border border-line p-5">
      <div className="flex items-center gap-2.5">
        <LockIcon />
        <h3 className="text-lg font-bold">{asset.name}</h3>
        <span className="ml-auto shrink-0 text-sm font-medium text-ink-soft">
          Niveau {asset.unlockLevel}
        </span>
      </div>
      <p className="mt-1 mb-4 text-sm text-pretty text-ink-soft">{asset.description}</p>
      {!isNextLevel && (
        <p className="mb-3 text-sm font-medium">
          Atteins d’abord le niveau {asset.unlockLevel - 1}, puis :
        </p>
      )}
      <UnlockConditions game={game} level={asset.unlockLevel} />
    </article>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-5 shrink-0 text-ink-soft" role="img" aria-label="Verrouillé">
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
    <AssetCard name={asset.name} description={asset.description} value={formatEuros(game.cash)}>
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
    <AssetCard name={asset.name} description={asset.description} value={formatEuros(balance)}>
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

function getRiskLabel(volatility: number): string {
  if (volatility < 0.08) return 'Modéré';
  if (volatility < 0.2) return 'Élevé';
  return volatility < 0.5 ? 'Très élevé' : 'Extrême';
}

function SecurityCard({ asset, game }: { asset: SecurityAsset; game: GameState }) {
  const { buyUnits, sellUnits } = useGameStore.getState();
  const price = game.market.prices[asset.id];
  const holding = game.holdings[asset.id];
  const value = holding ? holding.units * price : 0;
  const gain = holding ? value - holding.costBasis : 0;

  /** Convertit un montant en parts ; tout vendre ne laisse aucun reste dû aux arrondis. */
  const toUnits = (amount: number) =>
    holding && amount >= value ? holding.units : amount / price;

  return (
    <AssetCard name={asset.name} description={asset.description} value={formatEuros(value)}>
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
