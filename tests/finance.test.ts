import { describe, expect, it } from 'vitest';
import {
  annualToMonthlyRate,
  buildAmortizationSchedule,
  calculateCapitalGainsTax,
  calculateCorporateTax,
  calculateDividendTax,
  calculateIncomeTax,
  calculateMonthlyPayment,
  calculateMonthlyTax,
  compoundFutureValue,
  getNextInstallment,
  getRemainingBalance,
  inflateCost,
  offsetCapitalGain,
  projectSavings,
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

describe('projectSavings (dix ans d’une petite dépense)', () => {
  it('compare l’argent mis de côté et le même argent placé, année après année', () => {
    const years = projectSavings(35, 0.07, 10);
    expect(years.map(({ year }) => year)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(years[0]).toEqual({ year: 0, saved: 0, invested: 0 });
    expect(years[10].saved).toBeCloseTo(4_200, 8);
    expect(years[10].invested).toBeCloseTo(compoundFutureValue(0, 0.07, 120, 35), 8);
    expect(years[10].invested).toBeGreaterThan(5_900);
  });

  it('donne deux fois la même chose à taux nul, et rien pour un montant nul', () => {
    for (const { saved, invested } of projectSavings(50, 0, 5)) {
      expect(invested).toBe(saved);
    }
    expect(projectSavings(0, 0.07, 2)[2]).toEqual({ year: 2, saved: 0, invested: 0 });
  });

  it('s’arrête au plafond de versement : le reste ne rapporte plus rien', () => {
    const [free, capped] = [Infinity, 6_000].map((max) => projectSavings(500, 0.05, 10, max));
    // Un an de versements, puis plus rien que les intérêts, à côté de l'argent qui dort.
    expect(capped[1]).toEqual(free[1]);
    expect(capped[10].saved).toBe(60_000);
    expect(capped[10].invested).toBeCloseTo(capped[1].invested * 1.05 ** 9 + 54_000, 6);
    expect(capped[10].invested).toBeLessThan(free[10].invested);
    // Un placement déjà plein ne reçoit rien.
    expect(projectSavings(500, 0.05, 1, 0)[1]).toEqual({ year: 1, saved: 6_000, invested: 6_000 });
  });

  it('peut aussi perdre, pour un pari comme la crypto', () => {
    const { saved, invested } = projectSavings(100, -0.15, 30)[30];
    expect(invested).toBeGreaterThan(0);
    expect(invested).toBeLessThan(saved / 4);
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

describe('crédit en cours', () => {
  const terms: LoanTerms = { principal: 200_000, annualRate: 0.035, durationMonths: 240 };

  it('retrouve le capital restant dû sans construire le tableau', () => {
    expect(getRemainingBalance(terms, 0)).toBeCloseTo(200_000, 8);
    expect(getRemainingBalance(terms, 120)).toBeCloseTo(117_298.80778, 4);
    expect(getRemainingBalance(terms, 240)).toBe(0);
    expect(getRemainingBalance(terms, 999)).toBe(0);
  });

  it.each([
    ['ordinaire', terms],
    ['à taux zéro', { ...terms, annualRate: 0 }],
    ['à taux infime', { ...terms, annualRate: 1e-9 }],
    ['d’un seul mois', { ...terms, durationMonths: 1 }],
  ])('suit exactement le tableau d’amortissement d’un crédit %s', (_label, loan) => {
    buildAmortizationSchedule(loan).forEach((row, monthsPaid) => {
      const { payment, interestPart } = getNextInstallment(loan, monthsPaid);
      expect(payment).toBeCloseTo(row.payment, 5);
      expect(interestPart).toBeCloseTo(row.interestPart, 5);
      expect(getRemainingBalance(loan, monthsPaid + 1)).toBeCloseTo(row.remainingBalance, 5);
    });
  });

  it('gère un capital nul sans NaN ni -0', () => {
    expect(getRemainingBalance({ ...terms, principal: 0 }, 12)).toBe(0);
    expect(getNextInstallment({ ...terms, principal: 0 }, 12)).toEqual({
      payment: 0,
      interestPart: 0,
    });
  });

  it('refuse les conditions invalides', () => {
    expect(() => getRemainingBalance(terms, -1)).toThrow(RangeError);
    expect(() => getRemainingBalance(terms, 1.5)).toThrow(RangeError);
    expect(() => getRemainingBalance({ ...terms, durationMonths: 0 }, 0)).toThrow(RangeError);
  });
});

describe('fiscalité', () => {
  it('n’impose pas les revenus sous la première tranche', () => {
    expect(calculateIncomeTax(0)).toBe(0);
    expect(calculateIncomeTax(-500)).toBe(0);
    expect(calculateIncomeTax(11_600)).toBe(0);
  });

  it('applique chaque taux à la seule part de revenu de sa tranche', () => {
    // 17 979 × 11 % + 421 × 30 %
    expect(calculateIncomeTax(30_000)).toBeCloseTo(2_103.99, 6);
    // 17 979 × 11 % + 54 998 × 30 % + 15 423 × 41 %
    expect(calculateIncomeTax(100_000)).toBeCloseTo(24_800.52, 6);
    // … + 97 340 × 41 % + 18 083 × 45 %
    expect(calculateIncomeTax(200_000)).toBeCloseTo(66_523.84, 6);
  });

  it('laisse toujours un gain net quand le revenu augmente d’un euro', () => {
    for (const threshold of [11_600, 29_579, 84_577, 181_917]) {
      const extraTax = calculateIncomeTax(threshold + 1) - calculateIncomeTax(threshold);
      expect(extraTax).toBeGreaterThan(0);
      expect(extraTax).toBeLessThan(1);
    }
  });

  it('prélève l’impôt mensuel sur le salaire après 10 % d’abattement', () => {
    // (1 800 × 12 × 0,9 − 11 600) × 11 % / 12
    expect(calculateMonthlyTax(1_800, 0)).toBeCloseTo(71.866667, 5);
    expect(calculateMonthlyTax(0, 0)).toBe(0);
  });

  it('ajoute les loyers au barème, plus 17,2 % de prélèvements sociaux', () => {
    // 600 × 0,7 = 420 € imposables, à 11 % puis 17,2 %
    const extraTax = calculateMonthlyTax(1_800, 600) - calculateMonthlyTax(1_800, 0);
    expect(extraTax).toBeCloseTo(420 * (0.11 + 0.172), 8);
  });

  it('indexe les tranches : à pouvoir d’achat égal, la part d’impôt ne change pas', () => {
    expect(calculateMonthlyTax(3_600, 0, 2)).toBeCloseTo(2 * calculateMonthlyTax(1_800, 0), 8);
  });

  it('impose les plus-values, jamais les moins-values', () => {
    expect(calculateCapitalGainsTax(1_000, 'security')).toBeCloseTo(314, 8);
    expect(calculateCapitalGainsTax(1_000, 'realEstate')).toBeCloseTo(362, 8);
    // Un PEA de plus de cinq ans ne paie que les prélèvements sociaux.
    expect(calculateCapitalGainsTax(1_000, 'maturePea')).toBeCloseTo(186, 8);
    expect(calculateCapitalGainsTax(0, 'security')).toBe(0);
    expect(calculateCapitalGainsTax(-1_000, 'security')).toBe(0);
  });

  it('impose à 31,4 % le bénéfice versé par une entreprise, jamais ses pertes', () => {
    expect(calculateDividendTax(1_000)).toBeCloseTo(314, 8);
    expect(calculateDividendTax(0)).toBe(0);
    expect(calculateDividendTax(-500)).toBe(0);
    expect(() => calculateDividendTax(NaN)).toThrow(RangeError);
  });

  it('impose une société à 15 % jusqu’à 42 500 €, puis à 25 %', () => {
    expect(calculateCorporateTax(42_500)).toBeCloseTo(6_375, 8);
    expect(calculateCorporateTax(100_000)).toBeCloseTo(20_750, 8);
    // La tranche suit l'inflation.
    expect(calculateCorporateTax(150_000, 1.5)).toBeCloseTo(20_750 * 1.5, 8);
  });

  it('n’impose jamais les pertes d’une société', () => {
    expect(calculateCorporateTax(0)).toBe(0);
    expect(calculateCorporateTax(-50_000, 2)).toBe(0);
  });

  describe('report des moins-values', () => {
    const losses = [
      { month: 10, amount: 300 },
      { month: 20, amount: 500 },
    ];

    it('ajoute une perte à la liste, sans impôt', () => {
      expect(offsetCapitalGain(-200, losses, 30)).toEqual({
        taxableGain: 0,
        losses: [...losses, { month: 30, amount: 200 }],
      });
    });

    it('déduit d’abord les pertes les plus anciennes', () => {
      expect(offsetCapitalGain(400, losses, 30)).toEqual({
        taxableGain: 0,
        losses: [{ month: 20, amount: 400 }],
      });
      expect(offsetCapitalGain(1_000, losses, 30)).toEqual({ taxableGain: 200, losses: [] });
    });

    it('oublie une perte au bout de dix ans', () => {
      expect(offsetCapitalGain(1_000, losses, 130).taxableGain).toBe(200);
      expect(offsetCapitalGain(1_000, losses, 131).taxableGain).toBe(500);
      expect(offsetCapitalGain(1_000, losses, 141).taxableGain).toBe(1_000);
    });

    it('ne change rien pour un gain nul ou sans perte, et n’accepte que des nombres', () => {
      expect(offsetCapitalGain(0, losses, 30)).toEqual({ taxableGain: 0, losses });
      expect(offsetCapitalGain(0, [], 30)).toEqual({ taxableGain: 0, losses: [] });
      expect(offsetCapitalGain(750, [], 30)).toEqual({ taxableGain: 750, losses: [] });
      expect(() => offsetCapitalGain(NaN, [], 30)).toThrow(RangeError);
    });
  });

  it('refuse les montants invalides', () => {
    expect(() => calculateIncomeTax(NaN)).toThrow(RangeError);
    expect(() => calculateMonthlyTax(NaN, 0)).toThrow(RangeError);
    expect(() => calculateCorporateTax(NaN)).toThrow(RangeError);
    expect(() => calculateCapitalGainsTax(Infinity, 'security')).toThrow(RangeError);
  });
});
