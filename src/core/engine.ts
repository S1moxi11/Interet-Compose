import assetsJson from '../data/assets.json';
import eventsJson from '../data/events.json';
import goalsJson from '../data/goals.json';
import profilesJson from '../data/profiles.json';
import type {
  ActionError,
  ActionFailure,
  ActionResult,
  ActiveLoan,
  AssetDefinition,
  Business,
  EventChoice,
  EventChoiceResult,
  EventEffect,
  GameData,
  GameState,
  Holding,
  JournalEvent,
  LifeEvent,
  LifeGoal,
  MarketAsset,
  MonthlyReport,
  MonthlySnapshot,
  Player,
  PlayerMetrics,
  Property,
  SecurityAsset,
  StartingProfile,
  WorkStatus,
} from '../types';
import { advanceBusiness, getBusinessValue } from './business';
import {
  buildAmortizationSchedule,
  calculateCapitalGainsTax,
  calculateDividendTax,
  calculateMonthlyPayment,
  calculateMonthlyTax,
  compoundFutureValue,
  inflateCost,
} from './finance';
import {
  advanceMarket,
  createMarket,
  createRandom,
  nextGaussian,
  type RandomGenerator,
} from './market';
import { getProgress, isAssetUnlocked, updateUnlockedLevel } from './unlocks';

/** Contenu officiel du jeu. Les tests peuvent passer leurs propres données aux fonctions. */
export const GAME_DATA: GameData = {
  assets: assetsJson as AssetDefinition[],
  events: eventsJson as LifeEvent[],
  profiles: profilesJson as StartingProfile[],
  goals: goalsJson as LifeGoal[],
};

/**
 * Régularité des revenus du travail et part que la banque accepte de compter pour un crédit.
 * Avec une volatilité de 0,35, huit mois sur dix se situent entre 60 % et 147 % de la moyenne.
 */
const WORK_RULES: Record<WorkStatus, { incomeVolatility: number; bankableShare: number }> = {
  student: { incomeVolatility: 0, bankableShare: 0 },
  employee: { incomeVolatility: 0, bankableShare: 1 },
  freelance: { incomeVolatility: 0.35, bankableShare: 0.7 },
};

export const MAX_FIRST_NAME_LENGTH = 20;

const MONTHLY_EVENT_PROBABILITY = 0.2;

/** Sans événement, le moral revient lentement vers son niveau habituel. */
const MORALE_BASELINE = 60;
const MORALE_DRIFT = 0.5;
const OVERDRAFT_MORALE_PENALTY = 4;

/** Les banques ne comptent que 70 % des loyers dans les revenus d'un emprunteur. */
const RENT_SHARE_IN_DEBT_RATIO = 0.7;

/** Un achat de titres entre au journal s'il pèse lourd dans le patrimoine (ou si c'est le premier). */
const MAJOR_PURCHASE = { shareOfNetWorth: 0.25, minAmount: 5_000 };
/** Une vente de titres, si elle fait gagner ou perdre beaucoup. */
const MAJOR_SALE = { shareOfNetWorth: 0.1, minAmount: 1_000 };

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------

type AssetOfKind<K extends AssetDefinition['kind']> = Extract<AssetDefinition, { kind: K }>;

const fail = (error: ActionError): ActionFailure => ({ ok: false, error });
const succeed = (state: GameState): ActionResult => ({ ok: true, state });

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);
const clampMorale = (morale: number): number => Math.min(100, Math.max(0, morale));
const isPositiveAmount = (amount: number): boolean => Number.isFinite(amount) && amount > 0;

function findAsset<K extends AssetDefinition['kind']>(
  data: GameData,
  assetId: string,
  kind: K,
): AssetOfKind<K> | undefined {
  return data.assets.find(
    (asset): asset is AssetOfKind<K> => asset.id === assetId && asset.kind === kind,
  );
}

/** Comme findAsset, pour un actif déjà détenu : son absence serait une erreur de données. */
function requireAsset<K extends AssetDefinition['kind']>(
  data: GameData,
  assetId: string,
  kind: K,
): AssetOfKind<K> {
  const asset = findAsset(data, assetId, kind);
  if (!asset) {
    throw new Error(`Unknown ${kind} asset: ${assetId}`);
  }
  return asset;
}

function requireCheckingAccount(data: GameData): AssetOfKind<'checking'> {
  const account = data.assets.find((asset) => asset.kind === 'checking');
  if (!account) {
    throw new Error('Game data must define a checking account');
  }
  return account;
}

const findProfile = (data: GameData, player: Player | null) =>
  data.profiles.find(({ id }) => id === player?.profileId);

/** Objectif de vie du joueur ; undefined pour une partie sans personnage. */
export const getLifeGoal = (
  player: Player | null,
  data: GameData = GAME_DATA,
): LifeGoal | undefined => data.goals.find(({ id }) => id === player?.goalId);

/** Ajoute un moment marquant au journal, daté du mois en cours. */
const remember = (state: GameState, event: JournalEvent): GameState => ({
  ...state,
  journal: [...state.journal, { month: state.month, ...event }],
});

const getMarketAssets = (data: GameData): MarketAsset[] =>
  data.assets.filter((asset) => asset.kind === 'security' || asset.kind === 'realEstate');

// ---------------------------------------------------------------------------
// Lecture de l'état
// ---------------------------------------------------------------------------

/**
 * Revenus du travail attendus le mois prochain, avant impôt et variations temporaires comprises.
 * Pour un indépendant, c'est une moyenne : le montant réel est tiré au sort chaque mois.
 */
export function getMonthlySalary(state: GameState): number {
  return state.modifiers.reduce(
    (salary, modifier) => salary * (1 + modifier.salaryRate),
    state.baseSalary,
  );
}

/** Dépenses de vie du mois à venir, variations temporaires comprises. */
export function getMonthlyExpenses(state: GameState): number {
  return Math.max(
    0,
    state.baseExpenses + sum(state.modifiers.map((modifier) => modifier.monthlyExpenses)),
  );
}

export function getRemainingDebt(loan: ActiveLoan | null): number {
  if (!loan) {
    return 0;
  }
  return loan.monthsPaid === 0
    ? loan.terms.principal
    : buildAmortizationSchedule(loan.terms)[loan.monthsPaid - 1].remainingBalance;
}

/** Patrimoine net : tout ce que le joueur possède moins ce qu'il doit, avant impôt de vente. */
export function getNetWorth(state: GameState, data: GameData = GAME_DATA): number {
  const { prices } = state.market;
  return (
    state.cash +
    sum(Object.values(state.savings)) +
    sum(Object.entries(state.holdings).map(([assetId, { units }]) => units * prices[assetId])) +
    sum(state.properties.map(({ assetId, loan }) => prices[assetId] - getRemainingDebt(loan))) +
    sum(
      state.businesses.map((business) =>
        getBusinessValue(business, requireAsset(data, business.assetId, 'business')),
      ),
    )
  );
}

const takeSnapshot = (state: GameState, data: GameData): MonthlySnapshot => ({
  month: state.month,
  netWorth: getNetWorth(state, data),
  prices: state.market.prices,
});

/** Tous les mois connus, suivis de la situation actuelle : le dernier point est toujours à jour. */
export function getHistory(state: GameState, data: GameData = GAME_DATA): MonthlySnapshot[] {
  return [...state.history, takeSnapshot(state, data)];
}

/** Total payé pour tout ce que le joueur possède, et dettes restantes. */
function getCostAndDebt(state: GameState): { cost: number; debt: number } {
  const owned = [...Object.values(state.holdings), ...state.properties, ...state.businesses];
  return {
    cost: sum(owned.map(({ costBasis }) => costBasis)),
    debt: sum(state.properties.map(({ loan }) => getRemainingDebt(loan))),
  };
}

/**
 * Ce qu'a donné une vente : prix payé à l'époque pour ce qui est vendu, et plus-value
 * (ou perte) après frais et impôt. Renvoie null si rien n'a été vendu entre les deux états.
 */
export function getSaleResult(
  beforeSale: GameState,
  afterSale: GameState,
): { cost: number; gain: number } | null {
  const before = getCostAndDebt(beforeSale);
  const after = getCostAndDebt(afterSale);
  const cost = before.cost - after.cost;
  if (cost <= 0) {
    return null;
  }
  const received = afterSale.cash - beforeSale.cash + (before.debt - after.debt);
  return { cost, gain: received - cost };
}

export function getPlayerMetrics(state: GameState, data: GameData = GAME_DATA): PlayerMetrics {
  const netWorth = getNetWorth(state, data);
  // Au moins 1 € de dépenses, pour ne jamais diviser par zéro.
  const expenses = Math.max(1, getMonthlyExpenses(state));
  return {
    month: state.month,
    netWorth,
    emergencyFundMonths: sum(Object.values(state.savings)) / expenses,
    yearsOfExpenses: netWorth / (12 * expenses),
    propertyCount: state.properties.length,
  };
}

/** Somme reçue pour la vente de `units` parts, après courtage et impôt sur la plus-value. */
function getSecurityProceeds(
  asset: SecurityAsset,
  holding: Holding,
  units: number,
  price: number,
): { net: number; soldCostBasis: number } {
  const received = units * price * (1 - asset.transactionFeeRate);
  const soldCostBasis = holding.costBasis * (units / holding.units);
  const tax = calculateCapitalGainsTax(received - soldCostBasis, 'security');
  return { net: received - tax, soldCostBasis };
}

/** Somme reçue pour la vente d'un bien, après agence, impôt et remboursement du crédit. */
function getPropertyProceeds(property: Property, state: GameState, data: GameData): number {
  const asset = requireAsset(data, property.assetId, 'realEstate');
  const received = state.market.prices[property.assetId] * (1 - asset.resaleFeeRate);
  const tax = calculateCapitalGainsTax(received - property.costBasis, 'realEstate');
  return received - tax - getRemainingDebt(property.loan);
}

/** Somme reçue pour la vente d'une entreprise, après frais et impôt sur la plus-value. */
function getBusinessProceeds(business: Business, data: GameData): number {
  const asset = requireAsset(data, business.assetId, 'business');
  const received = getBusinessValue(business, asset) * (1 - asset.saleFeeRate);
  return received - calculateCapitalGainsTax(received - business.costBasis, 'business');
}

/** Ce que le joueur pourrait récupérer sur son compte courant en vendant tout. */
function getLiquidationValue(state: GameState, data: GameData): number {
  const securities = Object.entries(state.holdings).map(([assetId, holding]) => {
    const asset = requireAsset(data, assetId, 'security');
    return getSecurityProceeds(asset, holding, holding.units, state.market.prices[assetId]).net;
  });
  const properties = state.properties.map((property) =>
    Math.max(0, getPropertyProceeds(property, state, data)),
  );
  const businesses = state.businesses.map((business) => getBusinessProceeds(business, data));
  return (
    sum(Object.values(state.savings)) + sum(securities) + sum(properties) + sum(businesses)
  );
}

// ---------------------------------------------------------------------------
// Début de partie
// ---------------------------------------------------------------------------

/** Prénom propre : une majuscule, sans espaces superflus ni excès de longueur ; vide si inutilisable. */
export function normalizeFirstName(input: string): string {
  const name = input.replace(/\s+/g, ' ').trim().slice(0, MAX_FIRST_NAME_LENGTH).trim();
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
  // Le premier tirage de la graine sert à initialiser la suite des événements de vie.
  const lifeSeed = Math.floor(createRandom(seed).next() * 2 ** 32);
  const state: GameState = {
    player: { ...player, firstName },
    startAge: profile.age,
    workStatus: profile.workStatus,
    month: 0,
    status: 'playing',
    randomStates: { market: seed >>> 0, life: lifeSeed },
    market: createMarket(getMarketAssets(data)),
    cash: profile.cash,
    baseSalary: profile.monthlyIncome,
    baseExpenses: profile.monthlyExpenses,
    morale: profile.morale,
    savings: {},
    holdings: {},
    properties: [],
    nextPropertyNumber: 1,
    businesses: [],
    nextBusinessNumber: 1,
    unlockedLevel: 1,
    scheduledEffects: [],
    modifiers: [],
    pendingEventId: null,
    eventHistory: {},
    lastReport: null,
    history: [],
    journal: [{ month: 0, kind: 'start', cash: profile.cash }],
  };
  return triggerEffects(state, profile.effects);
}

// ---------------------------------------------------------------------------
// Événements de vie
// ---------------------------------------------------------------------------

/** Applique un effet dont les montants sont déjà ajustés à l'inflation. */
function applyEffect(
  state: GameState,
  effect: EventEffect,
  memoryKind: 'choice' | 'consequence',
): GameState {
  const { cash = 0, morale = 0, salaryRate = 0, monthlyExpenses = 0, durationMonths } = effect;
  const next = {
    ...(effect.memory ? remember(state, { kind: memoryKind, text: effect.memory }) : state),
    workStatus: effect.workStatus ?? state.workStatus,
    cash: state.cash + cash,
    morale: clampMorale(state.morale + morale),
  };

  if (durationMonths !== undefined) {
    const lastMonth = state.month + durationMonths;
    next.modifiers = [...state.modifiers, { lastMonth, salaryRate, monthlyExpenses }];
  } else {
    next.baseSalary = state.baseSalary * (1 + salaryRate);
    next.baseExpenses = Math.max(0, state.baseExpenses + monthlyExpenses);
  }
  return next;
}

/** Applique les effets immédiats et programme les autres, aux prix du jour. */
function triggerEffects(state: GameState, effects: EventEffect[]): GameState {
  const { priceLevel } = state.market;
  return effects.reduce((current, { delayMonths = 0, ...rawEffect }) => {
    // Montants figés aux prix du jour : un prêt rendu dans un an l'est au même montant.
    const effect: EventEffect = {
      ...rawEffect,
      cash: (rawEffect.cash ?? 0) * priceLevel,
      monthlyExpenses: (rawEffect.monthlyExpenses ?? 0) * priceLevel,
    };
    if (delayMonths === 0) {
      return applyEffect(current, effect, 'choice');
    }
    const scheduled = { dueMonth: state.month + delayMonths, effect };
    return { ...current, scheduledEffects: [...current.scheduledEffects, scheduled] };
  }, state);
}

function isEventEligible(event: LifeEvent, state: GameState): boolean {
  const {
    workStatus = state.workStatus,
    minMonth = 0,
    minLevel = 1,
    minMorale = 0,
    maxMorale = 100,
  } = event.conditions ?? {};
  const lastSeen = state.eventHistory[event.id];
  const isCoolingDown =
    lastSeen !== undefined &&
    (event.cooldownMonths === null || state.month - lastSeen < event.cooldownMonths);

  return (
    !isCoolingDown &&
    state.workStatus === workStatus &&
    state.month >= minMonth &&
    state.unlockedLevel >= minLevel &&
    state.morale >= minMorale &&
    state.morale <= maxMorale
  );
}

function pickWeighted<T>(items: T[], getWeight: (item: T) => number, random: RandomGenerator): T {
  let draw = random.next() * sum(items.map(getWeight));
  for (const item of items) {
    draw -= getWeight(item);
    if (draw < 0) {
      return item;
    }
  }
  return items[items.length - 1];
}

function drawEvent(state: GameState, data: GameData, random: RandomGenerator): LifeEvent | null {
  if (random.next() >= MONTHLY_EVENT_PROBABILITY) {
    return null;
  }
  const eligible = data.events.filter((event) => isEventEligible(event, state));
  return eligible.length > 0 ? pickWeighted(eligible, (event) => event.weight, random) : null;
}

/** Dépense immédiate la plus lourde qu'un choix peut entraîner, aux prix du jour. */
function getWorstImmediateCost(choice: EventChoice, priceLevel: number): number {
  const costs = choice.outcomes.map(({ effects }) =>
    sum(effects.filter(({ delayMonths }) => !delayMonths).map(({ cash = 0 }) => -cash)),
  );
  return Math.max(0, ...costs) * priceLevel;
}

/**
 * Choix que le joueur peut payer sans dépasser son découvert autorisé.
 * Si aucun n'est abordable, la dépense est subie : tous restent possibles.
 */
export function getAvailableChoices(
  state: GameState,
  data: GameData = GAME_DATA,
): EventChoice[] {
  const event = data.events.find(({ id }) => id === state.pendingEventId);
  if (!event) {
    return [];
  }
  const { overdraftLimit } = requireCheckingAccount(data);
  const affordable = event.choices.filter((choice) => {
    const cost = getWorstImmediateCost(choice, state.market.priceLevel);
    return cost === 0 || state.cash - cost >= -overdraftLimit;
  });
  return affordable.length > 0 ? affordable : event.choices;
}

/** Répond à l'événement en attente. Une dépense peut mettre le compte à découvert. */
export function chooseEventOption(
  state: GameState,
  choiceId: string,
  data: GameData = GAME_DATA,
): EventChoiceResult {
  if (state.status === 'bankrupt') {
    return fail('game-over');
  }
  const event = data.events.find(({ id }) => id === state.pendingEventId);
  if (!event) {
    return fail('no-event-pending');
  }
  const choice = event.choices.find(({ id }) => id === choiceId);
  if (!choice) {
    return fail('unknown-choice');
  }
  if (!getAvailableChoices(state, data).includes(choice)) {
    return fail('insufficient-funds');
  }

  const random = createRandom(state.randomStates.life);
  const outcome = pickWeighted(choice.outcomes, ({ probability }) => probability, random);

  let next = triggerEffects(
    {
      ...state,
      pendingEventId: null,
      randomStates: { ...state.randomStates, life: random.getState() },
    },
    outcome.effects,
  );

  // Le choix a lieu à la fin du mois : son coût immédiat s'ajoute au bilan de ce mois.
  const immediateCash = next.cash - state.cash;
  if (next.lastReport) {
    next = {
      ...next,
      lastReport: {
        ...next.lastReport,
        eventCash: next.lastReport.eventCash + immediateCash,
        netCashFlow: next.lastReport.netCashFlow + immediateCash,
      },
    };
  }
  return { ok: true, state: next, outcome };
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

  const properties = state.properties.map((property): Property => {
    const asset = requireAsset(data, property.assetId, 'realEstate');
    const isOccupied = random.next() >= asset.vacancyRate;
    rent += isOccupied ? asset.monthlyRent * priceLevel : 0;
    propertyCharges += asset.monthlyCharges * priceLevel;

    if (!property.loan) {
      return property;
    }
    const { terms, monthsPaid } = property.loan;
    loanPayments += buildAmortizationSchedule(terms)[monthsPaid].payment;
    const isPaidOff = monthsPaid + 1 === terms.durationMonths;
    return { ...property, loan: isPaidOff ? null : { terms, monthsPaid: monthsPaid + 1 } };
  });

  return { properties, rent, propertyCharges, loanPayments };
}

/** Résultat du mois et sort de chaque entreprise du joueur. */
function settleBusinesses(state: GameState, data: GameData, random: RandomGenerator) {
  const businesses: Business[] = [];
  const failedBusinesses: Business[] = [];
  let businessProfit = 0;
  let failureMorale = 0;

  for (const current of state.businesses) {
    const asset = requireAsset(data, current.assetId, 'business');
    const { business, profit } = advanceBusiness(current, asset, state.market.phase, random);
    businessProfit += profit;
    if (business) {
      businesses.push(business);
    } else {
      failedBusinesses.push(current);
      failureMorale += asset.failureMorale;
    }
  }

  return { businesses, failedBusinesses, businessProfit, failureMorale };
}

/** Revenus du travail du mois. Seuls les revenus variables consomment du hasard. */
function drawSalary(state: GameState, random: RandomGenerator): number {
  const { incomeVolatility } = WORK_RULES[state.workStatus];
  const expected = getMonthlySalary(state);
  if (incomeVolatility === 0) {
    return expected;
  }
  // Tirage log-normal, recentré pour que la moyenne reste le revenu attendu.
  const luck = incomeVolatility * nextGaussian(random) - incomeVolatility ** 2 / 2;
  return expected * Math.exp(luck);
}

/** Écrit au journal ce que la fin du mois a changé pour le joueur. */
function rememberMonth(before: GameState, after: GameState, data: GameData): GameState {
  let next = after;
  if (after.market.phase === 'crash' && before.market.phase !== 'crash') {
    next = remember(next, { kind: 'crash' });
  }
  for (const { assetId, costBasis } of after.lastReport?.failedBusinesses ?? []) {
    next = remember(next, { kind: 'business-failed', assetId, loss: costBasis });
  }
  if (after.status === 'bankrupt') {
    return remember(next, { kind: 'bankruptcy' });
  }
  if (after.unlockedLevel > before.unlockedLevel) {
    next = remember(next, { kind: 'level-up', level: after.unlockedLevel });
  }
  const goal = getLifeGoal(after.player, data);
  const isAlreadyReached = after.journal.some(({ kind }) => kind === 'goal-reached');
  if (
    goal &&
    !isAlreadyReached &&
    getProgress(goal.requirements, getPlayerMetrics(after, data)).every(({ met }) => met)
  ) {
    next = remember(next, { kind: 'goal-reached', goalId: goal.id });
  }
  return next;
}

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
  const checkingAccount = requireCheckingAccount(data);
  const month = state.month + 1;

  // 1. Mouvements du compte courant, aux prix du début du mois.
  const { properties, rent, propertyCharges, loanPayments } = settleProperties(
    state,
    data,
    lifeRandom,
  );
  const { businesses, failedBusinesses, businessProfit, failureMorale } = settleBusinesses(
    state,
    data,
    lifeRandom,
  );
  const salary = drawSalary(state, lifeRandom);
  const livingExpenses = getMonthlyExpenses(state);
  const tax =
    calculateMonthlyTax(salary, rent, state.market.priceLevel) +
    calculateDividendTax(businessProfit);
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

  // 3. Marché, inflation et fin des variations temporaires.
  const market = advanceMarket(state.market, getMarketAssets(data), marketRandom);
  let next: GameState = {
    ...state,
    month,
    market,
    cash: state.cash + regularCashFlow,
    savings,
    properties,
    businesses,
    morale: clampMorale(state.morale + failureMorale),
    baseExpenses: inflateCost(state.baseExpenses, market.annualInflation, 1),
    modifiers: state.modifiers.filter(({ lastMonth }) => lastMonth > month),
    scheduledEffects: state.scheduledEffects.filter(({ dueMonth }) => dueMonth > month),
    lastReport: report,
    // Le mois se termine : ses derniers achats, ventes et choix y sont compris.
    history: getHistory(state, data),
  };

  // 4. Conséquences différées des anciens choix, puis moral.
  next = dueEffects.reduce(
    (current, { effect }) => applyEffect(current, effect, 'consequence'),
    next,
  );
  const moraleGap = MORALE_BASELINE - next.morale;
  const moraleDrift = Math.sign(moraleGap) * Math.min(Math.abs(moraleGap), MORALE_DRIFT);
  const overdraftPenalty = next.cash < 0 ? OVERDRAFT_MORALE_PENALTY : 0;
  next.morale = clampMorale(next.morale + moraleDrift - overdraftPenalty);

  // 5. Faillite : découvert dépassé, même en vendant tout.
  const isBankrupt =
    next.cash < -checkingAccount.overdraftLimit &&
    next.cash + getLiquidationValue(next, data) < -checkingAccount.overdraftLimit;
  next.status = isBankrupt ? 'bankrupt' : 'playing';

  // 6. Déblocages et événement du mois.
  if (!isBankrupt) {
    next.unlockedLevel = updateUnlockedLevel(next.unlockedLevel, getPlayerMetrics(next, data));
    const event = drawEvent(next, data, lifeRandom);
    if (event) {
      next.pendingEventId = event.id;
      next.eventHistory = { ...next.eventHistory, [event.id]: month };
    }
  }

  next.randomStates = { market: marketRandom.getState(), life: lifeRandom.getState() };
  return succeed(rememberMonth(state, next, data));
}

// ---------------------------------------------------------------------------
// Actions du joueur
// ---------------------------------------------------------------------------

/** Vérifications communes à tout achat ou versement ; renvoie null si tout va bien. */
function getPurchaseError(
  state: GameState,
  asset: AssetDefinition | undefined,
  amount: number,
): ActionError | null {
  if (state.status === 'bankrupt') return 'game-over';
  if (!asset) return 'unknown-asset';
  if (!isAssetUnlocked(asset, state.unlockedLevel)) return 'locked-asset';
  if (!isPositiveAmount(amount)) return 'invalid-amount';
  if (amount > state.cash) return 'insufficient-funds';
  return null;
}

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
  return succeed({
    ...state,
    cash: state.cash - amount,
    savings: { ...state.savings, [assetId]: balance },
  });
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
  return succeed({
    ...state,
    cash: state.cash + amount,
    savings: { ...state.savings, [assetId]: balance - amount },
  });
}

/** Vrai si un montant compte vraiment pour le joueur. */
function isMajor(
  amount: number,
  state: GameState,
  data: GameData,
  { shareOfNetWorth, minAmount }: { shareOfNetWorth: number; minAmount: number },
): boolean {
  return Math.abs(amount) >= Math.max(minAmount, shareOfNetWorth * getNetWorth(state, data));
}

/** Achète pour `amount` euros de titres, frais de courtage compris. */
export function buySecurity(
  state: GameState,
  assetId: string,
  amount: number,
  data: GameData = GAME_DATA,
): ActionResult {
  const asset = findAsset(data, assetId, 'security');
  const error = getPurchaseError(state, asset, amount);
  if (error || !asset) {
    return fail(error ?? 'unknown-asset');
  }
  const { units, costBasis } = state.holdings[assetId] ?? { units: 0, costBasis: 0 };
  const boughtUnits = (amount * (1 - asset.transactionFeeRate)) / state.market.prices[assetId];
  const next: GameState = {
    ...state,
    cash: state.cash - amount,
    holdings: {
      ...state.holdings,
      [assetId]: { units: units + boughtUnits, costBasis: costBasis + amount },
    },
  };
  const isFirst =
    units === 0 &&
    !state.journal.some((entry) => entry.kind === 'purchase' && entry.assetId === assetId);
  return succeed(
    isFirst || isMajor(amount, state, data, MAJOR_PURCHASE)
      ? remember(next, { kind: 'purchase', assetId, amount, borrowed: 0 })
      : next,
  );
}

/** Vend `units` parts ; l'impôt sur la plus-value est prélevé à ce moment-là. */
export function sellSecurity(
  state: GameState,
  assetId: string,
  units: number,
  data: GameData = GAME_DATA,
): ActionResult {
  if (state.status === 'bankrupt') {
    return fail('game-over');
  }
  const asset = findAsset(data, assetId, 'security');
  if (!asset) {
    return fail('unknown-asset');
  }
  if (!isPositiveAmount(units)) {
    return fail('invalid-amount');
  }
  const { [assetId]: holding, ...otherHoldings } = state.holdings;
  if (!holding || units > holding.units) {
    return fail('insufficient-holdings');
  }

  const price = state.market.prices[assetId];
  const { net, soldCostBasis } = getSecurityProceeds(asset, holding, units, price);
  const remaining: Holding = {
    units: holding.units - units,
    costBasis: holding.costBasis - soldCostBasis,
  };
  const next: GameState = {
    ...state,
    cash: state.cash + net,
    holdings:
      remaining.units > 0 ? { ...otherHoldings, [assetId]: remaining } : otherHoldings,
  };
  const gain = net - soldCostBasis;
  return succeed(
    isMajor(gain, state, data, MAJOR_SALE) ? remember(next, { kind: 'sale', assetId, gain }) : next,
  );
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
      getMonthlySalary(state) * WORK_RULES[state.workStatus].bankableShare +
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
  const next: GameState = {
    ...state,
    cash: state.cash - downPayment - notaryFees,
    properties: [...state.properties, property],
    nextPropertyNumber: state.nextPropertyNumber + 1,
  };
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
  const proceeds = getPropertyProceeds(property, state, data);
  if (proceeds < 0 && state.cash + proceeds < 0) {
    return fail('insufficient-funds');
  }
  const next: GameState = {
    ...state,
    cash: state.cash + proceeds,
    properties: state.properties.filter(({ id }) => id !== propertyId),
  };
  const gain = getSaleResult(state, next)?.gain ?? 0;
  return succeed(remember(next, { kind: 'sale', assetId: property.assetId, gain }));
}

/** Crée une entreprise. Le joueur n'en dirige qu'une à la fois. */
export function startBusiness(
  state: GameState,
  assetId: string,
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
  const business: Business = {
    id: `business-${state.nextBusinessNumber}`,
    assetId,
    costBasis: cost,
    monthsActive: 0,
    normalMonthlyProfit: asset.targetMonthlyProfit * state.market.priceLevel,
  };
  const next: GameState = {
    ...state,
    cash: state.cash - cost,
    businesses: [...state.businesses, business],
    nextBusinessNumber: state.nextBusinessNumber + 1,
  };
  return succeed(remember(next, { kind: 'purchase', assetId, amount: cost, borrowed: 0 }));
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
  const next: GameState = {
    ...state,
    cash: state.cash + getBusinessProceeds(business, data),
    businesses: state.businesses.filter(({ id }) => id !== businessId),
  };
  const gain = getSaleResult(state, next)?.gain ?? 0;
  return succeed(remember(next, { kind: 'sale', assetId: business.assetId, gain }));
}
