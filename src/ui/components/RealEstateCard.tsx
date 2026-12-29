import { useState } from 'react';
import { buyProperty, getRemainingDebt, sellProperty } from '../../core/engine';
import { calculateMonthlyPayment } from '../../core/finance';
import { useGameStore } from '../../store/gameStore';
import type {
  ActionError,
  GameState,
  MonthlySnapshot,
  Property,
  RealEstateAsset,
} from '../../types';
import { getPricePoints, keepLastMonths } from '../chart';
import { formatEuros, formatPercent, formatSignedEuros } from '../format';
import { ERROR_MESSAGES } from '../messages';
import { AssetCard, Facts } from './AssetCard';
import { Button } from './Button';
import { HistoryChart } from './Chart';
import { SaleConfirmation } from './SaleConfirmation';

const DOWN_PAYMENT_SHARES = [0.1, 0.2, 0.3, 0.5, 1];
const DURATIONS_IN_YEARS = [10, 15, 20, 25];

interface RealEstateCardProps {
  asset: RealEstateAsset;
  game: GameState;
  history: MonthlySnapshot[];
}

export function RealEstateCard({ asset, game, history }: RealEstateCardProps) {
  const [isBuying, setIsBuying] = useState(false);
  const { priceLevel, prices } = game.market;
  const owned = game.properties.filter(({ assetId }) => assetId === asset.id);
  const price = prices[asset.id];
  const points = getPricePoints(history, asset.id);

  return (
    <AssetCard
      name={asset.name}
      description={asset.description}
      subtitle={formatEuros(price)}
      value={owned.length * price}
      recentPrices={keepLastMonths(points, 12).map((point) => point.value)}
    >
      <div className="mt-5">
        <HistoryChart
          label={`Courbe du prix, ${asset.name}`}
          points={points}
          formatValue={formatEuros}
          formatChange={formatSignedEuros}
        />
      </div>
      <Facts
        items={[
          { label: 'Prix du marché', value: formatEuros(price) },
          { label: 'Loyer mensuel', value: formatEuros(asset.monthlyRent * priceLevel) },
          { label: 'Charges mensuelles', value: formatEuros(asset.monthlyCharges * priceLevel) },
        ]}
      />

      {owned.length > 0 && (
        <ul className="mt-4 space-y-3">
          {owned.map((property, index) => (
            <OwnedProperty
              key={property.id}
              property={property}
              name={`${asset.name} n° ${index + 1}`}
              game={game}
            />
          ))}
        </ul>
      )}

      <Button
        variant={isBuying ? 'selected' : 'outline'}
        className="mt-5 w-full"
        aria-expanded={isBuying}
        onClick={() => setIsBuying(!isBuying)}
      >
        {isBuying ? 'Fermer le simulateur' : 'Simuler un achat'}
      </Button>
      {isBuying && (
        <PurchaseForm asset={asset} game={game} onPurchased={() => setIsBuying(false)} />
      )}
    </AssetCard>
  );
}

function OwnedProperty({
  property,
  name,
  game,
}: {
  property: Property;
  name: string;
  game: GameState;
}) {
  const { resellProperty } = useGameStore.getState();
  const { loan } = property;

  return (
    <li className="rounded-2xl border border-line bg-canvas p-4">
      <h4 className="font-medium">{name}</h4>
      <Facts
        items={
          loan
            ? [
                { label: 'Reste à rembourser', value: formatEuros(getRemainingDebt(loan)) },
                {
                  label: 'Mensualité',
                  value: formatEuros(calculateMonthlyPayment(loan.terms)),
                },
                {
                  label: 'Mois restants',
                  value: loan.terms.durationMonths - loan.monthsPaid,
                },
              ]
            : [{ label: 'Crédit', value: 'Aucun' }]
        }
      />
      <SaleConfirmation
        cash={game.cash}
        preview={sellProperty(game, property.id)}
        deductions="frais d’agence, impôt et remboursement du crédit"
        refusal="La vente ne suffirait pas à rembourser le crédit, et ton compte ne peut pas combler la différence."
        keepLabel="Garder le bien"
        onConfirm={() => resellProperty(property.id)}
      />
    </li>
  );
}

interface PurchaseFormProps {
  asset: RealEstateAsset;
  game: GameState;
  onPurchased: () => void;
}

function PurchaseForm({ asset, game, onPurchased }: PurchaseFormProps) {
  const { purchaseProperty } = useGameStore.getState();
  const [share, setShare] = useState(DOWN_PAYMENT_SHARES[0]);
  const [years, setYears] = useState(DURATIONS_IN_YEARS[2]);

  const price = game.market.prices[asset.id];
  const downPayment = price * share;
  const notaryFees = price * asset.notaryFeeRate;
  const principal = price - downPayment;
  const plan = { downPayment, durationMonths: years * 12 };
  const payment = calculateMonthlyPayment({
    principal,
    annualRate: asset.loan.annualRate,
    durationMonths: plan.durationMonths,
  });

  // Le moteur dit si la banque accepterait, sans rien acheter.
  const preview = buyProperty(game, asset.id, plan);
  const error: ActionError | null = preview.ok ? null : preview.error;

  return (
    <div className="mt-5 animate-rise space-y-5 border-t border-line pt-5">
      <Choices
        legend="Apport"
        options={DOWN_PAYMENT_SHARES.filter((value) => value >= asset.loan.minDownPaymentRate).map(
          (value) => ({ value, label: value === 1 ? 'Comptant' : formatPercent(value) }),
        )}
        selected={share}
        onSelect={setShare}
      />
      {principal > 0 && (
        <Choices
          legend="Durée du crédit"
          options={DURATIONS_IN_YEARS.filter(
            (value) => value * 12 <= asset.loan.maxDurationMonths,
          ).map((value) => ({ value, label: `${value} ans` }))}
          selected={years}
          onSelect={setYears}
        />
      )}

      <dl className="space-y-1.5 text-sm">
        <Row label="Apport" value={formatEuros(downPayment)} />
        <Row label="Frais de notaire" value={formatEuros(notaryFees)} />
        <Row label="À payer maintenant" value={formatEuros(downPayment + notaryFees)} isStrong />
        {principal > 0 && (
          <>
            <Row
              label={`Mensualité (${formatPercent(asset.loan.annualRate)})`}
              value={formatEuros(payment)}
              isStrong
            />
            <Row
              label="Coût total des intérêts"
              value={formatEuros(payment * plan.durationMonths - principal)}
            />
          </>
        )}
      </dl>

      {error && (
        <p role="status" className="text-sm font-medium text-loss">
          {ERROR_MESSAGES[error]}
        </p>
      )}
      <Button
        variant="primary"
        className="w-full"
        disabled={error !== null}
        onClick={() => {
          if (purchaseProperty(asset.id, plan) === null) {
            onPurchased();
          }
        }}
      >
        Acheter ce bien
      </Button>
    </div>
  );
}

function Row({ label, value, isStrong }: { label: string; value: string; isStrong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${isStrong ? 'font-medium' : ''}`}>
      <dt className={isStrong ? '' : 'text-ink-soft'}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

interface ChoicesProps {
  legend: string;
  options: { value: number; label: string }[];
  selected: number;
  onSelect: (value: number) => void;
}

function Choices({ legend, options, selected, onSelect }: ChoicesProps) {
  return (
    <fieldset>
      <legend className="mb-2.5 font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(({ value, label }) => (
          <Button
            key={value}
            variant={value === selected ? 'selected' : 'outline'}
            className="px-4 text-sm"
            aria-pressed={value === selected}
            onClick={() => onSelect(value)}
          >
            {label}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}
