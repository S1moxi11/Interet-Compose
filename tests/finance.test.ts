import { describe, expect, it } from 'vitest';
import {
  annualToMonthlyRate,
  buildAmortizationSchedule,
  calculateMonthlyPayment,
  compoundFutureValue,
  inflateCost,
  purchasingPower,
} from '../src/core/finance';
import type { LoanInstallment, LoanTerms } from '../src/types';

// Les montants attendus ont été calculés à part, en arithmétique décimale à 50 chiffres.

const sum = (rows: LoanInstallment[], key: keyof LoanInstallment): number =>
  rows.reduce((total, row) => total + row[key], 0);

describe('annualToMonthlyRate', () => {
  it('redonne le taux annuel après 12 mois composés', () => {
    expect(Math.pow(1 + annualToMonthlyRate(0.05), 12) - 1).toBeCloseTo(0.05, 12);
  });

  it('est inférieur au taux proportionnel (taux annuel / 12)', () => {
    expect(annualToMonthlyRate(0.12)).toBeLessThan(0.01);
  });

  it('vaut 0 pour un taux nul, sans -0', () => {
    expect(annualToMonthlyRate(0)).toBe(0);
    expect(annualToMonthlyRate(-0)).toBe(0);
  });

  it('accepte un krach, jusqu’à la perte totale', () => {
    expect(Math.pow(1 + annualToMonthlyRate(-0.5), 12)).toBeCloseTo(0.5, 12);
    expect(annualToMonthlyRate(-1)).toBe(-1);
  });

  it('refuse les taux impossibles', () => {
    expect(() => annualToMonthlyRate(-1.01)).toThrow(RangeError);
    expect(() => annualToMonthlyRate(NaN)).toThrow(RangeError);
    expect(() => annualToMonthlyRate(Infinity)).toThrow(RangeError);
  });
});

describe('compoundFutureValue (intérêts composés)', () => {
  it('fait fructifier un capital : 10 000 € à 5 % pendant 10 ans', () => {
    expect(compoundFutureValue(10_000, 0.05, 120)).toBeCloseTo(16_288.946268, 5);
  });

  it('ajoute des versements mensuels en fin de mois', () => {
    expect(compoundFutureValue(0, 0.05, 120, 100)).toBeCloseTo(15_436.31613, 5);
    expect(compoundFutureValue(1_000, 0.07, 360, 200)).toBeCloseTo(241_502.7757, 4);
  });

  it('donne le même résultat en avançant mois par mois, comme la boucle de jeu', () => {
    let balance = 1_000;
    for (let month = 0; month < 360; month++) {
      balance = compoundFutureValue(balance, 0.07, 1, 200);
    }
    expect(balance).toBeCloseTo(compoundFutureValue(1_000, 0.07, 360, 200), 5);
  });

  it('rapporte plus que des intérêts simples', () => {
    const simpleInterest = 10_000 * (1 + 0.05 * 10);
    expect(compoundFutureValue(10_000, 0.05, 120)).toBeGreaterThan(simpleInterest);
  });

  it('laisse un solde à 0 à exactement 0', () => {
    expect(compoundFutureValue(0, 0.05, 120)).toBe(0);
    expect(compoundFutureValue(-0, 0.05, 0)).toBe(0);
  });

  it('ne change rien pour une durée nulle', () => {
    expect(compoundFutureValue(1_234.56, 0.05, 0, 100)).toBe(1_234.56);
  });

  it('additionne simplement les versements à taux nul', () => {
    expect(compoundFutureValue(1_000, 0, 12, 100)).toBe(2_200);
  });

  it('fait grossir une dette (découvert)', () => {
    expect(compoundFutureValue(-1_000, 0.1, 12)).toBeCloseTo(-1_100, 8);
  });

  it('gère un krach et une perte totale sans NaN ni -0', () => {
    expect(compoundFutureValue(1_000, -0.5, 12)).toBeCloseTo(500, 8);
    expect(compoundFutureValue(1_000, -1, 12)).toBe(0);
    expect(compoundFutureValue(-1_000, -1, 12)).toBe(0);
  });

  it('refuse les entrées invalides', () => {
    expect(() => compoundFutureValue(NaN, 0.05, 12)).toThrow(RangeError);
    expect(() => compoundFutureValue(1_000, 0.05, -1)).toThrow(RangeError);
    expect(() => compoundFutureValue(1_000, 0.05, 1.5)).toThrow(RangeError);
    expect(() => compoundFutureValue(1_000, 0.05, 12, Infinity)).toThrow(RangeError);
  });
});

describe('inflation', () => {
  it('augmente le coût de la vie : 1 000 € à 2 % pendant 10 ans', () => {
    expect(inflateCost(1_000, 0.02, 120)).toBeCloseTo(1_218.99442, 5);
  });

  it('érode le pouvoir d’achat du cash dormant', () => {
    expect(purchasingPower(1_000, 0.02, 120)).toBeCloseTo(820.3483, 5);
  });

  it('a deux effets inverses l’un de l’autre', () => {
    expect(purchasingPower(inflateCost(1_000, 0.03, 60), 0.03, 60)).toBeCloseTo(1_000, 8);
  });

  it('accepte un taux qui change d’une année à l’autre', () => {
    const afterFirstYear = inflateCost(1_000, 0.02, 12);
    expect(inflateCost(afterFirstYear, 0.05, 12)).toBeCloseTo(1_000 * 1.02 * 1.05, 8);
  });

  it('annule exactement un placement au même taux', () => {
    const nominal = compoundFutureValue(1_000, 0.03, 120);
    expect(purchasingPower(nominal, 0.03, 120)).toBeCloseTo(1_000, 8);
  });

  it('ne change rien à taux nul ou pour une durée nulle', () => {
    expect(inflateCost(1_000, 0, 120)).toBe(1_000);
    expect(purchasingPower(1_000, 0.02, 0)).toBe(1_000);
  });

  it('gère un montant nul et la déflation', () => {
    expect(inflateCost(0, 0.02, 12)).toBe(0);
    expect(purchasingPower(-0, 0.02, 12)).toBe(0);
    expect(purchasingPower(1_000, -0.01, 12)).toBeGreaterThan(1_000);
  });

  it('refuse les entrées invalides', () => {
    expect(() => inflateCost(NaN, 0.02, 12)).toThrow(RangeError);
    expect(() => purchasingPower(0, -1, 12)).toThrow(RangeError);
    expect(() => inflateCost(1_000, 0.02, -1)).toThrow(RangeError);
  });
});

describe('crédit immobilier', () => {
  const mortgage: LoanTerms = { principal: 200_000, annualRate: 0.035, durationMonths: 240 };

  it('calcule la mensualité : 200 000 € à 3,5 % sur 20 ans', () => {
    expect(calculateMonthlyPayment(mortgage)).toBeCloseTo(1_159.919436, 5);
  });

  it('utilise le taux proportionnel des banques (taux annuel / 12), pas le taux composé', () => {
    const [first] = buildAmortizationSchedule({ ...mortgage, annualRate: 0.12 });
    expect(first.interestPart).toBeCloseTo(200_000 * 0.01, 8);
    expect(first.interestPart).toBeGreaterThan(200_000 * annualToMonthlyRate(0.12));
  });

  it('produit une ligne par mois et solde le crédit à exactement 0', () => {
    const schedule = buildAmortizationSchedule(mortgage);
    expect(schedule).toHaveLength(240);
    expect(schedule[0].month).toBe(1);
    expect(schedule[239].month).toBe(240);
    expect(schedule[239].remainingBalance).toBe(0);
  });

  it('calcule la première échéance et le capital restant dû à mi-parcours', () => {
    const schedule = buildAmortizationSchedule(mortgage);
    expect(schedule[0].interestPart).toBeCloseTo(583.333333, 5);
    expect(schedule[0].remainingBalance).toBeCloseTo(199_423.413897, 5);
    expect(schedule[119].remainingBalance).toBeCloseTo(117_298.807781, 5);
  });

  it('garde une mensualité constante, y compris la dernière', () => {
    const payment = calculateMonthlyPayment(mortgage);
    for (const row of buildAmortizationSchedule(mortgage)) {
      expect(row.payment).toBeCloseTo(payment, 6);
      expect(row.interestPart + row.principalPart).toBeCloseTo(row.payment, 8);
    }
  });

  it('rembourse chaque mois moins d’intérêts et plus de capital', () => {
    const schedule = buildAmortizationSchedule(mortgage);
    for (let i = 1; i < schedule.length; i++) {
      expect(schedule[i].interestPart).toBeLessThan(schedule[i - 1].interestPart);
      expect(schedule[i].principalPart).toBeGreaterThan(schedule[i - 1].principalPart);
    }
  });

  it('rembourse exactement le capital emprunté et donne le coût total des intérêts', () => {
    const schedule = buildAmortizationSchedule(mortgage);
    expect(sum(schedule, 'principalPart')).toBeCloseTo(200_000, 5);
    expect(sum(schedule, 'interestPart')).toBeCloseTo(78_380.664632, 4);
  });

  it('coûte plus cher en intérêts sur une durée plus longue', () => {
    const over25Years = buildAmortizationSchedule({ ...mortgage, durationMonths: 300 });
    expect(over25Years[0].payment).toBeLessThan(calculateMonthlyPayment(mortgage));
    expect(sum(over25Years, 'interestPart')).toBeGreaterThan(78_380.67);
  });

  it('gère un prêt à taux zéro', () => {
    const schedule = buildAmortizationSchedule({
      principal: 12_000,
      annualRate: 0,
      durationMonths: 12,
    });
    expect(schedule.every((row) => row.payment === 1_000 && row.interestPart === 0)).toBe(true);
    expect(schedule[11].remainingBalance).toBe(0);
  });

  it('reste stable pour un taux infime ou -0', () => {
    const terms: LoanTerms = { principal: 12_000, annualRate: 1e-17, durationMonths: 12 };
    expect(calculateMonthlyPayment(terms)).toBeCloseTo(1_000, 8);
    expect(buildAmortizationSchedule({ ...terms, annualRate: -0 })[0].interestPart).toBe(0);
  });

  it('gère un crédit d’un seul mois', () => {
    const [only] = buildAmortizationSchedule({
      principal: 1_000,
      annualRate: 0.12,
      durationMonths: 1,
    });
    expect(only.payment).toBeCloseTo(1_010, 8);
    expect(only.remainingBalance).toBe(0);
  });

  it('gère un capital nul sans NaN ni -0', () => {
    const empty: LoanTerms = { principal: -0, annualRate: 0.035, durationMonths: 2 };
    expect(calculateMonthlyPayment(empty)).toBe(0);
    expect(buildAmortizationSchedule(empty)).toStrictEqual([
      { month: 1, payment: 0, interestPart: 0, principalPart: 0, remainingBalance: 0 },
      { month: 2, payment: 0, interestPart: 0, principalPart: 0, remainingBalance: 0 },
    ]);
  });

  it('refuse les conditions invalides', () => {
    expect(() => calculateMonthlyPayment({ ...mortgage, principal: -1 })).toThrow(RangeError);
    expect(() => calculateMonthlyPayment({ ...mortgage, annualRate: -0.01 })).toThrow(RangeError);
    expect(() => calculateMonthlyPayment({ ...mortgage, durationMonths: 0 })).toThrow(RangeError);
    expect(() => calculateMonthlyPayment({ ...mortgage, durationMonths: 12.5 })).toThrow(
      RangeError,
    );
    expect(() => buildAmortizationSchedule({ ...mortgage, principal: NaN })).toThrow(RangeError);
  });
});
