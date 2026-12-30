import type { HotelContext } from '../../core/hotel';
import { SENSIBLE_LOAN_SHARE, type LoanOffer } from '../../core/hotelActions';
import { createLoan, getGroupDebt, getLoanPayment } from '../../core/hotelGroup';
import type { HotelFinancing, HotelGroup, HotelLoan } from '../../types';
import { Choices } from '../components/Choices';
import { Row } from '../components/Row';
import { formatPercent, formatShortEuros, formatWholePercent } from '../format';
import { describeDebt, RATE_SHOCK } from './hotelText';

/** Crédit voulu, en part du maximum que la banque accepte. */
export interface LoanChoice {
  share: number;
  durationMonths: number;
}

export const DEFAULT_LOAN: LoanChoice = { share: SENSIBLE_LOAN_SHARE, durationMonths: 240 };

export const toFinancing = (
  { share, durationMonths }: LoanChoice,
  maxLoan: number,
): HotelFinancing => ({ borrowed: maxLoan * share, durationMonths });

const SHARES = [
  { value: 0, label: 'Aucun' },
  { value: SENSIBLE_LOAN_SHARE, label: 'Prudent' },
  { value: 0.8, label: 'Élevé' },
  { value: 1, label: 'Max.' },
];

interface FinancingPickerProps {
  /** Bénéfice d'exploitation attendu sur un an, qui paiera les mensualités. */
  annualProfit: number;
  context: HotelContext;
  choice: LoanChoice;
  offer: LoanOffer;
  /** Phrase affichée quand la banque ne prête rien. */
  refusal?: string;
  /** Le groupe une fois la décision prise ; null si elle est impossible. */
  groupAfter: HotelGroup | null;
  onChange: (choice: LoanChoice) => void;
}

/** Montant et durée d'un crédit, avec sa mensualité et le risque qu'il fait courir. */
export function FinancingPicker({
  annualProfit,
  context,
  choice,
  offer: { value, maxLoan },
  refusal = 'La banque ne prête rien\u00a0: l’hôtel ne gagnerait pas assez pour rembourser.',
  groupAfter,
  onChange,
}: FinancingPickerProps) {
  const { borrowed, durationMonths } = toFinancing(choice, maxLoan);
  const loan = createLoan(borrowed, value, durationMonths, context);
  return (
    <div className="space-y-5">
      {maxLoan > 0 ? (
        <Choices
          legend={`Crédit, jusqu’à ${formatShortEuros(maxLoan)}`}
          term="leverage"
          options={SHARES}
          selected={choice.share}
          onSelect={(share) => onChange({ ...choice, share })}
        />
      ) : (
        <p className="text-sm text-pretty text-ink-soft">{refusal}</p>
      )}
      {loan && (
        <>
          <Choices
            legend="Durée"
            options={context.data.rules.loan.durations.map((months) => ({
              value: months,
              label: `${months / 12} ans`,
            }))}
            selected={durationMonths}
            onSelect={(months) => onChange({ ...choice, durationMonths: months })}
          />
          <LoanTerms loan={loan} annualProfit={annualProfit} context={context} />
        </>
      )}
      {groupAfter && getGroupDebt(groupAfter) > 0 && (
        <DebtAfter group={groupAfter} context={context} />
      )}
    </div>
  );
}

function LoanTerms({
  loan,
  annualProfit,
  context,
}: Pick<FinancingPickerProps, 'annualProfit' | 'context'> & { loan: HotelLoan }) {
  const payment = getLoanPayment(loan, context);
  const coverage = annualProfit / 12 / payment;
  return (
    <>
      <dl className="space-y-1.5 text-sm">
        <Row label="Montant emprunté" value={formatShortEuros(loan.balance)} />
        <Row
          label="Taux variable"
          term="variable-rate"
          value={formatPercent(context.marketRate + loan.margin)}
        />
        <Row label="Mensualité" value={formatShortEuros(payment)} isStrong />
        <Row
          label={`Si les taux montent de ${RATE_SHOCK * 100} points`}
          value={formatShortEuros(
            getLoanPayment(loan, { ...context, marketRate: context.marketRate + RATE_SHOCK }),
          )}
        />
      </dl>
      <p className="text-sm text-pretty text-ink-soft">
        L’hôtel devrait rapporter{' '}
        <span className="font-medium text-ink tabular-nums">
          {coverage.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} fois
        </span>{' '}
        la mensualité. {coverage < 1 && 'Le groupe devrait compléter chaque mois.'}
      </p>
    </>
  );
}

function DebtAfter({ group, context }: { group: HotelGroup; context: HotelContext }) {
  const { share, text, isRisky } = describeDebt(group, context);
  return (
    <p className="text-sm text-pretty text-ink-soft">
      Trésorerie déduite, la dette du groupe atteindrait{' '}
      <span className="font-medium text-ink tabular-nums">{formatWholePercent(share)}</span> de la
      valeur de ses hôtels. <span className={isRisky ? 'font-medium text-loss' : ''}>{text}</span>
    </p>
  );
}
