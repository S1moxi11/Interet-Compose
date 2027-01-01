import { describe, expect, it } from 'vitest';
import { getCareerOptions } from '../src/core/career';
import { getAge } from '../src/core/common';
import { createInitialState } from '../src/core/engine';
import { GAME_DATA, requireAsset } from '../src/core/gameData';
import { getHotelValue } from '../src/core/hotel';
import { buyInPea, closePea, openPea, sellSecurity } from '../src/core/securities';
import { createNeutralContext, getGroupOverdraftLimit } from '../src/core/hotelGroup';
import { SAVE_VERSION } from '../src/store/saves';
import type {
  EventChoice,
  GameState,
  Hotel,
  HotelProject,
  LifeEffect,
  PrivateLife,
  RetirementReport,
} from '../src/types';
import { describeCareerGain, describeWaiting, describeWork as describeJob } from '../src/ui/careerText';
import { describeEffect, getBalanceChanges, previewChoice } from '../src/ui/eventPreview';
import {
  floorToCents,
  formatDuration,
  formatEuros,
  formatGameDate,
  formatOf,
  formatOfGameDate,
  formatPercent,
  formatRating,
  formatRooms,
  formatShortEuros,
  formatSignedEuros,
  formatSignedPercent,
  formatSignedRating,
  formatSignedShortEuros,
  formatWholePercent,
  parseAmount,
} from '../src/ui/format';
import {
  describeBankWarning,
  describeCondition,
  describeDebt,
  describeFinishedWorks,
  describeMarketRate,
  describeMonths,
  describePlace,
  describeStatus,
  describeTourism,
  describeTrend,
  describeWork,
  isWornOut,
} from '../src/ui/hotels/hotelText';
import { describeSave, getSaveFileName, readSaveText } from '../src/ui/saveFile';
import {
  describePeaClosing,
  describeRequirement,
  describeSecuritySale,
  ERROR_MESSAGES,
} from '../src/ui/messages';
import {
  describeComparison,
  describeCosts,
  describeIndependence,
  describeScope,
  describeSources,
} from '../src/ui/retirementText';
import { createTestGroup, createTestHotel, createTestLoan, PLAYER, unwrap } from './fixtures';

/** Intl utilise des espaces insécables : on les ramène à des espaces simples pour comparer. */
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('format', () => {
  it('affiche des euros arrondis, sans « −0 € »', () => {
    expect(plain(formatEuros(1_234.56))).toBe('1 235 €');
    expect(plain(formatEuros(-308.2))).toBe('−308 €');
    expect(plain(formatEuros(-0.3))).toBe('0 €');
    expect(plain(formatSignedEuros(428))).toBe('+428 €');
    expect(plain(formatSignedEuros(-0.3))).toBe('0 €');
    expect(plain(formatPercent(-0.0002))).toBe('0 %');
    expect(plain(formatWholePercent(-0.002))).toBe('0 %');
    expect(plain(formatPercent(-0.314))).toBe('−31,4 %');
  });

  it('raccourcit les très grands montants, à partir d’un million', () => {
    expect(plain(formatShortEuros(999_999))).toBe('999 999 €');
    expect(plain(formatShortEuros(1_240_000))).toBe('1,24 M€');
    expect(plain(formatShortEuros(-49_612_000))).toBe('−49,6 M€');
    expect(plain(formatShortEuros(2_300_000_000))).toBe('2,3 Md€');
    expect(plain(formatSignedShortEuros(3_000_000))).toBe('+3 M€');
    expect(plain(formatSignedShortEuros(-3_000_000))).toBe('−3 M€');
    expect(plain(formatSignedShortEuros(12))).toBe('+12 €');
  });

  it('arrondit une note vers le bas, sans promettre un palier pas encore atteint', () => {
    expect(formatRating(8.49)).toBe('8,4');
    expect(formatRating(8.5)).toBe('8,5');
    // 8,1 s'écrit 8.099999… en machine après quelques calculs.
    expect(formatRating(0.1 + 8)).toBe('8,1');
    expect(formatRating(10)).toBe('10,0');
    expect([0.2, -0.25, 0.001, -0.001].map(formatSignedRating)).toEqual(['+0,2', '−0,25', '0', '0']);
  });

  it('accorde les chambres et abrège les pourcentages géants', () => {
    expect([formatRooms(1), formatRooms(7)].map(plain)).toEqual(['1 chambre', '7 chambres']);
    expect(plain(formatSignedPercent(0.123))).toBe('+12,3 %');
    expect(plain(formatSignedPercent(9.994))).toBe('+999,4 %');
    expect(plain(formatSignedPercent(49.1234))).toBe('+4 912 %');
  });

  it('lit les montants saisis à la française', () => {
    expect(parseAmount('1 000,50')).toBe(1_000.5);
    expect(parseAmount('250 €')).toBe(250);
    expect(parseAmount('12.5')).toBe(12.5);
    for (const invalid of ['', 'abc', '-50', '1,2,3', '1e5']) {
      expect(parseAmount(invalid)).toBeNaN();
    }
  });

  it('ne propose jamais plus que le montant réel', () => {
    expect(floorToCents(10.999)).toBe(10.99);
    expect(floorToCents(0)).toBe(0);
  });

  it('écrit une durée en années et en mois', () => {
    expect([0, 1, 11, 12, 13, 24, 40].map((months) => plain(formatDuration(months)))).toEqual([
      '0 mois',
      '1 mois',
      '11 mois',
      '1 an',
      '1 an et 1 mois',
      '2 ans',
      '3 ans et 4 mois',
    ]);
  });

  it('fait avancer la date et l’âge', () => {
    expect(formatGameDate(0)).toBe('janvier 2027');
    expect(formatGameDate(13)).toBe('février 2028');
    // Avril, août et octobre s'élident.
    expect(['Marc Delattre', 'Inès Carvalho'].map(formatOf)).toEqual([
      'de Marc Delattre',
      'd’Inès Carvalho',
    ]);
    expect([0, 3, 7, 9].map(formatOfGameDate)).toEqual([
      'de janvier 2027',
      'd’avril 2027',
      'd’août 2027',
      'd’octobre 2027',
    ]);
    expect([getAge(0, 22), getAge(11, 22), getAge(12, 34)]).toEqual([22, 22, 35]);
  });
});

describe('aperçu des choix', () => {
  const findChoice = (eventId: string, choiceId: string): EventChoice =>
    GAME_DATA.events
      .find(({ id }) => id === eventId)!
      .choices.find(({ id }) => id === choiceId)!;
  const newGame = createInitialState(1, { ...PLAYER, profileId: 'first-job' });
  const at = (priceLevel = 1, overrides: Partial<GameState> = {}): GameState => ({
    ...newGame,
    market: { ...newGame.market, priceLevel },
    ...overrides,
  });
  const texts = (choice: EventChoice, game = at(), nightValue?: number) =>
    previewChoice(choice, game, nightValue).lines.map(({ text }) => plain(text));

  it('montre toutes les conséquences d’un choix certain, aux prix du jour', () => {
    const repair = findChoice('car-breakdown', 'repair');
    expect(texts(repair)).toEqual(['−900 €', 'Moral −2']);
    expect(texts(repair, at(1.5))).toEqual(['−1 350 €', 'Moral −2']);
    expect(previewChoice(repair, at()).isUncertain).toBe(false);
  });

  it('ne dévoile que le coût commun d’un choix incertain', () => {
    const scam = findChoice('miracle-investment', 'invest');
    expect(texts(scam)).toEqual(['−1 500 €']);
    expect(previewChoice(scam, at()).isUncertain).toBe(true);
    expect(texts(findChoice('salary-review', 'negotiate'))).toEqual([]);
  });

  it('précise les délais et les durées, et juge une baisse de dépenses positive', () => {
    const lines = describeEffect(
      { monthlyExpenses: -20, durationMonths: 3, delayMonths: 6 },
      at(),
    );
    expect(lines.map(({ text, tone }) => [plain(text), tone])).toEqual([
      ['Dépenses −20 €/mois pendant 3 mois dans 6 mois', 'good'],
    ]);
  });

  it('annonce ce qui change pour le travail et l’entreprise', () => {
    const lines = (effect: Parameters<typeof describeEffect>[0]) =>
      describeEffect(effect, at()).map(({ text, tone }) => [plain(text), tone]);
    expect(lines({ skillRate: 0.06, delayMonths: 8 })).toEqual([
      ['Valeur sur le marché +6 % dans 8 mois', 'good'],
    ]);
    // Une hausse de revenus dit déjà tout : le marché qui la suit n'ajoute pas de ligne.
    expect(lines({ salaryRate: 0.1, skillRate: 0.1 })).toEqual([['Revenus +10 %', 'good']]);
    expect(lines({ businessRate: -0.1 })).toEqual([['Bénéfice de l’entreprise −10 %', 'bad']]);
  });

  it('chiffre les conséquences pour le groupe selon la taille de ses hôtels', () => {
    const effect = {
      hotel: { nights: -6, rating: -0.25, condition: 0.02, demandRate: 0.1, demandMonths: 12 },
    };
    const lines = describeEffect(effect, at(1.5), 2_080);
    expect(lines.map(({ text, tone }) => [plain(text), tone])).toEqual([
      ['Groupe −12 480 €', 'bad'],
      ['Note −0,25', 'bad'],
      ['État +2 %', 'good'],
      ['Clients +10 % pendant 12 mois', 'good'],
    ]);
    expect(texts(findChoice('hotel-leak', 'repair'), at(), 1e6)).toContain('Groupe −6 M€');
  });

  /** Vie à deux dans un trois-pièces acheté à parts égales. */
  const COUPLE: PrivateLife = {
    ...newGame.privateLife,
    love: 'cohabiting',
    partner: 'Sacha',
    home: {
      homeId: 'apartment',
      sinceMonth: 0,
      purchase: { share: 0.5, costBasis: 100_000, loan: null },
    },
  };

  it('chiffre une nouvelle vie : loyer, voiture, vente du logement', () => {
    const { homes, cars } = GAME_DATA.privateLife;
    const find = <T extends { id: string }>(list: T[], id: string) =>
      list.find((item) => item.id === id)!;
    const alone = at(1, { privateLife: { ...newGame.privateLife, home: { homeId: 'studio', sinceMonth: 0, purchase: null } } });
    const lines = (life: LifeEffect, game: GameState) =>
      describeEffect({ life }, game).map(({ text, tone }) => [plain(text), tone]);

    const rise = find(homes, 'house').monthlyRent - find(homes, 'studio').monthlyRent;
    expect(lines({ home: { id: 'house' } }, alone)).toEqual([
      [`Dépenses +${rise} €/mois`, 'bad'],
      ['Logement : Maison en ville', 'neutral'],
    ]);
    expect(lines({ car: { id: 'city', price: 5_000 } }, alone)).toEqual([
      [`Dépenses +${find(cars, 'city').monthlyCost} €/mois`, 'bad'],
    ]);
    // Seul, un parent paie moitié plus.
    expect(lines({ expectsChild: true }, alone)).toEqual([
      ['Un enfant dans 9 mois : −285 €/mois', 'neutral'],
    ]);

    const [sale, expenses, home] = lines(
      { love: 'single', home: { id: 'studio' } },
      at(1, { privateLife: COUPLE }),
    );
    expect(sale[0]).toMatch(/^Vente du logement \+[\d ]+ €$/);
    expect(expenses[0]).toMatch(/^Dépenses [+−]\d+ €\/mois$/);
    expect(home[0]).toBe('Logement : Studio');
    const [buyOut] = lines({ love: 'single', buyOut: true }, at(1, { privateLife: COUPLE }));
    expect(buyOut[0]).toMatch(/^Rachat de sa part −[\d ]+ €$/);
  });

  it('ne compte pas les économies d’un deuil', () => {
    const game = at(1, { privateLife: { ...newGame.privateLife, dogSince: 0 } });
    expect(describeEffect({ life: { hasDog: false } }, game)).toEqual([]);
    expect(plain(describeEffect({ life: { hasDog: true } }, at())[0].text)).toBe('Dépenses +55 €/mois');
  });

  it('montre ce qu’un choix laisse sur le compte, à la même échelle pour tous', () => {
    const choice = (cash: number, ...others: number[]): EventChoice => ({
      id: 'test',
      label: 'Test',
      outcomes: [cash, ...others].map((amount) => ({
        probability: 1,
        text: 'Test',
        effects: [{ cash: amount }],
      })),
    });
    const bars = (cash: number, ...choices: EventChoice[]) =>
      getBalanceChanges(choices, at(1, { cash }), false);

    expect(bars(1_000, choice(-250), choice(1_000), choice(0), choice(-15), choice(-100, -200))).toEqual([
      { after: 750, kept: 0.375, moved: 0.125, isGain: false },
      { after: 2_000, kept: 0.5, moved: 0.5, isGain: true },
      null,
      // Trop peu pour se voir, puis un montant qui dépend de l'issue.
      null,
      null,
    ]);
    // Un découvert vide la barre ; un compte déjà vide n'en a pas.
    expect(bars(200, choice(-500))).toEqual([{ after: -300, kept: 0, moved: 1, isGain: false }]);
    expect(bars(-100, choice(-500))).toEqual([null]);
    expect(bars(-100, choice(500))).toEqual([{ after: 400, kept: 0, moved: 1, isGain: true }]);
  });
});

describe('textes de la carrière', () => {
  const start = (profileId: string, overrides: Partial<GameState> = {}): GameState => ({
    ...createInitialState(1, { ...PLAYER, profileId }),
    ...overrides,
  });

  it('alerte dès que les revenus prennent 5 % de retard sur le marché', () => {
    const at = (share: number, profileId = 'first-job') => {
      const state = start(profileId);
      const { text, isLate } = describeJob({ ...state, baseSalary: state.baseSalary * share });
      return [plain(text), isLate];
    };
    expect(at(1)).toEqual(['Ton salaire suit le prix du marché.', false]);
    expect(at(0.96)).toEqual(['Ton salaire suit le prix du marché.', false]);
    expect(at(0.8)).toEqual([
      'Le marché paie 25 % de plus pour ton travail. Ton salaire ne suit pas les prix : à toi de demander mieux.',
      true,
    ]);
    expect(at(0.8, 'freelance')[0]).toMatch(/Tes tarifs ne suivent pas les prix : à toi de les augmenter\.$/);
    expect(at(1.2)).toEqual([
      'Tu gagnes mieux que le prix du marché. La prochaine hausse sera plus dure à obtenir.',
      false,
    ]);
  });

  it('n’alerte ni pendant les études ni à la tête d’une entreprise', () => {
    for (const workStatus of ['student', 'founder'] as const) {
      const state = start('first-job', { workStatus, baseSalary: 100 });
      expect(describeJob(state).isLate).toBe(false);
    }
  });

  it('chiffre ce que rapporte chaque démarche', () => {
    const gains = (state: GameState) =>
      getCareerOptions(state).map((option) => [option.move.id, plain(describeCareerGain(option))]);
    expect(gains(start('first-job', { month: 12 }))).toEqual([
      ['ask-raise', expect.stringMatching(/^\+[\d,]+ %$/)],
      ['change-job', expect.stringMatching(/^\+[\d,]+ %$/)],
      ['train', '+4 % dans 8 mois'],
    ]);
    expect(gains(start('student', { month: 6 }))).toEqual([
      ['extra-shifts', '+25 % pendant 4 mois'],
      ['tutoring', '+13 % pendant 6 mois'],
    ]);
  });

  it('dit quand retenter une démarche', () => {
    const options = getCareerOptions(
      start('first-job', { month: 20, careerHistory: { 'ask-raise': 15, 'change-job': 0 } }),
    );
    expect(plain(describeWaiting(options))).toBe(
      'Demander une augmentation : dans 7 mois. Changer d’entreprise : dans 1 an et 4 mois.',
    );
    expect(describeWaiting([])).toBe('');
  });
});

describe('textes du bilan de retraite', () => {
  const report = (overrides: Partial<RetirementReport> = {}): RetirementReport => ({
    month: 507,
    startMonth: 0,
    netWorth: 600_000,
    homeEquity: 0,
    monthlyExpenses: 2_000,
    gains: [
      { assetId: 'world-etf', amount: 420_000 },
      { assetId: 'checking-account', amount: -20_000 },
    ],
    workIncome: 900_000,
    taxes: 60_000,
    fees: 20_000,
    loanInterest: 10_000,
    passiveNetWorth: 500_000,
    ...overrides,
  });

  it('dit si le patrimoine peut remplacer un revenu', () => {
    expect(describeIndependence(report())).toContain('travailler devient un choix');
    expect(plain(describeIndependence(report({ netWorth: 300_000 })))).toBe(
      'Ton patrimoine peut payer 50 % de tes dépenses. Le reste viendrait d’une pension ou d’un travail.',
    );
    for (const netWorth of [0, -4_000]) {
      expect(describeIndependence(report({ netWorth }))).toContain('ne peut pas encore');
    }
    expect(describeIndependence(report({ monthlyExpenses: 0 }))).toContain('devient un choix');
  });

  it('compare sans flatter ni accabler', () => {
    const versus = (passiveNetWorth: number) => plain(describeComparison(report({ passiveNetWorth })));
    expect(versus(500_000)).toContain('100 000 € de plus. Tu as pris plus de risques');
    expect(versus(1_600_000)).toContain('Elle aurait donné 1 M€ de plus');
    expect(versus(590_000)).toContain('Match nul');
    expect(versus(-5_000)).toContain('n’auraient pas suffi à payer ta vie');
    // Tout le monde a fini dans le rouge : seul l'écart compte encore.
    const both = report({ netWorth: -2_000, passiveNetWorth: -5_000 });
    expect(plain(describeComparison(both))).toContain('3 000 € de plus');
  });

  it('sépare l’épargne du joueur de ce que ses placements ont ajouté', () => {
    // 600 000 € de patrimoine, dont 400 000 € de gains.
    expect(plain(describeSources(report()))).toContain('Sur 100 € de patrimoine, 67 €');
    expect(describeSources(report({ netWorth: 300_000 }))).toContain('tout entier de tes placements');
    const gains = [{ assetId: 'crypto', amount: -30_000 }];
    expect(describeSources(report({ gains }))).toContain('coûté plus');
    expect(describeSources(report({ gains: [], netWorth: 0 }))).toContain('coûté plus');
  });

  it('rapporte les coûts aux revenus, et signale ce qui aurait aidé', () => {
    expect(plain(describeCosts(report()))).toBe(
      'L’équivalent de 10 % de tes revenus du travail. Un PEA aurait allégé l’impôt sur tes gains en bourse.',
    );
    const gains = [
      { assetId: 'equity-savings-plan', amount: 50_000 },
      { assetId: 'hotel-group', amount: 10_000 },
    ];
    expect(describeCosts(report({ gains, workIncome: 0 }))).toBe(
      'Ton groupe hôtelier paie ses propres impôts, frais et intérêts, à part.',
    );
  });

  it('précise l’unité des montants et le début des comptes', () => {
    expect(describeScope(report())).toBe(
      'Tous les montants sont en euros d’avril 2069, inflation déduite.',
    );
    expect(plain(describeScope(report({ month: 516, startMonth: 6 })))).toBe(
      'Tous les montants sont en euros de janvier 2070, inflation déduite. Les comptes commencent en juillet 2027 : ce que tu possédais alors compte comme mis de côté par toi.',
    );
  });
});

describe('fichier d’export', () => {
  const start = (firstName: string, month: number): GameState => ({
    ...createInitialState(1, { ...PLAYER, firstName, profileId: 'first-job' }),
    month,
  });

  it('porte un nom clair, sans accent ni espace', () => {
    expect(getSaveFileName(start('Zoé-Lou d’Été', 170))).toBe(
      'interet-compose-zoe-lou-d-ete-2041-03.json',
    );
    expect(getSaveFileName(start('李', 11))).toBe('interet-compose-2027-12.json');
    expect(getSaveFileName({ ...start('Ana', 0), player: null })).toBe(
      'interet-compose-2027-01.json',
    );
  });

  it('résume une partie avant de la remplacer', () => {
    expect(plain(describeSave(start('Camille', 6)))).toBe(
      'Camille, 23 ans, juillet 2027. Niveau 1, 1 500 € de patrimoine.',
    );
  });

  it('relit une partie, et refuse un journal que l’interface ne sait pas raconter', () => {
    const game = start('Camille', 0);
    const write = (journal: unknown) =>
      JSON.stringify({ state: { game: { ...game, journal } }, version: SAVE_VERSION });
    expect(readSaveText(write(game.journal))).toEqual({ ok: true, game });
    const refusal = { ok: false, error: 'damaged-save' };
    expect(readSaveText(write([{ month: 0, kind: 'unknown' }]))).toEqual(refusal);
    expect(readSaveText('')).toEqual({ ok: false, error: 'not-a-save' });
  });
});

describe('vente de titres', () => {
  const ETF = 'world-etf';
  const CRYPTO = 'crypto';
  const holding = (costBasis: number, assetId = ETF): GameState => {
    const state = createInitialState(1, { ...PLAYER, profileId: 'first-job' });
    return {
      ...state,
      unlockedLevel: 4,
      holdings: { [assetId]: { units: 100, costBasis } },
      market: { ...state.market, prices: { ...state.market.prices, [assetId]: 100 } },
    };
  };
  const sell = (state: GameState, assetId = ETF) =>
    plain(
      describeSecuritySale(
        state,
        unwrap(sellSecurity(state, assetId, 100)).state,
        requireAsset(GAME_DATA, assetId, 'security'),
      ),
    );

  it('annonce la somme reçue, et ce que devient une perte', () => {
    // 10 000 € vendus, 20 € de frais.
    expect(sell(holding(9_980))).toBe('Tu recevras 9 980,00 €, frais déduits.');
    expect(sell(holding(8_980))).toBe('Tu recevras 9 666,00 €, frais et impôt sur le gain déduits.');
    expect(sell(holding(12_980))).toBe(
      'Tu recevras 9 980,00 €, frais déduits. Ta perte de 3 000 € se déduira de tes prochains gains en bourse.',
    );
    const withLosses = { ...holding(8_980), capitalLosses: [{ month: 0, amount: 600 }] };
    expect(sell(withLosses)).toBe(
      'Tu recevras 9 854,40 €, frais et impôt sur le gain déduits. Tes pertes passées effacent l’impôt sur 600 € de gain.',
    );
    const allDeducted = { ...holding(8_980), capitalLosses: [{ month: 0, amount: 5_000 }] };
    expect(sell(allDeducted)).toBe(
      'Tu recevras 9 980,00 €, frais déduits. Tes pertes passées effacent l’impôt sur 1 000 € de gain.',
    );
  });

  it('dit ce que coûte la fermeture d’un PEA, et ce que devient une perte', () => {
    const opened = unwrap(openPea({ ...holding(10_000), cash: 10_000 })).state;
    const state = unwrap(buyInPea(opened, ETF, 10_000)).state;
    const close = (price: number, isMature: boolean) => {
      const before = {
        ...state,
        market: { ...state.market, prices: { ...state.market.prices, [ETF]: price } },
      };
      return plain(describePeaClosing(before, unwrap(closePea(before)).state, isMature));
    };
    expect(close(150, false)).toBe(
      'Le gain serait imposé à 31,4 %, et un nouveau plan repartirait pour cinq ans.',
    );
    expect(close(150, true)).toBe(
      'Un nouveau plan repartirait pour cinq ans : un simple retrait suffit souvent.',
    );
    // 10 000 € versés, 99,8 parts vendues 50 €, 0,2 % de frais.
    expect(close(50, true)).toBe(
      'Ta perte de 5 020 € se déduira de tes prochains gains en bourse, mais un nouveau plan repartirait pour cinq ans.',
    );
  });

  it('prévient qu’une perte en crypto ne se déduit pas', () => {
    // 10 000 € vendus, 100 € de frais.
    expect(sell(holding(9_900, CRYPTO), CRYPTO)).toBe('Tu recevras 9 900,00 €, frais déduits.');
    expect(sell(holding(12_000, CRYPTO), CRYPTO)).toBe(
      'Tu recevras 9 900,00 €, frais déduits. Cette perte ne réduira pas tes impôts : seules celles de la bourse se déduisent.',
    );
  });
});

describe('textes des hôtels', () => {
  it('présente un hôtel et son état', () => {
    expect(describePlace({ stars: 3, destinationId: 'annecy' })).toBe('3 étoiles · Annecy');
    expect(describePlace({ stars: 6, destinationId: 'paris' })).toBe('Palace · Paris');
    expect([1, 0.9, 0.7, 0.5, 0.3, 0.29].map(describeCondition)).toEqual([
      'Comme neuf',
      'Comme neuf',
      'Bon état',
      'Correct',
      'Fatigué',
      'À refaire',
    ]);
    expect([isWornOut({ condition: 0.39 }), isWornOut({ condition: 0.4 })]).toEqual([true, false]);
  });

  it('nomme chaque chantier', () => {
    const name = (work: Parameters<typeof describeWork>[0]) =>
      plain(describeWork(work, { stars: 5 }));
    expect(name({ kind: 'renovation', styleId: 'design', isPhased: true })).toBe(
      'Rénovation par étages',
    );
    expect(name({ kind: 'upgrade', styleId: 'design' })).toBe('Passage en Palace');
    expect(name({ kind: 'extension', rooms: 1 })).toBe('Agrandissement de 1 chambre');
    expect(name({ kind: 'amenity', amenityId: 'spa' })).toBe('Installation : Spa');
    expect(name({ kind: 'construction' })).toBe('Construction');
  });

  it('annonce les travaux finis, en une seule fois quand il y en a plusieurs', () => {
    const finish = (...names: string[]) =>
      describeFinishedWorks(
        names.map((name) => ({
          hotel: createTestHotel({ name }),
          work: { kind: 'renovation', styleId: 'classic', isPhased: false },
        })),
      );
    expect(finish('Le Quai Rambert')).toEqual({
      title: 'Travaux terminés au Quai Rambert',
      text: 'Rénovation. Les clients vont vite s’en apercevoir.',
    });
    expect(finish('A', 'B')).toEqual({
      title: 'Travaux terminés dans 2 hôtels',
      text: 'A et B. Les clients vont vite s’en apercevoir.',
    });
    expect(finish('A', 'B', 'C', 'D').text).toMatch(/^A, B, C et 1 autre\./);
  });

  it('signale ce qui occupe un hôtel', () => {
    const work = { kind: 'extension', rooms: 2 } as const;
    const project = { work, cost: 1, totalMonths: 9, monthsLeft: 4, closedShare: 0 };
    const status = (...args: Parameters<typeof createTestHotel>) =>
      describeStatus(createTestHotel(...args), 12);
    expect(status()).toBeNull();
    expect(status({ project })).toBe('En travaux, encore 4 mois');
    expect(status({ project: { ...project, closedShare: 1 } })).toBe(
      'Fermé pour travaux, encore 4 mois',
    );
    expect(status({ project: { ...project, work: { kind: 'construction' } } })).toBe(
      'Ouvre dans 4 mois',
    );
    expect(status({ condition: 0.2 })).toBe('À rénover');
    const { policies } = createTestHotel();
    const seasonal = { destinationId: 'santorini', policies: { ...policies, isClosedOffSeason: true } };
    expect(status(seasonal)).toBe('Fermé hors saison');
    expect(describeStatus(createTestHotel(seasonal), 7)).toBeNull();
  });

  it('regroupe les mois qui se suivent, même à cheval sur deux années', () => {
    expect(describeMonths([0, 1, 2, 10, 11])).toBe('nov. à mars');
    expect(describeMonths([0, 1])).toBe('janv., févr.');
    expect(describeMonths([3])).toBe('avr.');
    expect(describeMonths([1, 6, 7, 8])).toBe('févr., juil. à sept.');
    expect(describeMonths(Array.from({ length: 12 }, (_, month) => month))).toBe('toute l’année');
    expect(describeMonths([])).toBe('');
  });

  it('résume la conjoncture et la mode', () => {
    expect([1.02, 0.95, 0.9, 0.78].map(describeTourism)).toEqual([
      'Porteuse',
      'Normale',
      'En baisse',
      'En crise',
    ]);
    expect([0.1, 0.05, 0, -0.05, -0.1].map(describeTrend)).toEqual([
      'Très en vue',
      'En vogue',
      'Stable',
      'Un peu délaissée',
      'Passée de mode',
    ]);
  });

  const neutral = createNeutralContext(1, GAME_DATA.hotels);

  it('situe le taux du marché par rapport à une année ordinaire', () => {
    const at = (marketRate: number) => describeMarketRate({ ...neutral, marketRate });
    expect(at(0.041)).toContain('Plus haut');
    expect(at(0.035)).toBe('Proche de la moyenne.');
    expect(at(0.019)).toContain('Plus bas');
  });

  it('dit ce qu’une récession ferait de la dette', () => {
    const hotel = createTestHotel({ condition: 1 });
    const value = getHotelValue(hotel, neutral);
    /** Groupe qui doit `share` de la valeur de son hôtel. */
    const describe = (share: number, cash = 0) => {
      const loan = createTestLoan(value * share);
      const group = createTestGroup({ cash, hotels: [{ ...hotel, loan }] });
      const { text, isRisky } = describeDebt(group, neutral);
      return [plain(text), isRisky];
    };
    expect(describe(0.42)).toEqual([
      'Une récession la porterait à 66 %, sous la limite de 75 % de la banque.',
      false,
    ]);
    expect(describe(0.6)).toEqual([
      'Une récession la porterait à 94 %, et la banque réagit dès 75 %.',
      true,
    ]);
    expect(describe(0.8)).toEqual(['C’est plus que les 75 % acceptés par la banque.', true]);
    expect(describe(0.4, value)).toEqual(['La trésorerie suffirait à tout rembourser.', false]);
  });

  describe('avertissement de la banque', () => {
    /** Chantier : il vaut ce qu'il a coûté, donc des comptes ronds. */
    const site: HotelProject = {
      work: { kind: 'construction' },
      cost: 1_000_000,
      totalMonths: 18,
      monthsLeft: 6,
      closedShare: 1,
    };
    const createSite = (name: string, borrowed: number): Hotel =>
      createTestHotel({ id: name, name, project: site, loan: createTestLoan(borrowed) });
    const warn = (hotels: Hotel[], cash: number, monthsOverLimit = 1) => {
      const group = createTestGroup({ cash, hotels, monthsOverLimit });
      const warning = describeBankWarning(group, neutral);
      return warning && [warning.title, plain(warning.text)];
    };

    it('se tait tant que tout va bien', () => {
      expect(warn([createTestHotel()], 0)).toBeNull();
      expect(warn([createSite('Le Ponton', 740_000)], 0)).toBeNull();
      expect(warn([], 5_000)).toBeNull();
    });

    it('explique ce que coûte un découvert encore accepté', () => {
      const hotels = [createTestHotel()];
      const limit = getGroupOverdraftLimit(createTestGroup({ hotels }), neutral);
      expect(warn(hotels, -1_000)).toEqual([
        'Le groupe est à découvert',
        `La banque facture 9 % d’intérêts par an et accepte jusqu’à ${plain(formatShortEuros(limit))} de découvert. Au-delà, elle finira par vendre un hôtel.`,
      ]);
    });

    it('annonce le délai, la somme à apporter et, le dernier mois, l’hôtel menacé', () => {
      const hotels = [createSite('Le Ponton', 700_000), createSite('Hôtel Canut', 900_000)];
      const text = (sale: string) =>
        `Elle atteint 79 % de la valeur de tes hôtels, et la banque n’en accepte que 75 %. Si rien ne change, elle vendra ${sale}, 20 % sous son prix. Seul un apport de 80 000 € la rassurerait.`;
      expect([0, 1, 2, 3].map((months) => warn(hotels, 20_000, months)?.[1])).toEqual([
        text('un de tes hôtels dans 3 mois'),
        text('un de tes hôtels dans 2 mois'),
        text('Le Ponton le mois prochain'),
        text('Le Ponton le mois prochain'),
      ]);
      expect(warn(hotels, 20_000)?.[0]).toBe('La banque s’inquiète de ta dette');
    });

    it('prévient quand la fin du groupe est proche', () => {
      expect(warn([createSite('Le Ponton', 800_000)], 0)?.[1]).toBe(
        'Elle atteint 80 % de la valeur de tes hôtels, et la banque n’en accepte que 75 %. Si rien ne change, elle vendra Le Ponton dans 2 mois, 20 % sous son prix. Ce serait la fin du groupe. Seul un apport de 50 000 € la rassurerait.',
      );
      const both = [createSite('Le Ponton', 900_000), createSite('Hôtel Canut', 900_000)];
      expect(warn(both, 0)?.[1]).toContain(
        'elle vendra tous tes hôtels dans 2 mois, 20 % sous leur prix. Ce serait la fin du groupe. Seul un apport de 300 000 €',
      );
    });

    it('propose de vendre soi-même quand cela peut suffire', () => {
      const hotels = [createTestHotel({ name: 'Hôtel Canut' })];
      const limit = getGroupOverdraftLimit(createTestGroup({ hotels }), neutral);
      const [title, text] = warn(hotels, -limit - 12_345)!;
      expect(title).toBe('La banque perd patience');
      expect(text).toBe(
        `Le découvert dépasse les ${plain(formatShortEuros(limit))} autorisés. Si rien ne change, elle vendra l’Hôtel Canut dans 2 mois, 20 % sous son prix. Apporte 12 345 €, ou vends un hôtel toi-même.`,
      );
    });
  });
});

describe('messages', () => {
  it('explique chaque refus en français, par une phrase complète', () => {
    for (const [error, message] of Object.entries(ERROR_MESSAGES)) {
      expect(message, error).toMatch(/^[A-ZÀÉÊ].*\.$/);
    }
  });

  it('mesure l’avancement des conditions hôtelières sans arrondir vers le haut', () => {
    const describe = (metric: 'hotelCount' | 'hotelRoomCount' | 'hotelRating', required: number, current: number) => {
      const { label, progress } = describeRequirement({ metric, required, current, met: false });
      return [label, progress].map(plain);
    };
    expect(describe('hotelCount', 10, 3)).toEqual(['Diriger 10 hôtels', '3 sur 10']);
    expect(describe('hotelRoomCount', 300, 299)).toEqual(['Réunir 300 chambres', '299 sur 300']);
    expect(describe('hotelRating', 8.5, 8.49)).toEqual(['Obtenir 8,5 de note moyenne', '8,4 sur 10']);
  });
});
