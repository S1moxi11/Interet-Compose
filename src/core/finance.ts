import type { AnnualRate, LoanInstallment, LoanTerms, MonthlyRate } from '../types';

// Aucun arrondi ici : les montants restent en précision décimale complète
// et ne sont arrondis qu'à l'affichage.

function assertFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number, got ${value}`);
  }
}

function assertMonthCount(value: number, name: string, min: number): void {
  if (!Number.isInteger(value) || value < min) {
    throw new RangeError(`${name} must be an integer >= ${min}, got ${value}`);
  }
}

/** Transforme -0 en 0 et laisse les autres valeurs intactes. */
function withoutNegativeZero(value: number): number {
  return value === 0 ? 0 : value;
}

/**
 * Convertit un taux annuel en taux mensuel composé (taux actuariel) :
 * 12 mois à ce taux redonnent exactement le taux annuel.
 * Un taux négatif est admis (krach), jusqu'à -100 % (perte totale).
 */
export function annualToMonthlyRate(annualRate: AnnualRate): MonthlyRate {
  assertFinite(annualRate, 'annualRate');
  if (annualRate < -1) {
    throw new RangeError(`annualRate must be >= -1, got ${annualRate}`);
  }
  return withoutNegativeZero(Math.pow(1 + annualRate, 1 / 12) - 1);
}

/**
 * Valeur d'un placement après `months` mois d'intérêts composés.
 * Les versements mensuels sont faits en fin de mois : le dernier ne rapporte rien.
 * Un capital négatif (dette) grossit au même taux.
 */
export function compoundFutureValue(
  principal: number,
  annualRate: AnnualRate,
  months: number,
  monthlyContribution = 0,
): number {
  assertFinite(principal, 'principal');
  assertFinite(monthlyContribution, 'monthlyContribution');
  assertMonthCount(months, 'months', 0);

  const monthlyRate = annualToMonthlyRate(annualRate);
  const growth = Math.pow(1 + monthlyRate, months);
  // Somme géométrique des versements ; à taux nul, elle vaut simplement `months`.
  const contributionFactor = monthlyRate === 0 ? months : (growth - 1) / monthlyRate;

  return withoutNegativeZero(principal * growth + monthlyContribution * contributionFactor);
}

/** Facteur de hausse des prix sur `months` mois. Une déflation est admise (taux négatif). */
function priceGrowth(annualInflation: AnnualRate, months: number): number {
  assertMonthCount(months, 'months', 0);
  const monthlyInflation = annualToMonthlyRate(annualInflation);
  // À -100 %, les prix seraient nuls et le pouvoir d'achat infini.
  if (annualInflation === -1) {
    throw new RangeError('annualInflation must be > -1');
  }
  return Math.pow(1 + monthlyInflation, months);
}

/** Coût futur d'une dépense : ce que coûtera dans `months` mois ce qui vaut `amount` aujourd'hui. */
export function inflateCost(amount: number, annualInflation: AnnualRate, months: number): number {
  assertFinite(amount, 'amount');
  return withoutNegativeZero(amount * priceGrowth(annualInflation, months));
}

/** Pouvoir d'achat, en euros d'aujourd'hui, d'une somme restée sans rendement pendant `months` mois. */
export function purchasingPower(
  amount: number,
  annualInflation: AnnualRate,
  months: number,
): number {
  assertFinite(amount, 'amount');
  return withoutNegativeZero(amount / priceGrowth(annualInflation, months));
}

function assertLoanTerms({ principal, annualRate, durationMonths }: LoanTerms): void {
  assertFinite(principal, 'principal');
  assertFinite(annualRate, 'annualRate');
  assertMonthCount(durationMonths, 'durationMonths', 1);
  if (principal < 0) {
    throw new RangeError(`principal must be >= 0, got ${principal}`);
  }
  if (annualRate < 0) {
    throw new RangeError(`annualRate must be >= 0 for a loan, got ${annualRate}`);
  }
}

/**
 * Taux mensuel d'un crédit : taux proportionnel (taux annuel / 12), comme les banques françaises.
 * Exception volontaire au taux composé utilisé pour l'épargne et l'inflation.
 */
function loanMonthlyRate(annualRate: AnnualRate): MonthlyRate {
  return withoutNegativeZero(annualRate / 12);
}

/** Mensualité constante d'un crédit amortissable (hors assurance et frais) : M = C × t / (1 − (1 + t)^−n). */
export function calculateMonthlyPayment(terms: LoanTerms): number {
  assertLoanTerms(terms);
  const { principal, annualRate, durationMonths } = terms;

  const monthlyRate = loanMonthlyRate(annualRate);
  if (monthlyRate === 0) {
    return withoutNegativeZero(principal / durationMonths);
  }
  // 1 − (1 + t)^−n, écrit avec expm1/log1p pour ne pas tomber à 0 quand le taux est infime.
  const discount = -Math.expm1(-durationMonths * Math.log1p(monthlyRate));
  return withoutNegativeZero((principal * monthlyRate) / discount);
}

/** Tableau d'amortissement complet, une ligne par mensualité. */
export function buildAmortizationSchedule(terms: LoanTerms): LoanInstallment[] {
  const constantPayment = calculateMonthlyPayment(terms);
  const monthlyRate = loanMonthlyRate(terms.annualRate);

  const schedule: LoanInstallment[] = [];
  let balance = withoutNegativeZero(terms.principal);

  for (let month = 1; month <= terms.durationMonths; month++) {
    const interestPart = balance * monthlyRate;
    // La dernière échéance solde le crédit : elle absorbe le résidu des calculs flottants.
    const isLast = month === terms.durationMonths;
    const principalPart = isLast ? balance : constantPayment - interestPart;
    balance = isLast ? 0 : balance - principalPart;

    schedule.push({
      month,
      payment: interestPart + principalPart,
      interestPart,
      principalPart,
      remainingBalance: balance,
    });
  }

  return schedule;
}
