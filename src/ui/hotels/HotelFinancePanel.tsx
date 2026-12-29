import { useState } from 'react';
import {
  getRefinancingOffer,
  previewGroup,
  refinanceHotel,
  renameHotel,
  sellHotel,
} from '../../core/hotelActions';
import {
  ALL_YEAR,
  forecastMonths,
  isUnderConstruction,
  MAX_NAME_LENGTH,
  type HotelContext,
} from '../../core/hotel';
import { getHotelDebt, getLoanPayment, getMarketValue } from '../../core/hotelGroup';
import { useGameStore } from '../../store/gameStore';
import type { ActionError, ActionResult, GameState, Hotel } from '../../types';
import { ExpandableRow, Facts } from '../components/AssetCard';
import { Button } from '../components/Button';
import { Row } from '../components/Row';
import { SaleConfirmation } from '../components/SaleConfirmation';
import { SignedValue } from '../components/SignedValue';
import { formatPercent, formatShortEuros, formatSignedShortEuros } from '../format';
import { ERROR_MESSAGES } from '../messages';
import { DecisionButton } from './DecisionButton';
import { DEFAULT_LOAN, FinancingPicker, toFinancing } from './FinancingPicker';

interface HotelFinancePanelProps {
  game: GameState;
  hotel: Hotel;
  context: HotelContext;
}

/** Valeur, crédit, nom et revente d'un hôtel. */
export function HotelFinancePanel({ game, hotel, context }: HotelFinancePanelProps) {
  const act = useGameStore((store) => store.act);
  const value = getMarketValue(hotel, context);
  const debt = getHotelDebt(hotel);
  const gain = value - hotel.costBasis;
  const { loan } = hotel;
  const isSite = isUnderConstruction(hotel);

  const sale = sellHotel(game, hotel.id);
  const cashBefore = game.hotelGroup?.cash ?? 0;
  const proceeds = sale.ok ? (sale.state.hotelGroup?.cash ?? 0) - cashBefore : null;

  return (
    <div>
      <Facts
        items={[
          { label: 'Valeur estimée', value: formatShortEuros(value) },
          { label: 'Total investi', value: formatShortEuros(hotel.costBasis) },
          {
            label: 'Gain ou perte',
            value: <SignedValue value={gain}>{formatSignedShortEuros(gain)}</SignedValue>,
          },
          { label: 'Reste à rembourser', value: formatShortEuros(debt) },
          ...(loan
            ? [
                { label: 'Mensualité', value: formatShortEuros(getLoanPayment(loan, context)) },
                { label: 'Taux variable', value: formatPercent(context.marketRate + loan.margin) },
                { label: 'Mois restants', value: loan.monthsLeft },
              ]
            : []),
        ]}
      />
      <div className="-mx-5 mt-6 divide-y divide-line border-y border-line">
        {(loan || !isSite) && (
          <ExpandableRow
            title={loan ? 'Revoir le crédit' : 'Emprunter sur cet hôtel'}
            subtitle={
              isSite
                ? 'Tu pourras emprunter plus après l’ouverture'
                : 'Libérer de l’argent pour investir ailleurs'
            }
            aside={null}
          >
            <RefinancingForm game={game} hotel={hotel} context={context} />
          </ExpandableRow>
        )}
        <ExpandableRow title="Changer le nom" subtitle={hotel.name} aside={null}>
          <RenameForm hotel={hotel} />
        </ExpandableRow>
      </div>
      <SaleConfirmation
        proceeds={proceeds}
        deductions="frais de vente et remboursement du crédit"
        refusal={
          hotel.project
            ? 'Attends la fin des travaux pour vendre.'
            : 'La vente ne suffirait pas à rembourser le crédit, et le groupe ne peut pas combler la différence.'
        }
        keepLabel="Garder l’hôtel"
        onConfirm={() => act((state) => sellHotel(state, hotel.id))}
      />
    </div>
  );
}

function RefinancingForm({ game, hotel, context }: HotelFinancePanelProps) {
  const [choice, setChoice] = useState(DEFAULT_LOAN);
  const offer = getRefinancingOffer(hotel, choice.durationMonths, context);
  const financing = toFinancing(choice, offer.maxLoan);
  const { borrowed } = financing;
  const debt = getHotelDebt(hotel);
  const fee = borrowed * context.data.rules.loan.refinancingFeeRate;
  const received = borrowed - debt - fee;
  const sign = (state: GameState): ActionResult => refinanceHotel(state, hotel.id, financing);
  return (
    <div className="space-y-5">
      <FinancingPicker
        annualProfit={forecastMonths({ ...hotel, project: null }, ALL_YEAR, context).operatingProfit}
        context={context}
        choice={choice}
        offer={offer}
        refusal={
          isUnderConstruction(hotel)
            ? 'Pendant le chantier, tu peux seulement solder ce crédit.'
            : undefined
        }
        groupAfter={previewGroup(game, -received, sign)}
        onChange={setChoice}
      />
      <dl className="space-y-1.5 text-sm">
        {debt > 0 && <Row label="Ancien crédit remboursé" value={formatShortEuros(debt)} />}
        {fee > 0 && <Row label="Frais de dossier" value={formatShortEuros(fee)} />}
        <Row
          label="Effet sur la trésorerie"
          value={<SignedValue value={received}>{formatSignedShortEuros(received)}</SignedValue>}
          isStrong
        />
      </dl>
      <DecisionButton game={game} action={sign}>
        {borrowed === 0 ? 'Solder le crédit' : 'Signer ce crédit'}
      </DecisionButton>
    </div>
  );
}

function RenameForm({ hotel }: { hotel: Hotel }) {
  const act = useGameStore((store) => store.act);
  const [name, setName] = useState(hotel.name);
  const [error, setError] = useState<ActionError | null>(null);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setError(act((state) => renameHotel(state, hotel.id, name)));
      }}
    >
      <div className="flex gap-2">
        <input
          type="text"
          aria-label="Nom de l’hôtel"
          autoComplete="off"
          maxLength={MAX_NAME_LENGTH}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="min-h-11 min-w-0 flex-1 rounded-full border border-line bg-canvas px-5"
        />
        <Button type="submit" disabled={name.trim() === hotel.name}>
          Renommer
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-loss">
          {ERROR_MESSAGES[error]}
        </p>
      )}
    </form>
  );
}
