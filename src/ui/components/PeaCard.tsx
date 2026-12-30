import { useState } from 'react';
import { FLAT_TAX_RATE, MATURE_PEA_TAX_RATE } from '../../core/finance';
import { GAME_DATA } from '../../core/gameData';
import {
  buyInPea,
  closePea,
  openPea,
  sellInPea,
  withdrawFromPea,
} from '../../core/securities';
import { getMonthsToPeaMaturity, getPeaValue } from '../../core/wealth';
import { useGameStore } from '../../store/gameStore';
import type { GameState, Pea, PeaAsset, SecurityAsset } from '../../types';
import {
  floorToCents,
  formatCents,
  formatDuration,
  formatEuros,
  formatPercent,
  formatShortDate,
  formatSignedEuros,
  formatSignedPercent,
} from '../format';
import { describeDeductions, describePeaClosing } from '../messages';
import { AssetCard, Facts } from './AssetCard';
import { Button } from './Button';
import { Choices } from './Choices';
import { SaleConfirmation } from './SaleConfirmation';
import { SignedValue } from './SignedValue';
import { TradePanel } from './TradePanel';

/** Titres que le plan accepte. */
const LISTED_SECURITIES = GAME_DATA.assets.filter(
  (asset): asset is SecurityAsset => asset.kind === 'security' && asset.isListed,
);

export function PeaCard({ asset, game }: { asset: PeaAsset; game: GameState }) {
  const { pea, market } = game;
  if (!pea) {
    return (
      <AssetCard
        name={asset.name}
        description={asset.description}
        subtitle="Pas encore ouvert"
        value={0}
      >
        <Opening asset={asset} />
      </AssetCard>
    );
  }
  const value = getPeaValue(pea, market.prices);
  const gain = value - pea.costBasis;
  const monthsLeft = getMonthsToPeaMaturity(pea, game.month);
  return (
    <AssetCard
      name={asset.name}
      description={asset.description}
      subtitle={
        monthsLeft > 0
          ? `Avantage fiscal dans ${formatDuration(monthsLeft)}`
          : 'Avantage fiscal acquis'
      }
      value={value}
      note={
        pea.costBasis > 0 && (
          <SignedValue value={gain}>{formatSignedPercent(gain / pea.costBasis)}</SignedValue>
        )
      }
    >
      <OpenPea asset={asset} pea={pea} game={game} />
    </AssetCard>
  );
}

function Opening({ asset }: { asset: PeaAsset }) {
  const act = useGameStore((store) => store.act);
  return (
    <>
      <Facts
        items={[
          { label: 'Plafond de versement', value: formatEuros(asset.depositCap) },
          { label: 'Avantage après', term: 'pea', value: formatDuration(asset.maturityMonths) },
          {
            label: 'Impôt sur le gain',
            term: 'flat-tax',
            value: `${formatPercent(MATURE_PEA_TAX_RATE)} au lieu de ${formatPercent(FLAT_TAX_RATE)}`,
          },
        ]}
      />
      <p className="mt-4 text-sm text-pretty">
        Ouvrir un plan ne coûte rien et n’engage à aucun versement. Autant prendre date
        aujourd’hui.
      </p>
      <Button className="mt-5 w-full" onClick={() => act(openPea)}>
        Ouvrir un PEA
      </Button>
    </>
  );
}

function OpenPea({ asset, pea, game }: { asset: PeaAsset; pea: Pea; game: GameState }) {
  const act = useGameStore((store) => store.act);
  const [assetId, setAssetId] = useState(LISTED_SECURITIES[0].id);
  const { prices } = game.market;
  const security = LISTED_SECURITIES.find(({ id }) => id === assetId) ?? LISTED_SECURITIES[0];
  const price = prices[security.id];
  const holding = pea.holdings[security.id];
  const held = holding ? holding.units * price : 0;
  const value = getPeaValue(pea, prices);
  const gain = value - pea.costBasis;
  const room = Math.max(0, asset.depositCap - pea.deposits);
  const maxPurchase = pea.cash + Math.max(0, Math.min(game.cash, room));
  const isMature = getMonthsToPeaMaturity(pea, game.month) === 0;
  const closing = closePea(game);

  /** Tout vendre ne laisse aucun reste dû aux arrondis. */
  const toUnits = (amount: number) =>
    holding && amount >= held ? holding.units : amount / price;

  return (
    <>
      <Facts
        items={[
          { label: 'Ouvert en', term: 'pea', value: formatShortDate(pea.openedMonth) },
          { label: 'Déjà versé', value: formatEuros(pea.deposits) },
          {
            label: 'Encore possible',
            value: floorToCents(room) < 0.01 ? 'Plafond atteint' : formatEuros(room),
          },
          ...LISTED_SECURITIES.filter(({ id }) => pea.holdings[id]).map(({ id, name }) => ({
            label: name,
            value: formatEuros(pea.holdings[id].units * prices[id]),
          })),
          ...(pea.cash >= 0.01 ? [{ label: 'À réinvestir', value: formatCents(pea.cash) }] : []),
          {
            label: 'Gain ou perte',
            value: <SignedValue value={gain}>{formatSignedEuros(gain)}</SignedValue>,
          },
        ]}
      />
      <div className="mt-6">
        <Choices
          legend="Titre"
          options={LISTED_SECURITIES.map(({ id, name }) => ({ value: id, label: name }))}
          selected={security.id}
          onSelect={setAssetId}
        />
      </div>
      <TradePanel
        key={security.id}
        assetName={`${security.name}, dans le PEA`}
        sides={[
          {
            tabLabel: 'Acheter',
            label: 'Montant à investir',
            submitLabel: `Acheter ${security.name}`,
            max: maxPurchase,
            maxLabel: 'Maximum possible',
            isDisabled: maxPurchase < 0.01,
            onSubmit: (amount) => act((state) => buyInPea(state, security.id, amount)),
            renderDetail: (amount) =>
              `Dont ${formatCents(amount * security.transactionFeeRate)} de frais de courtage.${
                pea.cash >= 0.01
                  ? ` L’argent déjà dans le plan sert d’abord\u00a0: ${formatCents(Math.min(amount, pea.cash))}.`
                  : ''
              }`,
          },
          {
            tabLabel: 'Vendre',
            label: 'Montant à vendre',
            submitLabel: `Vendre ${security.name}`,
            max: held,
            maxLabel: 'Valeur détenue',
            isDisabled: !holding,
            onSubmit: (amount) => act((state) => sellInPea(state, security.id, toUnits(amount))),
            renderDetail: (amount) =>
              `Aucun impôt\u00a0: ${formatCents(amount * (1 - security.transactionFeeRate))} resteront dans le plan, prêts à être réinvestis.`,
          },
        ]}
      />

      <div className="mt-6 border-t border-line pt-1">
        {isMature ? (
          <TradePanel
            assetName={asset.name}
            sides={[
              {
                tabLabel: 'Retirer de l’argent',
                label: 'Montant à retirer',
                submitLabel: 'Remettre sur le compte courant',
                max: value,
                maxLabel: 'Valeur du plan',
                isDisabled: value < 0.01,
                onSubmit: (amount) =>
                  act((state) => withdrawFromPea(state, Math.min(amount, value))),
                renderDetail: (amount) => {
                  const preview = withdrawFromPea(game, amount);
                  return preview.ok
                    ? `Tu recevras ${formatCents(preview.state.cash - game.cash)}, ${describeDeductions(game, preview.state)} déduits. Le plan reste ouvert.`
                    : null;
                },
              },
            ]}
          />
        ) : (
          <p className="mt-4 text-sm text-pretty text-ink-soft">
            Avant {formatShortDate(pea.openedMonth + asset.maturityMonths)}, sortir de l’argent
            oblige à fermer le plan et fait perdre l’avantage.
          </p>
        )}
        <SaleConfirmation
          wording={{ open: 'Fermer le plan', confirm: 'Fermer mon PEA', subject: 'la fermeture' }}
          proceeds={closing.ok ? closing.state.cash - game.cash : null}
          deductions={closing.ok ? describeDeductions(game, closing.state) : ''}
          warning={closing.ok && describePeaClosing(game, closing.state, isMature)}
          keepLabel="Garder le plan"
          onConfirm={() => act(closePea)}
        />
      </div>
    </>
  );
}
