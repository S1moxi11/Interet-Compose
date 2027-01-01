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
  NewPlayer,
  Player,
  Property,
} from '../types';
import { advanceBusiness, getExpectedProfit } from './business';
import { gainExperience, getComebackSalary, returnToWork } from './career';
import { createCharacter, isValidAppearance } from './character';
import { clampMorale, fail, isPositiveAmount, normalizeName, remember, succeed, sum } from './common';
import { applyEffect, openMonthlyEvent, triggerEffects } from './events';
import {
  buildAmortizationSchedule,
  calculateDividendTax,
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
import { welcomeChild } from './lifeEffects';
import {
  advanceMarket,
  createMarket,
  createRandom,
  nextGaussian,
  type RandomGenerator,
} from './market';
import { getLoanPayments, requestMortgage } from './mortgage';
import {
  createPrivateLife,
  getExpenseBreakdown,
  getHomeLoanPayment,
  getHousingCost,
} from './privateLife';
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
import {
  getBankableIncome,
  getMonthlySalary,
  getMoraleBaseline,
  getSalaryShare,
  getWorkCapacity,
  WORK_RULES,
} from './work';

export const MAX_FIRST_NAME_LENGTH = 20;

/** Sans événement, le moral revient de ce nombre de points par mois vers son niveau habituel. */
const MORALE_DRIFT = 0.5;
const OVERDRAFT_MORALE_PENALTY = 4;
/** Voir la banque liquider son groupe hôtelier laisse des traces. */
const GROUP_FAILURE_MORALE = -20;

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
  { appearance, ...player }: NewPlayer,
  data: GameData = GAME_DATA,
): GameState {
  const firstName = normalizeFirstName(player.firstName);
  const profile = findProfile(data, player);
  if (
    !firstName ||
    !profile ||
    !getLifeGoal(player, data) ||
    !isValidAppearance(appearance, data)
  ) {
    throw new RangeError(`Invalid player: ${JSON.stringify({ ...player, appearance })}`);
  }
  // Les premiers tirages de la graine initialisent les autres suites de hasard.
  const seeds = createRandom(seed);
  const lifeSeed = Math.floor(seeds.next() * 2 ** 32);
  const hotelSeed = Math.floor(seeds.next() * 2 ** 32);
  const state: GameState = {
    player: { ...player, firstName },
    privateLife: createPrivateLife(profile, data),
    character: createCharacter(appearance, profile.outfitId),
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
    baseExpenses: 0,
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
    pendingEventChild: null,
    eventHistory: {},
    lastReport: null,
    history: [],
    journal: [{ month: 0, kind: 'start', cash: profile.cash }],
    ledger: createLedger({ month: 0, priceLevel: 1 }, profile.cash),
    retirementReport: null,
  };
  // Le profil annonce toutes ses dépenses : le quotidien est ce qui reste après le logement et la voiture.
  state.baseExpenses =
    profile.monthlyExpenses - sum(Object.values(getExpenseBreakdown(state, data)));
  return triggerEffects(state, profile.effects, [], data);
}

// ---------------------------------------------------------------------------
// Tour de jeu
// ---------------------------------------------------------------------------

/** Paie la mensualité d'un crédit ; il devient null quand il est remboursé. */
function payInstallment(loan: ActiveLoan | null) {
  if (!loan) {
    return { loan, payment: 0, interestPart: 0 };
  }
  const { terms, monthsPaid } = loan;
  const { payment, interestPart } = buildAmortizationSchedule(terms)[monthsPaid];
  const isPaidOff = monthsPaid + 1 === terms.durationMonths;
  return { loan: isPaidOff ? null : { terms, monthsPaid: monthsPaid + 1 }, payment, interestPart };
}

/** Un mois dans la résidence principale : ce que l'achat coûte, moins le loyer qu'il épargne. */
function settleHome(state: GameState, data: GameData) {
  const { home } = state.privateLife;
  if (!home.purchase) {
    return { home, payment: 0, interestPart: 0, flows: {} };
  }
  const { loan, payment, interestPart } = payInstallment(home.purchase.loan);
  const savedRent = getHousingCost(state, data, true) - getHousingCost(state, data);
  return {
    home: { ...home, purchase: { ...home.purchase, loan } },
    payment,
    interestPart,
    flows: { [requireOnlyAsset(data, 'home').id]: savedRent - payment },
  };
}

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
    const { loan, payment, interestPart } = payInstallment(property.loan);
    loanPayments += payment;
    loanInterest += interestPart;
    flows[asset.id] = (flows[asset.id] ?? 0) + received - charges - payment;
    return { ...property, loan };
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

/** Fin d'un séjour à l'étranger sans cérémonie, si plus aucune carte ne peut raconter le retour. */
const comeHome = (state: GameState): GameState => {
  const { privateLife, month, pendingEventId } = state;
  const { abroadUntil } = privateLife;
  return abroadUntil !== null && abroadUntil < month && pendingEventId === null
    ? { ...state, privateLife: { ...privateLife, abroadUntil: null } }
    : state;
};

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
  const { properties, rent, propertyCharges, ...estate } = settleProperties(
    state,
    data,
    lifeRandom,
  );
  const { home, ...residence } = settleHome(state, data);
  const loanPayments = estate.loanPayments + residence.payment;
  const { businesses, failedBusinesses, businessProfit, failureMorale, ...company } =
    settleBusinesses(state, data, lifeRandom);
  const salary = drawSalary(state, data, lifeRandom);
  const livingExpenses = getMonthlyExpenses(state, data);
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
    privateLife: { ...state.privateLife, home },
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
      assetFlows: { ...company.flows, ...Object.fromEntries(estateFlows), ...residence.flows },
      taxes: tax,
      overdraftFees,
      loanInterest: estate.loanInterest + residence.interestPart,
    },
    data,
  );
  next = failedBusinesses.reduce(
    (current, business) => returnToWork(current, business, data),
    next,
  );

  // 5. Naissances, conséquences différées des anciens choix, puis moral.
  next = dueEffects.reduce(
    (current, { effect, hotelIds = [] }) =>
      applyEffect(current, effect, 'consequence', hotelIds, data),
    welcomeChild(next, data),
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
    next = comeHome(openMonthlyEvent(next, data, lifeRandom));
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

  // La banque compte aussi les loyers à venir du bien acheté.
  const rentedAssetIds = [assetId, ...state.properties.map((property) => property.assetId)];
  const mortgage = requestMortgage(asset.loan, {
    price,
    downPayment,
    durationMonths,
    otherPayments: getLoanPayments(state),
    income: getBankableIncome(state, data, rentedAssetIds),
  });
  if (mortgage.error) {
    return fail(mortgage.error);
  }

  const property: Property = {
    id: `property-${state.nextPropertyNumber}`,
    assetId,
    costBasis: price + notaryFees,
    loan: mortgage.loan,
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
    remember(next, { kind: 'purchase', assetId, amount: price, borrowed: price - downPayment }),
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
  const expenses = getMonthlyExpenses(state, data) + getHomeLoanPayment(state);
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
      // Quitter son emploi met fin à la mission à l'étranger qu'il avait donnée.
      privateLife: isFullTime ? { ...state.privateLife, abroadUntil: null } : state.privateLife,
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
