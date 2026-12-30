import { useState } from 'react';
import { getBusinessValue, getExpectedProfit, getFailureRisk, getPlan } from '../../core/business';
import { getComebackSalary } from '../../core/career';
import { sum } from '../../core/common';
import { getLaunchReserve, sellBusiness, startBusiness } from '../../core/engine';
import { GAME_DATA } from '../../core/gameData';
import { useGameStore } from '../../store/gameStore';
import type { Business, BusinessAsset, BusinessCommitment, GameState } from '../../types';
import { formatDuration, formatEuros, formatPercent, formatSignedEuros } from '../format';
import { ERROR_MESSAGES } from '../messages';
import { AssetCard, Facts } from './AssetCard';
import { Button } from './Button';
import { OptionList } from './OptionList';
import { SaleConfirmation } from './SaleConfirmation';
import { SignedValue } from './SignedValue';

export function BusinessCard({ asset, game }: { asset: BusinessAsset; game: GameState }) {
  const business = game.businesses.find(({ assetId }) => assetId === asset.id);
  return (
    <AssetCard
      name={asset.name}
      description={asset.description}
      subtitle={business ? getPlan(business, asset).name : 'Pas encore créée'}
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
  const launchMonthsLeft = Math.max(
    0,
    getPlan(business, asset).rampUpMonths - business.monthsActive,
  );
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
          : `Activité lancée depuis ${formatDuration(business.monthsActive)}.`}
      </p>
      <SaleConfirmation
        proceeds={preview.ok ? preview.state.cash - game.cash : null}
        deductions="frais de cession et impôt sur le gain"
        warning={
          business.formerWorkStatus &&
          `Tu retrouverais ton ancien métier, vers ${formatEuros(getComebackSalary(game, GAME_DATA))} par mois, après ${GAME_DATA.careers.comeback.searchMonths} mois de recherche.`
        }
        keepLabel="Garder l’entreprise"
        onConfirm={() => resellBusiness(business.id)}
      />
    </>
  );
}

const COMMITMENTS: BusinessCommitment[] = ['side', 'full-time'];

function LaunchForm({ asset, game }: { asset: BusinessAsset; game: GameState }) {
  const [isOpen, setIsOpen] = useState(false);
  const cost = asset.startupCost * game.market.priceLevel;
  return (
    <>
      <Facts items={[{ label: 'Investissement initial', value: formatEuros(cost) }]} />
      <Button
        variant={isOpen ? 'selected' : 'outline'}
        className="mt-5 w-full"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        {isOpen ? 'Masquer le projet' : 'Étudier le projet'}
      </Button>
      {isOpen && <Project asset={asset} game={game} cost={cost} />}
    </>
  );
}

/** Le choix à faire avant de se lancer : garder son travail, ou tout miser sur l'entreprise. */
function Project({ asset, game, cost }: { asset: BusinessAsset; game: GameState; cost: number }) {
  const { createBusiness } = useGameStore.getState();
  const [commitment, setCommitment] = useState<BusinessCommitment>('side');
  const { priceLevel } = game.market;
  const plan = asset.commitments[commitment];
  const reserve = getLaunchReserve(game, asset.id, commitment);
  const cushion = game.cash + sum(Object.values(game.savings)) - cost;
  const preview = startBusiness(game, asset.id, commitment);

  return (
    <div className="mt-5 animate-rise border-t border-line pt-5">
      <OptionList
        legend={'Combien de temps lui donner\u00a0?'}
        options={COMMITMENTS.map((value) => ({
          value,
          name: asset.commitments[value].name,
          description: asset.commitments[value].description,
        }))}
        selected={commitment}
        onSelect={setCommitment}
      />
      <Facts
        items={[
          {
            label: 'Bénéfice mensuel visé',
            value: formatEuros(plan.targetMonthlyProfit * priceLevel),
          },
          { label: 'Risque d’échec en 5 ans', value: formatPercent(getFailureRisk(plan, 60)) },
          { label: 'À garder de côté', value: reserve > 0 ? formatEuros(reserve) : 'Rien de plus' },
        ]}
      />
      <div className="mt-4 space-y-3 text-sm text-pretty">
        <p>
          Tu paies {formatEuros(cost)} tout de suite. Il faut {plan.rampUpMonths} mois pour viser le
          bénéfice annoncé, et les premiers sont déficitaires. D’ici là, elle se revendrait bien
          moins que ta mise. Si elle ferme, tu perds ta mise, mais rien de plus.
        </p>
        {preview.ok && cushion < reserve && (
          <p className="font-medium text-loss">
            Il te resterait {formatEuros(Math.max(0, cushion))}, livret compris&nbsp;: trop peu pour
            tenir jusqu’aux premiers bénéfices.
          </p>
        )}
        {!preview.ok && (
          <p role="status" className="font-medium text-loss">
            {ERROR_MESSAGES[preview.error]}
          </p>
        )}
      </div>
      <Button
        variant="primary"
        className="mt-5 w-full"
        disabled={!preview.ok}
        onClick={() => createBusiness(asset.id, commitment)}
      >
        {commitment === 'full-time' ? 'Quitter mon travail et me lancer' : 'Créer mon entreprise'}
      </Button>
    </div>
  );
}
