import type {
  ActionResult,
  ActiveLoan,
  Business,
  BusinessCommitment,
  GameData,
  GameState,
  JournalEvent,
  LifeGoal,
  MonthlyReport,
  Player,
  Property,
  WorkStatus,
} from '../types';
import { advanceBusiness, getExpectedProfit } from './business';
import {
  gainExperience,
  getComebackSalary,
  getMonthlySalary,
  getMoraleBaseline,
  getSalaryShare,
  getWorkCapacity,
  returnToWork,
} from './career';
import { clampMorale, fail, isPositiveAmount, normalizeName, remember, succeed, sum } from './common';
import { applyEffect, openMonthlyEvent, triggerEffects } from './events';
import {
  buildAmortizationSchedule,
  calculateDividendTax,
  calculateMonthlyPayment,
  calculateMonthlyTax,
  compoundFutureValue,
  inflateCost,
} from './finance';
import {
  findAsset,
  GAME_DATA,
  getMarketAssets,
  requireAsset,
  requireOnlyAsset,
} from './gameData';
import { advanceHotelGroup, getBankConcern, getHotelContext } from './hotelGroup';
import { createLedger, recordFlow, recordMonth } from './ledger';
import {
  advanceMarket,
  createMarket,
  createRandom,
  nextGaussian,
  type RandomGenerator,
} from './market';
import { celebrateRetirement } from './retirement';
import { getProgress, getPurchaseError, updateUnlockedLevel } from './unlocks';
import {
  getBusinessProceeds,
  getHistory,
  getLiquidationValue,
  getMonthlyExpenses,
  getMonthsToPeaMaturity,
  getPlayerMetrics,
  getPropertyProceeds,
  getSaleResult,
} from './wealth';

/**
 * Régularité des revenus du travail et part que la banque accepte de compter pour un crédit.
 * Avec une volatilité de 0,35, huit mois sur dix se situent entre 60 % et 147 % de la moyenne.
 */
const WORK_RULES: Record<WorkStatus, { incomeVolatility: number; bankableShare: number }> = {
  student: { incomeVolatility: 0, bankableShare: 0 },
  employee: { incomeVolatility: 0, bankableShare: 1 },
  freelance: { incomeVolatility: 0.35, bankableShare: 0.7 },
  // Sans salaire ni bilans solides, une jeune entreprise ne rassure pas la banque.
  founder: { incomeVolatility: 0, bankableShare: 0 },
};

export const MAX_FIRST_NAME_LENGTH = 20;

/** Sans événement, le moral revient de ce nombre de points par mois vers son niveau habituel. */
const MORALE_DRIFT = 0.5;
const OVERDRAFT_MORALE_PENALTY = 4;
/** Voir la banque liquider son groupe hôtelier laisse des traces. */
const GROUP_FAILURE_MORALE = -20;

/** Les banques ne comptent que 70 % des loyers dans les revenus d'un emprunteur. */
const RENT_SHARE_IN_DEBT_RATIO = 0.7;

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------

const findProfile = (data: GameData, player: Player | null) =>
  data.profiles.find(({ id }) => id === player?.profileId);

/** Objectif de vie du joueur ; undefined pour une partie sans personnage. */
export const getLifeGoal = (
  player: Player | null,
  data: GameData = GAME_DATA,
): LifeGoal | undefined => data.goals.find(({ id }) => id === player?.goalId);

// ---------------------------------------------------------------------------
// Début de partie
// ---------------------------------------------------------------------------

/** Prénom propre : une majuscule, sans espaces superflus ni excès de longueur ; vide si inutilisable. */
export function normalizeFirstName(input: string): string {
  const name = normalizeName(input, MAX_FIRST_NAME_LENGTH);
  return name.charAt(0).toLocaleUpperCase('fr-FR') + name.slice(1);
}

/**
 * Nouvelle partie pour le personnage choisi. La même graine redonne exactement le même marché,
 * quel que soit le personnage.
 */
export function createInitialState(
  seed: number,
  player: Player,
  data: GameData = GAME_DATA,
): GameState {
  const firstName = normalizeFirstName(player.firstName);
  const profile = findProfile(data, player);
  if (!firstName || !profile || !getLifeGoal(player, data)) {
    throw new RangeError(`Invalid player: ${JSON.stringify(player)}`);
  }
  // Les premiers tirages de la graine initialisent les autres suites de hasard.
  const seeds = createRandom(seed);
  const lifeSeed = Math.floor(seeds.next() * 2 ** 32);
  const hotelSeed = Math.floor(seeds.next() * 2 ** 32);
  const state: GameState = {
    player: { ...player, firstName },
    startAge: profile.age,
    workStatus: profile.workStatus,
    month: 0,
    status: 'playing',
    randomStates: { market: seed >>> 0, life: lifeSeed, hotels: hotelSeed },
    market: createMarket(getMarketAssets(data)),
    cash: profile.cash,
    baseSalary: profile.monthlyIncome,
    marketSalary: profile.monthlyIncome,
    careerHistory: {},
    baseExpenses: profile.monthlyExpenses,
    morale: profile.morale,
    savings: {},
    holdings: {},
    pea: null,
    capitalLosses: [],
    properties: [],
    nextPropertyNumber: 1,
    businesses: [],
    nextBusinessNumber: 1,
    hotelGroup: null,
    unlockedLevel: 1,
    scheduledEffects: [],
    scheduledEvents: [],
    modifiers: [],
    pendingEventId: null,
    pendingEventHotelIds: [],
    eventHistory: {},
    lastReport: null,
    history: [],
    journal: [{ month: 0, kind: 'start', cash: profile.cash }],
    ledger: createLedger({ month: 0, priceLevel: 1 }, profile.cash),
    retirementReport: null,
  };
  return triggerEffects(state, profile.effects, [], data);
}

// ---------------------------------------------------------------------------
// Tour de jeu
// ---------------------------------------------------------------------------

/** Loyers, charges et mensualités du mois pour tous les biens du joueur. */
function settleProperties(state: GameState, data: GameData, random: RandomGenerator) {
  const { priceLevel } = state.market;
  let rent = 0;
  let propertyCharges = 0;
  let loanPayments = 0;
  let loanInterest = 0;
  const rents: Record<string, number> = {};
  const flows: Record<string, number> = {};

  const properties = state.properties.map((property): Property => {
    const asset = requireAsset(data, property.assetId, 'realEstate');
    const isOccupied = random.next() >= asset.vacancyRate;
    const received = isOccupied ? asset.monthlyRent * priceLevel : 0;
    const charges = asset.monthlyCharges * priceLevel;
    rent += received;
    propertyCharges += charges;
    rents[asset.id] = (rents[asset.id] ?? 0) + received;
    flows[asset.id] = (flows[asset.id] ?? 0) + received - charges;

    if (!property.loan) {
      return property;
    }
    const { terms, monthsPaid } = property.loan;
    const { payment, interestPart } = buildAmortizationSchedule(terms)[monthsPaid];
    loanPayments += payment;
    loanInterest += interestPart;
    flows[asset.id] -= payment;
    const isPaidOff = monthsPaid + 1 === terms.durationMonths;
    return { ...property, loan: isPaidOff ? null : { terms, monthsPaid: monthsPaid + 1 } };
  });

  return { properties, rent, propertyCharges, loanPayments, loanInterest, rents, flows };
}

/** Résultat du mois et sort de chaque entreprise du joueur. */
function settleBusinesses(state: GameState, data: GameData, random: RandomGenerator) {
  const businesses: Business[] = [];
  const failedBusinesses: Business[] = [];
  const flows: Record<string, number> = {};
  let businessProfit = 0;
  let failureMorale = 0;

  for (const current of state.businesses) {
    const asset = requireAsset(data, current.assetId, 'business');
    const result = advanceBusiness(current, asset, state.market.phase, random);
    const { business } = result;
    // À plein temps, l'entreprise gagne moins quand le joueur travaille moins.
    const isSlowed = current.commitment === 'full-time' && result.profit > 0;
    const profit = isSlowed ? result.profit * getWorkCapacity(state) : result.profit;
    businessProfit += profit;
    flows[asset.id] = (flows[asset.id] ?? 0) + profit - calculateDividendTax(profit);
    if (business) {
      businesses.push(business);
    } else {
      failedBusinesses.push(current);
      failureMorale += asset.failureMorale;
    }
  }

  return { businesses, failedBusinesses, businessProfit, failureMorale, flows };
}

/** Revenus du travail du mois. Seuls les revenus variables consomment du hasard. */
function drawSalary(state: GameState, data: GameData, random: RandomGenerator): number {
  const { incomeVolatility } = WORK_RULES[state.workStatus];
  const expected = getMonthlySalary(state, data);
  if (incomeVolatility === 0) {
    return expected;
  }
  // Tirage log-normal, recentré pour que la moyenne reste le revenu attendu.
  const luck = incomeVolatility * nextGaussian(random) - incomeVolatility ** 2 / 2;
  return expected * Math.exp(luck);
}

/** Écrit au journal ce que la fin du mois a changé pour le joueur et son groupe hôtelier. */
function rememberMonth(
  before: GameState,
  after: GameState,
  groupEvents: JournalEvent[],
  data: GameData,
): GameState {
  let next = groupEvents.reduce(remember, after);
  if (after.market.phase === 'crash' && before.market.phase !== 'crash') {
    next = remember(next, { kind: 'crash' });
  }
  for (const { assetId, costBasis } of after.lastReport?.failedBusinesses ?? []) {
    next = remember(next, { kind: 'business-failed', assetId, loss: costBasis });
  }
  if (
    after.pea &&
    getMonthsToPeaMaturity(after.pea, before.month, data) > 0 &&
    getMonthsToPeaMaturity(after.pea, after.month, data) === 0
  ) {
    next = remember(next, { kind: 'pea-matured' });
  }
  if (after.status === 'bankrupt') {
    return remember(next, { kind: 'bankruptcy' });
  }
  if (after.unlockedLevel > before.unlockedLevel) {
    next = remember(next, { kind: 'level-up', level: after.unlockedLevel });
  }
  const goal = getLifeGoal(after.player, data);
  if (
    goal &&
    !hasReachedGoal(after, goal.id) &&
    getProgress(goal.requirements, getPlayerMetrics(after, data)).every(({ met }) => met)
  ) {
    next = remember(next, { kind: 'goal-reached', goalId: goal.id });
  }
  return next;
}

export const hasReachedGoal = ({ journal }: GameState, goalId: string): boolean =>
  journal.some((entry) => entry.kind === 'goal-reached' && entry.goalId === goalId);

/** Joue un mois : revenus, impôt, dépenses, marché, puis tirage d'un éventuel événement. */
export function advanceMonth(state: GameState, data: GameData = GAME_DATA): ActionResult {
  if (state.status === 'bankrupt') {
    return fail('game-over');
  }
  if (state.pendingEventId !== null) {
    return fail('event-pending');
  }

  const marketRandom = createRandom(state.randomStates.market);
  const lifeRandom = createRandom(state.randomStates.life);
  const hotelRandom = createRandom(state.randomStates.hotels);
  const checkingAccount = requireOnlyAsset(data, 'checking');
  const month = state.month + 1;

  // 1. Mouvements du compte courant, aux prix du début du mois.
  const { properties, rent, propertyCharges, loanPayments, ...estate } = settleProperties(
    state,
    data,
    lifeRandom,
  );
  const { businesses, failedBusinesses, businessProfit, failureMorale, ...company } =
    settleBusinesses(state, data, lifeRandom);
  const salary = drawSalary(state, data, lifeRandom);
  const livingExpenses = getMonthlyExpenses(state);
  const incomeTax = calculateMonthlyTax(salary, rent, state.market.priceLevel);
  const tax = incomeTax + calculateDividendTax(businessProfit);
  const overdraftFees =
    state.cash < 0
      ? state.cash - compoundFutureValue(state.cash, checkingAccount.overdraftAnnualRate, 1)
      : 0;
  const dueEffects = state.scheduledEffects.filter(({ dueMonth }) => dueMonth <= month);
  const eventCash = sum(dueEffects.map(({ effect }) => effect.cash ?? 0));
  const regularCashFlow =
    salary +
    rent +
    businessProfit -
    livingExpenses -
    propertyCharges -
    loanPayments -
    tax -
    overdraftFees;

  // 2. Intérêts des livrets, versés même au-delà du plafond de versement.
  const savings = Object.fromEntries(
    Object.entries(state.savings).map(([assetId, balance]) => [
      assetId,
      compoundFutureValue(balance, requireAsset(data, assetId, 'savings').annualRate, 1),
    ]),
  );

  const report: MonthlyReport = {
    salary,
    rent,
    businessProfit,
    eventCash,
    livingExpenses,
    propertyCharges,
    loanPayments,
    tax,
    overdraftFees,
    netCashFlow: regularCashFlow + eventCash,
    savingsInterest: sum(Object.values(savings)) - sum(Object.values(state.savings)),
    failedBusinesses,
  };

  // 3. Groupe hôtelier : ses comptes restent séparés de ceux du joueur.
  const { group: hotelGroup, events: groupEvents } = state.hotelGroup
    ? advanceHotelGroup(
        state.hotelGroup,
        {
          month,
          level: state.unlockedLevel,
          phase: state.market.phase,
          priceLevel: state.market.priceLevel,
        },
        data.hotels,
        hotelRandom,
      )
    : { group: null, events: [] };
  const groupMorale = state.hotelGroup && !hotelGroup ? GROUP_FAILURE_MORALE : 0;

  // 4. Marché, inflation et fin des variations temporaires.
  const market = advanceMarket(state.market, getMarketAssets(data), marketRandom);
  let next: GameState = {
    ...state,
    month,
    market,
    cash: state.cash + regularCashFlow,
    savings,
    properties,
    businesses,
    hotelGroup,
    marketSalary: gainExperience(state, data),
    morale: clampMorale(state.morale + failureMorale + groupMorale),
    baseExpenses: inflateCost(state.baseExpenses, market.annualInflation, 1),
    modifiers: state.modifiers.filter(({ lastMonth }) => lastMonth > month),
    scheduledEffects: state.scheduledEffects.filter(({ dueMonth }) => dueMonth > month),
    lastReport: report,
    // Le mois se termine : ses derniers achats, ventes et choix y sont compris.
    history: getHistory(state, data),
  };

  const salaryShare = getSalaryShare(state, data);
  const rentTax = incomeTax - calculateMonthlyTax(salary, 0, state.market.priceLevel);
  const estateFlows = Object.entries(estate.flows).map(([assetId, flow]) => [
    assetId,
    rent > 0 ? flow - (rentTax * estate.rents[assetId]) / rent : flow,
  ]);
  next.ledger = recordMonth(
    state,
    next,
    {
      salary,
      jobIncome: salaryShare > 0 ? salary / salaryShare : getComebackSalary(state, data),
      eventCash,
      assetFlows: { ...company.flows, ...Object.fromEntries(estateFlows) },
      taxes: tax,
      overdraftFees,
      loanInterest: estate.loanInterest,
    },
    data,
  );
  next = failedBusinesses.reduce(
    (current, business) => returnToWork(current, business, data),
    next,
  );

  // 5. Conséquences différées des anciens choix, puis moral.
  next = dueEffects.reduce(
    (current, { effect, hotelIds = [] }) =>
      applyEffect(current, effect, 'consequence', hotelIds, data),
    next,
  );
  const moraleGap = getMoraleBaseline(next, data) - next.morale;
  const moraleDrift = Math.sign(moraleGap) * Math.min(Math.abs(moraleGap), MORALE_DRIFT);
  const overdraftPenalty = next.cash < 0 ? OVERDRAFT_MORALE_PENALTY : 0;
  next.morale = clampMorale(next.morale + moraleDrift - overdraftPenalty);

  // 6. Faillite : découvert dépassé, même en vendant tout.
  const isBankrupt =
    next.cash < -checkingAccount.overdraftLimit &&
    next.cash + getLiquidationValue(next, data) < -checkingAccount.overdraftLimit;
  next.status = isBankrupt ? 'bankrupt' : 'playing';

  // 7. Déblocages et événement du mois.
  if (!isBankrupt) {
    next.unlockedLevel = updateUnlockedLevel(next.unlockedLevel, getPlayerMetrics(next, data));
    next = openMonthlyEvent(next, data, lifeRandom);
  }

  next.randomStates = {
    market: marketRandom.getState(),
    life: lifeRandom.getState(),
    hotels: hotelRandom.getState(),
  };

  // 8. Souvenirs du mois, et bilan complet à l'âge de la retraite.
  next = rememberMonth(state, next, groupEvents, data);
  return succeed(isBankrupt ? next : celebrateRetirement(next, data));
}

/** Vrai si la banque s'inquiète du groupe hôtelier : elle finira par vendre un hôtel. */
export function isBankAlarmed(
  { hotelGroup, market }: GameState,
  data: GameData = GAME_DATA,
): boolean {
  return (
    hotelGroup !== null &&
    getBankConcern(hotelGroup, getHotelContext(hotelGroup, market.priceLevel, data.hotels)) !== null
  );
}

/** Vrai si le mois qui vient de passer mérite que le joueur reprenne la main. */
function hasNews(before: GameState, after: GameState, data: GameData): boolean {
  const group = after.hotelGroup;
  return (
    after.pendingEventId !== null ||
    after.journal.length > before.journal.length ||
    after.cash < 0 ||
    isBankAlarmed(after, data) ||
    (group !== null &&
      ((group.cash < 0 && (before.hotelGroup?.cash ?? 0) >= 0) ||
        (group.lastReport?.finishedProjects.length ?? 0) > 0))
  );
}

/** Enchaîne les mois sans histoire et s'arrête à la première nouvelle, au plus tard après `maxMonths`. */
export function advanceToNextNews(
  state: GameState,
  maxMonths: number,
  data: GameData = GAME_DATA,
): ActionResult {
  let current = state;
  for (let count = 0; count < maxMonths; count++) {
    const result = advanceMonth(current, data);
    if (!result.ok) {
      return result;
    }
    const mustStop = hasNews(current, result.state, data);
    current = result.state;
    if (mustStop) {
      break;
    }
  }
  return succeed(current);
}

// ---------------------------------------------------------------------------
// Actions du joueur
// ---------------------------------------------------------------------------

export function depositToSavings(
  state: GameState,
  assetId: string,
  amount: number,
  data: GameData = GAME_DATA,
): ActionResult {
  const asset = findAsset(data, assetId, 'savings');
  const error = getPurchaseError(state, asset, amount);
  if (error || !asset) {
    return fail(error ?? 'unknown-asset');
  }
  const balance = (state.savings[assetId] ?? 0) + amount;
  if (balance > asset.depositCap) {
    return fail('deposit-cap-exceeded');
  }
  const next = {
    ...state,
    cash: state.cash - amount,
    savings: { ...state.savings, [assetId]: balance },
  };
  return succeed(recordFlow(next, assetId, -amount));
}

export function withdrawFromSavings(
  state: GameState,
  assetId: string,
  amount: number,
): ActionResult {
  if (state.status === 'bankrupt') {
    return fail('game-over');
  }
  if (!isPositiveAmount(amount)) {
    return fail('invalid-amount');
  }
  const balance = state.savings[assetId] ?? 0;
  if (amount > balance) {
    return fail('insufficient-holdings');
  }
  const next = {
    ...state,
    cash: state.cash + amount,
    savings: { ...state.savings, [assetId]: balance - amount },
  };
  return succeed(recordFlow(next, assetId, amount));
}

/**
 * Achète un bien locatif. L'apport et les frais de notaire sortent du compte courant,
 * le reste du prix est emprunté. Un apport égal au prix correspond à un achat comptant.
 */
export function buyProperty(
  state: GameState,
  assetId: string,
  { downPayment, durationMonths }: { downPayment: number; durationMonths: number },
  data: GameData = GAME_DATA,
): ActionResult {
  const asset = findAsset(data, assetId, 'realEstate');
  if (!asset) {
    return fail('unknown-asset');
  }
  const price = state.market.prices[assetId];
  if (!Number.isFinite(downPayment) || downPayment < 0 || downPayment > price) {
    return fail('invalid-amount');
  }
  const notaryFees = price * asset.notaryFeeRate;
  const error = getPurchaseError(state, asset, downPayment + notaryFees);
  if (error) {
    return fail(error);
  }

  const principal = price - downPayment;
  let loan: ActiveLoan | null = null;
  if (principal > 0) {
    const { annualRate, maxDurationMonths, minDownPaymentRate, maxDebtRatio } = asset.loan;
    if (downPayment < price * minDownPaymentRate) {
      return fail('down-payment-too-low');
    }
    if (
      !Number.isInteger(durationMonths) ||
      durationMonths < 1 ||
      durationMonths > maxDurationMonths
    ) {
      return fail('invalid-loan-duration');
    }

    loan = { terms: { principal, annualRate, durationMonths }, monthsPaid: 0 };
    const loans = [...state.properties.map((property) => property.loan), loan];
    const payments = sum(
      loans.map((current) => (current ? calculateMonthlyPayment(current.terms) : 0)),
    );
    const rents = sum(
      [assetId, ...state.properties.map((property) => property.assetId)].map(
        (id) => requireAsset(data, id, 'realEstate').monthlyRent * state.market.priceLevel,
      ),
    );
    const bankableIncome =
      getMonthlySalary(state, data) * WORK_RULES[state.workStatus].bankableShare +
      rents * RENT_SHARE_IN_DEBT_RATIO;
    if (payments > bankableIncome * maxDebtRatio) {
      return fail('debt-ratio-exceeded');
    }
  }

  const property: Property = {
    id: `property-${state.nextPropertyNumber}`,
    assetId,
    costBasis: price + notaryFees,
    loan,
  };
  const paid = downPayment + notaryFees;
  const next = recordFlow(
    {
      ...state,
      cash: state.cash - paid,
      properties: [...state.properties, property],
      nextPropertyNumber: state.nextPropertyNumber + 1,
    },
    assetId,
    -paid,
    { fees: notaryFees },
  );
  return succeed(
    remember(next, { kind: 'purchase', assetId, amount: price, borrowed: principal }),
  );
}

/** Vend un bien et rembourse son crédit. Refusé si le joueur ne peut pas combler la différence. */
export function sellProperty(
  state: GameState,
  propertyId: string,
  data: GameData = GAME_DATA,
): ActionResult {
  if (state.status === 'bankrupt') {
    return fail('game-over');
  }
  const property = state.properties.find(({ id }) => id === propertyId);
  if (!property) {
    return fail('insufficient-holdings');
  }
  const { net, fees, tax } = getPropertyProceeds(property, state, data);
  if (net < 0 && state.cash + net < 0) {
    return fail('insufficient-funds');
  }
  const next = recordFlow(
    {
      ...state,
      cash: state.cash + net,
      properties: state.properties.filter(({ id }) => id !== propertyId),
    },
    property.assetId,
    net,
    { fees, taxes: tax },
  );
  const gain = getSaleResult(state, next)?.gain ?? 0;
  return succeed(remember(next, { kind: 'sale', assetId: property.assetId, gain }));
}

/**
 * Argent à garder pour tenir pendant le lancement, en plus de la mise : le creux attendu du compte
 * courant, sans bonne ni mauvaise surprise. Vaut 0 si les revenus du joueur suffisent.
 */
export function getLaunchReserve(
  state: GameState,
  assetId: string,
  commitment: BusinessCommitment,
  data: GameData = GAME_DATA,
): number {
  const asset = requireAsset(data, assetId, 'business');
  const { priceLevel } = state.market;
  const { targetMonthlyProfit, rampUpMonths } = asset.commitments[commitment];
  const expenses = getMonthlyExpenses(state);
  let balance = 0;
  let lowest = 0;
  for (let monthsActive = 0; monthsActive < rampUpMonths; monthsActive++) {
    const business: Business = {
      id: 'project',
      assetId,
      costBasis: 0,
      monthsActive,
      normalMonthlyProfit: targetMonthlyProfit * priceLevel,
      commitment,
    };
    const salary = getMonthlySalary({ ...state, businesses: [business] }, data);
    const profit = getExpectedProfit(business, asset);
    balance +=
      salary -
      calculateMonthlyTax(salary, 0, priceLevel) +
      profit -
      calculateDividendTax(profit) -
      expenses;
    lowest = Math.min(lowest, balance);
  }
  return Math.max(0, -lowest);
}

/**
 * Crée une entreprise, à côté de son travail ou à plein temps. Le joueur n'en dirige qu'une à la
 * fois. À plein temps, il quitte son travail et n'a plus de salaire.
 */
export function startBusiness(
  state: GameState,
  assetId: string,
  commitment: BusinessCommitment,
  data: GameData = GAME_DATA,
): ActionResult {
  const asset = findAsset(data, assetId, 'business');
  if (!asset) {
    return fail('unknown-asset');
  }
  const cost = asset.startupCost * state.market.priceLevel;
  const error = getPurchaseError(state, asset, cost);
  if (error) {
    return fail(error);
  }
  if (state.businesses.length > 0) {
    return fail('business-limit-reached');
  }
  const isFullTime = commitment === 'full-time';
  const business: Business = {
    id: `business-${state.nextBusinessNumber}`,
    assetId,
    costBasis: cost,
    monthsActive: 0,
    normalMonthlyProfit: asset.commitments[commitment].targetMonthlyProfit * state.market.priceLevel,
    commitment,
    ...(isFullTime ? { formerWorkStatus: state.workStatus } : {}),
  };
  const next = recordFlow(
    {
      ...state,
      cash: state.cash - cost,
      workStatus: isFullTime ? 'founder' : state.workStatus,
      businesses: [...state.businesses, business],
      nextBusinessNumber: state.nextBusinessNumber + 1,
    },
    assetId,
    -cost,
  );
  const started = remember(next, { kind: 'purchase', assetId, amount: cost, borrowed: 0 });
  return succeed(isFullTime ? remember(started, { kind: 'job-quit', assetId }) : started);
}

/** Vend l'entreprise à sa valeur du moment ; l'impôt sur la plus-value est prélevé à la vente. */
export function sellBusiness(
  state: GameState,
  businessId: string,
  data: GameData = GAME_DATA,
): ActionResult {
  if (state.status === 'bankrupt') {
    return fail('game-over');
  }
  const business = state.businesses.find(({ id }) => id === businessId);
  if (!business) {
    return fail('insufficient-holdings');
  }
  const { net, fees, tax } = getBusinessProceeds(business, data);
  const next = recordFlow(
    {
      ...state,
      cash: state.cash + net,
      businesses: state.businesses.filter(({ id }) => id !== businessId),
    },
    business.assetId,
    net,
    { fees, taxes: tax },
  );
  const gain = getSaleResult(state, next)?.gain ?? 0;
  return succeed(
    remember(returnToWork(next, business, data), {
      kind: 'sale',
      assetId: business.assetId,
      gain,
    }),
  );
}

/** Une fois son objectif de vie atteint, le joueur peut s'en fixer un autre. */
export function chooseLifeGoal(
  state: GameState,
  goalId: string,
  data: GameData = GAME_DATA,
): ActionResult {
  if (state.status === 'bankrupt') {
    return fail('game-over');
  }
  const { player } = state;
  if (!player || !hasReachedGoal(state, player.goalId)) {
    return fail('goal-not-reached');
  }
  if (!data.goals.some(({ id }) => id === goalId) || hasReachedGoal(state, goalId)) {
    return fail('unknown-option');
  }
  return succeed({ ...state, player: { ...player, goalId } });
}
