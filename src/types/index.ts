/** Taux annuel en décimal : 0.03 = 3 %. */
export type AnnualRate = number;

/** Taux mensuel en décimal, obtenu à partir d'un taux annuel. */
export type MonthlyRate = number;

// ---------------------------------------------------------------------------
// Crédit
// ---------------------------------------------------------------------------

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

/** Crédit en cours de remboursement. */
export interface ActiveLoan {
  terms: LoanTerms;
  monthsPaid: number;
}

// ---------------------------------------------------------------------------
// Actifs (src/data/assets.json)
// ---------------------------------------------------------------------------

export type UnlockLevel = 1 | 2 | 3 | 4;

interface BaseAsset {
  id: string;
  name: string;
  description: string;
  unlockLevel: UnlockLevel;
}

/** Compte courant : aucun rendement, découvert facturé. */
export interface CheckingAsset extends BaseAsset {
  kind: 'checking';
  /** Découvert autorisé, en euros (nombre positif). */
  overdraftLimit: number;
  overdraftAnnualRate: AnnualRate;
}

/** Livret réglementé : taux garanti, intérêts non imposés. */
export interface SavingsAsset extends BaseAsset {
  kind: 'savings';
  annualRate: AnnualRate;
  /** Plafond des versements. Les intérêts peuvent le faire dépasser, comme sur un vrai livret. */
  depositCap: number;
}

/** Champs communs aux actifs dont le prix évolue avec le marché. */
interface MarketPricedAsset extends BaseAsset {
  /** Prix d'une part (ou d'un bien) au début de la partie. */
  initialPrice: number;
  /** Rendement annualisé typique (médian) sur le long terme, hors loyers. */
  annualReturn: AnnualRate;
  annualVolatility: number;
  /** Réaction aux cycles : 1 = suit le marché, 0 = y est insensible. */
  marketSensitivity: number;
}

/** Titre ou cryptomonnaie : s'achète et se vend en parts, à tout moment. */
export interface SecurityAsset extends MarketPricedAsset {
  kind: 'security';
  /** Frais de courtage, en part du montant acheté ou vendu. */
  transactionFeeRate: number;
}

export interface RealEstateAsset extends MarketPricedAsset {
  kind: 'realEstate';
  /** Frais de notaire, en part du prix d'achat. */
  notaryFeeRate: number;
  /** Frais d'agence à la revente, en part du prix de vente. */
  resaleFeeRate: number;
  /** Loyer et charges mensuels en début de partie ; ils suivent ensuite l'inflation. */
  monthlyRent: number;
  monthlyCharges: number;
  /** Probabilité, chaque mois, que le logement soit vide. */
  vacancyRate: number;
  loan: {
    annualRate: AnnualRate;
    maxDurationMonths: number;
    /** Apport minimum, en part du prix (les frais de notaire se paient en plus). */
    minDownPaymentRate: number;
    /** Part maximale des revenus consacrée aux mensualités. */
    maxDebtRatio: number;
  };
}

/** Période de la vie d'une entreprise : croissance et risques changent après les débuts. */
export interface BusinessStage {
  annualGrowth: AnnualRate;
  annualVolatility: number;
  /** Probabilité, chaque mois, que l'entreprise ferme et que la mise soit perdue. */
  monthlyFailureRate: number;
}

export interface BusinessAsset extends BaseAsset {
  kind: 'business';
  /** Investissement initial, en euros du début de partie. */
  startupCost: number;
  /** Bénéfice mensuel visé une fois l'activité lancée, en euros du début de partie. */
  targetMonthlyProfit: number;
  /** Ampleur des bons et mauvais mois, en part du bénéfice normal. */
  profitVolatility: number;
  /** Réaction aux cycles : 1 = suit le marché, 0 = y est insensible. */
  marketSensitivity: number;
  /** Une entreprise se vend ce nombre d'années de bénéfices. */
  valuationMultiple: number;
  saleFeeRate: number;
  /** Variation du moral en cas d'échec. */
  failureMorale: number;
  /** Pendant le lancement, bénéfice et valeur montent peu à peu vers leur niveau normal. */
  rampUpMonths: number;
  /** Bénéfice du premier mois, en part du bénéfice normal ; négatif = pertes de démarrage. */
  launchProfitRatio: number;
  /** Valeur de revente au premier mois, en part de la valeur normale. */
  launchValueRatio: number;
  earlyStage: BusinessStage & { durationMonths: number };
  matureStage: BusinessStage;
}

export type MarketAsset = SecurityAsset | RealEstateAsset;
export type AssetDefinition = CheckingAsset | SavingsAsset | MarketAsset | BusinessAsset;

// ---------------------------------------------------------------------------
// Événements de vie (src/data/events.json)
// ---------------------------------------------------------------------------

/**
 * Conséquence d'un choix. Les montants sont en euros du début de partie :
 * le moteur les ajuste à l'inflation au moment du choix.
 */
export interface EventEffect {
  /** Délai avant que l'effet se produise. Absent = immédiat. */
  delayMonths?: number;
  /** Durée des variations de salaire et de dépenses. Absente = permanentes. */
  durationMonths?: number;
  /** Gain (+) ou coût (-) versé en une fois. */
  cash?: number;
  /** Variation relative du salaire : 0.05 = +5 %. */
  salaryRate?: number;
  /** Variation des dépenses mensuelles, en euros. */
  monthlyExpenses?: number;
  /** Variation du moral, en points (moral de 0 à 100). */
  morale?: number;
}

/** Issue possible d'un choix. Les probabilités d'un même choix totalisent 1. */
export interface EventOutcome {
  probability: number;
  text: string;
  effects: EventEffect[];
}

export interface EventChoice {
  id: string;
  label: string;
  outcomes: EventOutcome[];
}

export interface EventConditions {
  minMonth?: number;
  minLevel?: UnlockLevel;
  minMorale?: number;
  maxMorale?: number;
}

export interface LifeEvent {
  id: string;
  title: string;
  description: string;
  /** Fréquence relative par rapport aux autres événements possibles. */
  weight: number;
  /** Mois minimum entre deux apparitions ; null = une seule fois par partie. */
  cooldownMonths: number | null;
  conditions?: EventConditions;
  choices: EventChoice[];
}

/** Contenu du jeu, chargé depuis src/data/. */
export interface GameData {
  assets: AssetDefinition[];
  events: LifeEvent[];
}

// ---------------------------------------------------------------------------
// Marché
// ---------------------------------------------------------------------------

export type MarketPhase = 'expansion' | 'recession' | 'crash' | 'recovery';

export interface MarketState {
  phase: MarketPhase;
  annualInflation: AnnualRate;
  /** Niveau général des prix : 1 au début de la partie, 1.1 après 10 % d'inflation. */
  priceLevel: number;
  /** Prix courant de chaque actif de marché, par identifiant. */
  prices: Record<string, number>;
}

// ---------------------------------------------------------------------------
// État de la partie (entièrement sérialisable en JSON)
// ---------------------------------------------------------------------------

/** Titres détenus sur un même actif. */
export interface Holding {
  units: number;
  /** Total payé pour ces parts, frais d'achat compris : sert à calculer la plus-value. */
  costBasis: number;
}

export interface Property {
  id: string;
  assetId: string;
  /** Prix payé, frais de notaire compris. */
  costBasis: number;
  loan: ActiveLoan | null;
}

/** Entreprise créée par le joueur. */
export interface Business {
  id: string;
  assetId: string;
  /** Investissement initial payé, en euros. */
  costBasis: number;
  monthsActive: number;
  /** Bénéfice mensuel normal hors lancement : il évolue avec la croissance et la chance. */
  normalMonthlyProfit: number;
}

/** Effet en attente ; ses montants sont déjà ajustés à l'inflation. */
export interface ScheduledEffect {
  dueMonth: number;
  effect: EventEffect;
}

/** Variation temporaire du salaire ou des dépenses. */
export interface TemporaryModifier {
  /** Dernier mois où la variation s'applique. */
  lastMonth: number;
  salaryRate: number;
  monthlyExpenses: number;
}

/**
 * Détail du mois sur le compte courant. Tous les montants sont positifs, sauf `businessProfit`,
 * `eventCash` et `netCashFlow` qui peuvent être négatifs :
 * netCashFlow = salary + rent + businessProfit + eventCash − toutes les dépenses.
 */
export interface MonthlyReport {
  salary: number;
  rent: number;
  /** Bénéfice versé par l'entreprise, ou perte à combler. */
  businessProfit: number;
  /** Gains ou coûts d'événements du mois : choix immédiats et effets différés arrivés à échéance. */
  eventCash: number;
  livingExpenses: number;
  propertyCharges: number;
  loanPayments: number;
  tax: number;
  overdraftFees: number;
  netCashFlow: number;
  /** Intérêts des livrets : ils restent sur les livrets, hors compte courant. */
  savingsInterest: number;
  /** Entreprises qui ont fermé ce mois-ci. */
  failedBusinesses: Business[];
}

/** Situation à la fin d'un mois, pour tracer les courbes. */
export interface MonthlySnapshot {
  month: number;
  netWorth: number;
  /** Prix de chaque actif de marché, par identifiant. */
  prices: Record<string, number>;
}

export interface GameState {
  /** Nombre de mois écoulés depuis le début de la partie. */
  month: number;
  status: 'playing' | 'bankrupt';
  /** Deux tirages séparés : les choix du joueur ne changent pas l'évolution du marché. */
  randomStates: { market: number; life: number };
  market: MarketState;
  /** Solde du compte courant ; négatif en cas de découvert. */
  cash: number;
  /** Solde de chaque livret, par identifiant d'actif. */
  savings: Record<string, number>;
  holdings: Record<string, Holding>;
  properties: Property[];
  nextPropertyNumber: number;
  businesses: Business[];
  nextBusinessNumber: number;
  /** Salaire mensuel net avant impôt, hors variations temporaires. */
  baseSalary: number;
  /** Dépenses de vie mensuelles, hors variations temporaires. */
  baseExpenses: number;
  /** De 0 à 100. */
  morale: number;
  unlockedLevel: UnlockLevel;
  scheduledEffects: ScheduledEffect[];
  modifiers: TemporaryModifier[];
  /** Événement qui attend un choix du joueur. */
  pendingEventId: string | null;
  /** Dernier mois d'apparition de chaque événement. */
  eventHistory: Record<string, number>;
  lastReport: MonthlyReport | null;
  /** Mois terminés, du plus ancien au plus récent. Le mois en cours n'y figure pas encore. */
  history: MonthlySnapshot[];
}

/** Raison pour laquelle une action est refusée ; l'interface la traduit pour le joueur. */
export type ActionError =
  | 'game-over'
  | 'event-pending'
  | 'no-event-pending'
  | 'unknown-choice'
  | 'unknown-asset'
  | 'locked-asset'
  | 'invalid-amount'
  | 'insufficient-funds'
  | 'insufficient-holdings'
  | 'deposit-cap-exceeded'
  | 'invalid-loan-duration'
  | 'down-payment-too-low'
  | 'debt-ratio-exceeded'
  | 'business-limit-reached';

export type ActionFailure = { ok: false; error: ActionError };
export type ActionResult = { ok: true; state: GameState } | ActionFailure;
/** Résultat d'un choix d'événement, avec l'issue tirée au sort à raconter au joueur. */
export type EventChoiceResult =
  | { ok: true; state: GameState; outcome: EventOutcome }
  | ActionFailure;
