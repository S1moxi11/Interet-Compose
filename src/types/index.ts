/** Taux annuel en décimal : 0.03 = 3 %. */
export type AnnualRate = number;

/** Taux mensuel en décimal, obtenu à partir d'un taux annuel. */
export type MonthlyRate = number;

/** Conditions d'un crédit amortissable à taux fixe et mensualité constante. */
export interface LoanTerms {
  /** Capital emprunté, en euros. */
  principal: number;
  /** Taux nominal affiché par la banque, divisé par 12 pour obtenir le taux mensuel. */
  annualRate: AnnualRate;
  durationMonths: number;
}

/** Une ligne du tableau d'amortissement (une mensualité). */
export interface LoanInstallment {
  /** Numéro de l'échéance, à partir de 1. */
  month: number;
  /** Mensualité totale : intérêts + capital remboursé. */
  payment: number;
  interestPart: number;
  principalPart: number;
  /** Capital restant dû après paiement de l'échéance. */
  remainingBalance: number;
}
