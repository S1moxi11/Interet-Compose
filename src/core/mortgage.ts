import type { ActionError, ActiveLoan, GameState, MortgageRules } from '../types';
import { sum } from './common';
import { calculateMonthlyPayment } from './finance';

export interface MortgageRequest {
  /** Prix à financer, sans les frais de notaire. */
  price: number;
  downPayment: number;
  durationMonths: number;
  /** Mensualités des autres crédits de l'emprunteur. */
  otherPayments: number;
  /** Revenus que la banque accepte de compter. */
  income: number;
}

/** Crédit immobilier accordé, null pour un achat comptant, ou raison du refus de la banque. */
export function requestMortgage(
  { annualRate, maxDurationMonths, minDownPaymentRate, maxDebtRatio }: MortgageRules,
  { price, downPayment, durationMonths, otherPayments, income }: MortgageRequest,
): { loan: ActiveLoan | null; error: ActionError | null } {
  const principal = price - downPayment;
  if (principal <= 0) {
    return { loan: null, error: null };
  }
  if (downPayment < price * minDownPaymentRate) {
    return { loan: null, error: 'down-payment-too-low' };
  }
  if (
    !Number.isInteger(durationMonths) ||
    durationMonths < 1 ||
    durationMonths > maxDurationMonths
  ) {
    return { loan: null, error: 'invalid-loan-duration' };
  }
  const terms = { principal, annualRate, durationMonths };
  if (otherPayments + calculateMonthlyPayment(terms) > income * maxDebtRatio) {
    return { loan: null, error: 'debt-ratio-exceeded' };
  }
  return { loan: { terms, monthsPaid: 0 }, error: null };
}

/** Mensualités de tous les crédits du joueur, résidence principale comprise. */
export const getLoanPayments = ({
  properties,
  privateLife,
}: Pick<GameState, 'properties' | 'privateLife'>): number =>
  sum(
    [...properties, ...(privateLife.home.purchase ? [privateLife.home.purchase] : [])].map(
      ({ loan }) => (loan ? calculateMonthlyPayment(loan.terms) : 0),
    ),
  );
