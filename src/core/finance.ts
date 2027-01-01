import type {
  AnnualRate,
  CapitalLoss,
  LoanInstallment,
  LoanTerms,
  MonthlyRate,
} from '../types';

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

/** Ce que devient la même somme mise de côté chaque mois, au bout de `year` ans. */
export interface SavingsYear {
  year: number;
  /** Laissée sur un compte qui ne rapporte rien. */
  saved: number;
  invested: number;
}

/**
 * Une somme mise de côté chaque mois, année après année : dans un tiroir, ou placée. Au-delà de
 * `maxDeposits` versés en tout, le placement est plein et le reste ne rapporte plus rien.
 */
export function projectSavings(
  monthlyAmount: number,
  annualRate: AnnualRate,
  years: number,
  maxDeposits = Infinity,
): SavingsYear[] {
  const monthlyGrowth = 1 + annualToMonthlyRate(annualRate);
  const points: SavingsYear[] = [{ year: 0, saved: 0, invested: 0 }];
  let [deposits, balance] = [0, 0];
  for (let month = 1; month <= years * 12; month++) {
    const deposit = Math.min(monthlyAmount, maxDeposits - deposits);
    deposits += deposit;
    balance = balance * monthlyGrowth + deposit;
    if (month % 12 === 0) {
      const saved = monthlyAmount * month;
      points.push({ year: month / 12, saved, invested: balance + saved - deposits });
    }
  }
  return points;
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

/**
 * Capital restant dû après `monthsPaid` mensualités, sans construire tout le tableau :
 * C × ((1 + t)^n − (1 + t)^k) / ((1 + t)^n − 1).
 */
export function getRemainingBalance(terms: LoanTerms, monthsPaid: number): number {
  assertLoanTerms(terms);
  assertMonthCount(monthsPaid, 'monthsPaid', 0);
  const { principal, annualRate, durationMonths } = terms;
  const monthsLeft = Math.max(0, durationMonths - monthsPaid);

  const monthlyRate = loanMonthlyRate(annualRate);
  if (monthlyRate === 0) {
    return withoutNegativeZero((principal * monthsLeft) / durationMonths);
  }
  // Même calcul divisé par (1 + t)^n, écrit avec expm1/log1p pour les taux infimes.
  const getDiscount = (months: number) => -Math.expm1(-months * Math.log1p(monthlyRate));
  return withoutNegativeZero((principal * getDiscount(monthsLeft)) / getDiscount(durationMonths));
}

/** Prochaine mensualité d'un crédit en cours, avec sa part d'intérêts. */
export function getNextInstallment(
  terms: LoanTerms,
  monthsPaid: number,
): { payment: number; interestPart: number } {
  const balance = getRemainingBalance(terms, monthsPaid);
  const interestPart = balance * loanMonthlyRate(terms.annualRate);
  const isLast = monthsPaid + 1 >= terms.durationMonths;
  return { payment: isLast ? balance + interestPart : calculateMonthlyPayment(terms), interestPart };
}

// ---------------------------------------------------------------------------
// Fiscalité (France, barème 2026 pour une part, simplifiée)
// ---------------------------------------------------------------------------

/** Tranches de l'impôt sur le revenu : chaque taux ne touche que la part de revenu située dans sa tranche. */
const INCOME_TAX_BRACKETS = [
  { upTo: 11_600, rate: 0 },
  { upTo: 29_579, rate: 0.11 },
  { upTo: 84_577, rate: 0.3 },
  { upTo: 181_917, rate: 0.41 },
  { upTo: Infinity, rate: 0.45 },
];

/** Abattement de 10 % pour frais professionnels, de 30 % sur les loyers (régime micro-foncier). */
const TAXABLE_SALARY_SHARE = 0.9;
const TAXABLE_RENT_SHARE = 0.7;
const RENTAL_SOCIAL_CONTRIBUTION_RATE = 0.172;

/**
 * Flat tax : dividendes et plus-values sur titres, cryptomonnaies et parts d'entreprise.
 * 12,8 % d'impôt et 18,6 % de prélèvements sociaux.
 */
export const FLAT_TAX_RATE = 0.314;

/** Un PEA de plus de cinq ans ne paie plus que les prélèvements sociaux. */
export const MATURE_PEA_TAX_RATE = 0.186;

/** Immobilier : 19 % + 17,2 %, sans abattement pour durée de détention. */
const CAPITAL_GAINS_TAX_RATES = {
  security: FLAT_TAX_RATE,
  business: FLAT_TAX_RATE,
  maturePea: MATURE_PEA_TAX_RATE,
  realEstate: 0.362,
};

/** Une perte en bourse se déduit des gains des dix années suivantes. */
const LOSS_CARRY_MONTHS = 120;

/** Impôt sur les sociétés : taux réduit des PME, puis taux normal. */
const CORPORATE_TAX_BRACKETS = [
  { upTo: 42_500, rate: 0.15 },
  { upTo: Infinity, rate: 0.25 },
];

/** Applique un barème progressif. Un revenu nul ou négatif n'est pas imposé. */
function applyBrackets(amount: number, brackets: { upTo: number; rate: number }[]): number {
  let tax = 0;
  let lowerBound = 0;
  for (const { upTo, rate } of brackets) {
    if (amount <= lowerBound) {
      break;
    }
    tax += (Math.min(amount, upTo) - lowerBound) * rate;
    lowerBound = upTo;
  }
  return tax;
}

/** Impôt annuel sur le revenu, après abattements, selon le barème progressif. */
export function calculateIncomeTax(annualTaxableIncome: number): number {
  assertFinite(annualTaxableIncome, 'annualTaxableIncome');
  return applyBrackets(annualTaxableIncome, INCOME_TAX_BRACKETS);
}

/** Impôt annuel d'une société. Les tranches suivent l'inflation grâce à `priceLevel`. */
export function calculateCorporateTax(annualProfit: number, priceLevel = 1): number {
  assertFinite(annualProfit, 'annualProfit');
  return applyBrackets(annualProfit / priceLevel, CORPORATE_TAX_BRACKETS) * priceLevel;
}

/**
 * Prélèvement à la source d'un mois sur le salaire et les loyers, comme si ce mois se répétait
 * toute l'année. Les tranches suivent l'inflation grâce à `priceLevel` (1 = début de partie).
 */
export function calculateMonthlyTax(
  monthlySalary: number,
  monthlyRent: number,
  priceLevel = 1,
): number {
  const taxableSalary = monthlySalary * 12 * TAXABLE_SALARY_SHARE;
  const taxableRent = monthlyRent * 12 * TAXABLE_RENT_SHARE;
  const incomeTax = calculateIncomeTax((taxableSalary + taxableRent) / priceLevel) * priceLevel;
  return (incomeTax + taxableRent * RENTAL_SOCIAL_CONTRIBUTION_RATE) / 12;
}

/** Impôt sur le bénéfice que l'entreprise verse au joueur. Une perte n'est pas imposée. */
export function calculateDividendTax(businessProfit: number): number {
  assertFinite(businessProfit, 'businessProfit');
  return businessProfit > 0 ? businessProfit * FLAT_TAX_RATE : 0;
}

/** Impôt sur une plus-value, dû seulement à la vente. Une moins-value n'est pas imposée. */
export function calculateCapitalGainsTax(
  gain: number,
  assetKind: keyof typeof CAPITAL_GAINS_TAX_RATES,
): number {
  assertFinite(gain, 'gain');
  return gain > 0 ? gain * CAPITAL_GAINS_TAX_RATES[assetKind] : 0;
}

/**
 * Compense un gain en bourse avec les pertes reportées, des plus anciennes aux plus récentes.
 * Une nouvelle perte s'ajoute à la liste ; celles de plus de dix ans sont oubliées.
 */
export function offsetCapitalGain(
  gain: number,
  losses: CapitalLoss[],
  month: number,
): { taxableGain: number; losses: CapitalLoss[] } {
  assertFinite(gain, 'gain');
  const usable = losses.filter((loss) => month - loss.month <= LOSS_CARRY_MONTHS);
  if (gain < 0) {
    return { taxableGain: 0, losses: [...usable, { month, amount: -gain }] };
  }
  let taxableGain = gain;
  const remaining = usable.flatMap((loss) => {
    const used = Math.min(loss.amount, taxableGain);
    taxableGain -= used;
    return loss.amount > used ? [{ ...loss, amount: loss.amount - used }] : [];
  });
  return { taxableGain, losses: remaining };
}
