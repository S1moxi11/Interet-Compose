import { useState } from 'react';
import { getBusinessValue, getExpectedProfit, getFailureRisk } from '../../core/business';
import { sellBusiness, startBusiness } from '../../core/engine';
import { useGameStore } from '../../store/gameStore';
import type { Business, BusinessAsset, GameState } from '../../types';
import { formatEuros, formatPercent, formatSignedEuros } from '../format';
import { ERROR_MESSAGES } from '../messages';
import { AssetCard, Facts } from './AssetCard';
import { Button } from './Button';
import { SaleConfirmation } from './SaleConfirmation';
import { SignedValue } from './SignedValue';

export function BusinessCard({ asset, game }: { asset: BusinessAsset; game: GameState }) {
  const business = game.businesses.find(({ assetId }) => assetId === asset.id);
  return (
    <AssetCard
      name={asset.name}
      description={asset.description}
      subtitle={business ? 'En activité' : 'Pas encore créée'}
      value={business ? getBusinessValue(business, asset) : 0}
    >
      {business ? (
        <OwnedBusiness key={business.id} business={business} asset={asset} game={game} />
      ) : (
        <LaunchForm asset={asset} game={game} />
      )}
    </AssetCard>
  );
}

interface OwnedBusinessProps {
  business: Business;
  asset: BusinessAsset;
  game: GameState;
}

function OwnedBusiness({ business, asset, game }: OwnedBusinessProps) {
  const { resellBusiness } = useGameStore.getState();
  const expectedProfit = getExpectedProfit(business, asset);
  const gain = getBusinessValue(business, asset) - business.costBasis;
  const launchMonthsLeft = Math.max(0, asset.rampUpMonths - business.monthsActive);
  const preview = sellBusiness(game, business.id);

  return (
    <>
      <Facts
        items={[
          {
            label: 'Bénéfice mensuel attendu',
            value: (
              <SignedValue value={expectedProfit}>{formatSignedEuros(expectedProfit)}</SignedValue>
            ),
          },
          { label: 'Investi au départ', value: formatEuros(business.costBasis) },
          {
            label: 'Gain ou perte de valeur',
            value: <SignedValue value={gain}>{formatSignedEuros(gain)}</SignedValue>,
          },
        ]}
      />
      <p className="mt-3 text-sm">
        {launchMonthsLeft > 0
          ? `Lancement en cours\u00a0: encore ${launchMonthsLeft} mois avant le rythme de croisière.`
          : `Activité lancée depuis ${business.monthsActive} mois.`}
      </p>
      <SaleConfirmation
        proceeds={preview.ok ? preview.state.cash - game.cash : null}
        deductions="frais de cession et impôt sur le gain"
        keepLabel="Garder l’entreprise"
        onConfirm={() => resellBusiness(business.id)}
      />
    </>
  );
}

function LaunchForm({ asset, game }: { asset: BusinessAsset; game: GameState }) {
  const [isOpen, setIsOpen] = useState(false);
  const { createBusiness } = useGameStore.getState();
  const { priceLevel } = game.market;
  const cost = asset.startupCost * priceLevel;
  const targetProfit = asset.targetMonthlyProfit * priceLevel;
  const firstMonthProfit = targetProfit * asset.launchProfitRatio;
  const preview = startBusiness(game, asset.id);

  return (
    <>
      <Facts
        items={[
          { label: 'Investissement initial', value: formatEuros(cost) },
          {
            label: 'Bénéfice mensuel visé',
            value: formatEuros(targetProfit),
          },
          { label: 'Risque d’échec en 5 ans', value: formatPercent(getFailureRisk(asset, 60)) },
        ]}
      />
      <Button
        variant={isOpen ? 'selected' : 'outline'}
        className="mt-5 w-full"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        {isOpen ? 'Masquer le projet' : 'Étudier le projet'}
      </Button>
      {isOpen && (
        <div className="mt-5 animate-rise space-y-3 border-t border-line pt-5 text-sm">
          <p>
            Tu paies {formatEuros(cost)} tout de suite. Le premier mois devrait te coûter environ{' '}
            {formatEuros(-firstMonthProfit)}, puis les pertes diminuent. Il faut{' '}
            {asset.rampUpMonths} mois pour viser le bénéfice annoncé. D’ici là, elle se revendrait
            bien moins que ta mise.
          </p>
          <p>
            Garde quelques milliers d’euros de côté&nbsp;: une entreprise à court d’argent te met à
            découvert. Si elle ferme, tu perds ta mise, mais rien de plus.
          </p>
          {!preview.ok && (
            <p role="status" className="font-medium text-loss">
              {ERROR_MESSAGES[preview.error]}
            </p>
          )}
          <Button
            variant="primary"
            className="w-full"
            disabled={!preview.ok}
            onClick={() => createBusiness(asset.id)}
          >
            Créer mon entreprise
          </Button>
        </div>
      )}
    </>
  );
}
