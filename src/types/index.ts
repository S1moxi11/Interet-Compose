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

export type UnlockLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7;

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
  /** Coté en bourse : accepté dans un PEA, et ses pertes se déduisent des gains suivants. */
  isListed: boolean;
  /** Frais de courtage, en part du montant acheté ou vendu. */
  transactionFeeRate: number;
}

/** Plan d'épargne en actions : une enveloppe qui réduit l'impôt sur les titres cotés. */
export interface PeaAsset extends BaseAsset {
  kind: 'pea';
  /** Plafond des versements cumulés depuis l'ouverture, gains non compris. */
  depositCap: number;
  /** Âge du plan à partir duquel les retraits sont permis et presque pas imposés. */
  maturityMonths: number;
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

/** Temps que le joueur consacre à son entreprise : à côté de son travail, ou à la place. */
export type BusinessCommitment = 'side' | 'full-time';

/** Ce que deviennent l'entreprise et la vie du joueur selon le temps qu'il y consacre. */
export interface BusinessPlan {
  name: string;
  description: string;
  /** Part de son salaire que le joueur touche encore pendant le lancement, puis après. */
  launchSalaryShare: number;
  salaryShare: number;
  /** Niveau vers lequel revient le moral pendant le lancement, puis après. */
  launchMorale: number;
  morale: number;
  /** Bénéfice mensuel visé une fois l'activité lancée, en euros du début de partie. */
  targetMonthlyProfit: number;
  /** Ampleur des bons et mauvais mois, en part du bénéfice normal. */
  profitVolatility: number;
  /** Une entreprise se vend ce nombre d'années de bénéfices. */
  valuationMultiple: number;
  /** Pendant le lancement, bénéfice et valeur montent peu à peu vers leur niveau normal. */
  rampUpMonths: number;
  /** Bénéfice du premier mois, en part du bénéfice normal ; négatif = pertes de démarrage. */
  launchProfitRatio: number;
  /** Valeur de revente au premier mois, en part de la valeur normale. */
  launchValueRatio: number;
  earlyStage: BusinessStage & { durationMonths: number };
  matureStage: BusinessStage;
}

export interface BusinessAsset extends BaseAsset {
  kind: 'business';
  /** Investissement initial, en euros du début de partie. */
  startupCost: number;
  /** Réaction aux cycles : 1 = suit le marché, 0 = y est insensible. */
  marketSensitivity: number;
  saleFeeRate: number;
  /** Variation du moral en cas d'échec. */
  failureMorale: number;
  commitments: Record<BusinessCommitment, BusinessPlan>;
}

/** Groupe hôtelier : une société à part, décrite dans src/data/hotels.json. */
export interface HotelGroupAsset extends BaseAsset {
  kind: 'hotelGroup';
}

export type MarketAsset = SecurityAsset | RealEstateAsset;
export type AssetDefinition =
  | CheckingAsset
  | SavingsAsset
  | MarketAsset
  | PeaAsset
  | BusinessAsset
  | HotelGroupAsset;

// ---------------------------------------------------------------------------
// Hôtellerie (src/data/hotels.json)
// Tous les montants sont en euros du début de partie, hors taxes : ils suivent ensuite l'inflation.
// ---------------------------------------------------------------------------

/** 6 représente la distinction « Palace », au-dessus de 5 étoiles. */
export type HotelStars = 2 | 3 | 4 | 5 | 6;

export type SeasonBand = 'low' | 'mid' | 'high';

export interface HotelCategory {
  stars: HotelStars;
  name: string;
  unlockLevel: UnlockLevel;
  /** Prix de référence d'une nuit dans une destination moyenne. */
  nightPrice: number;
  /** Réaction des clients au prix : à 2, +10 % de prix fait perdre environ 18 % de demande. */
  priceSensitivity: number;
  /** Poids de la note dans le choix des clients : à 0,4, un point de plus attire 50 % de demande. */
  ratingWeight: number;
  /** Linge, petit-déjeuner et énergie d'une nuit vendue. */
  costPerNight: number;
  /** Salariés par chambre, avec une équipe standard. */
  staffPerRoom: number;
  /** Coût mensuel d'un salarié pour le groupe, charges comprises. */
  monthlySalary: number;
  /** Assurances, taxes, énergie de base et logiciels, par chambre et par mois. */
  monthlyFixedCost: number;
  /** Entretien courant standard, par chambre et par mois. */
  monthlyUpkeep: number;
  /** Clientèle plus exigeante : à service égal, la note baisse quand les étoiles montent. */
  ratingOffset: number;
  /** Rénovation complète d'une chambre usée. */
  renovationCost: number;
  /** Travaux pour obtenir cette catégorie depuis la précédente, par chambre, rénovation comprise. */
  upgradeCost: number;
  upgradeMonths: number;
  /** Construction d'une chambre neuve, terrain compris. */
  constructionCost: number;
  /** Prix des équipements par rapport à un 3 étoiles. */
  equipmentFactor: number;
  /** Conditions du classement. */
  minAmenities: number;
  minRating: number;
  /** Taille habituelle des hôtels à vendre. */
  roomRange: [min: number, max: number];
}

export interface Destination {
  id: string;
  name: string;
  description: string;
  unlockLevel: UnlockLevel;
  /** Niveau du prix des chambres ; 1 = moyenne. */
  priceFactor: number;
  /** Niveau des salaires, des charges et des rénovations ; 1 = moyenne. */
  costFactor: number;
  /** Niveau du prix des mètres carrés, donc des constructions et des agrandissements ; 1 = moyenne. */
  wallsFactor: number;
  /** Fréquentation de janvier à décembre ; la moyenne de l'année vaut 1. */
  season: number[];
  /** Réaction du tourisme local à l'économie ; 1 = moyenne. */
  cycleSensitivity: number;
  /** Un hôtel de 32 chambres s'y vend ce nombre d'années de bénéfice d'exploitation. */
  valuationMultiple: number;
  /** Demande pour chaque catégorie, de 2 étoiles à Palace ; 0 = aucune clientèle. */
  appeal: number[];
  /** Demande en plus ou en moins selon le style et les équipements, par identifiant. */
  affinities: Record<string, number>;
  /** Noms des hôtels à vendre. */
  hotelNames: string[];
}

export interface HotelStyle {
  id: string;
  name: string;
  description: string;
  demandRate: number;
  wearRate: number;
  fixedCostRate: number;
  /** Demande gagnée les mois plus calmes que la moyenne : 0.25 = +25 %. */
  lowSeasonLift: number;
  /** Demande perdue les mois plus chargés que la moyenne. */
  highSeasonLoss: number;
}

export interface HotelAmenity {
  id: string;
  name: string;
  description: string;
  /** Travaux : une part fixe et une part par chambre. */
  baseCost: number;
  costPerRoom: number;
  months: number;
  /** Dépense d'un client par nuit, en part du prix de référence de la chambre. */
  revenueShare: number;
  /** Part de cette dépense qui reste au groupe, coûts directs déduits. */
  margin: number;
  /** Coût fixe par chambre et par mois. */
  monthlyCost: number;
  rating: number;
  lowSeasonLift: number;
}

export interface HotelService {
  id: string;
  name: string;
  description: string;
  staffFactor: number;
  rating: number;
}

export interface HotelUpkeep {
  id: string;
  name: string;
  description: string;
  costFactor: number;
  wearFactor: number;
}

export interface HotelChannel {
  id: string;
  name: string;
  description: string;
  /** Commissions et publicité, en part du prix des chambres. */
  commissionRate: number;
  demandRate: number;
  /** Demande en plus quand la notoriété du groupe est au maximum. */
  brandDemandRate: number;
}

/** Avantages d'un membre du siège. Un champ absent n'a aucun effet. */
export interface TalentEffects {
  /** Fixe chaque mois le meilleur prix de chaque hôtel, à la place de la grille. */
  hasDynamicPricing?: boolean;
  demandRate?: number;
  projectCostRate?: number;
  projectDurationRate?: number;
  rating?: number;
  wearRate?: number;
  /** Points de marge et de note gagnés dans les hôtels qui ont un restaurant. */
  restaurantMargin?: number;
  restaurantRating?: number;
  brand?: number;
  loanRate?: number;
  /** Part de la valeur que la banque accepte en plus, à la signature comme ensuite. */
  loanShare?: number;
}

export interface HotelTalent {
  id: string;
  name: string;
  role: string;
  description: string;
  /** Salaire de base, et coût de l'équipe qui grandit avec le groupe, en part du chiffre d'affaires. */
  annualCost: number;
  revenueShare: number;
  effects: TalentEffects;
}

/** Raison de vendre : elle fixe le prix demandé et la marge de négociation. */
export interface HotelSeller {
  id: string;
  story: string;
  weight: number;
  /** Prix demandé par rapport à la valeur estimée. */
  priceFactor: number;
  /** De 0 (prix ferme) à 1 (très pressé). */
  eagerness: number;
  conditionRange: [min: number, max: number];
  minStars?: HotelStars;
}

export interface RivalGroup {
  name: string;
  rooms: number;
  annualGrowth: number;
}

export interface HotelRules {
  /** Droits de mutation et notaire, en part du prix d'achat. */
  purchaseFeeRate: number;
  saleFeeRate: number;
  loan: {
    /** Taux du marché une année ordinaire ; il monte et descend ensuite avec l'économie. */
    marketRate: AnnualRate;
    /** Marge de la banque sur un crédit prudent. */
    margin: AnnualRate;
    /** Part de la valeur que la banque finance sans supplément. */
    safeShare: number;
    /** Supplément de marge au-delà : à 0.1, dix points de valeur empruntés en plus coûtent 1 point. */
    riskMargin: number;
    /** Part maximale du prix, ou de la valeur, que la banque finance. */
    maxShare: number;
    /** Bénéfice d'exploitation annuel exigé pour 1 € de mensualités sur un an. */
    minCoverage: number;
    /** Dette nette du groupe, en part de la valeur de ses hôtels, que la banque tolère. */
    maxDebtShare: number;
    durations: number[];
    refinancingFeeRate: number;
  };
  overdraftAnnualRate: AnnualRate;
  /** Découvert autorisé du groupe, en mois de chiffre d'affaires. */
  overdraftRevenueMonths: number;
  /** Mois passés au-delà d'une limite de la banque avant qu'elle ne vende un hôtel. */
  bankPatienceMonths: number;
  forcedSaleDiscount: number;
  /** Baisse de la valeur comptable chaque année, déduite du bénéfice imposable. */
  annualDepreciationRate: number;
  audit: { baseCost: number; costPerRoom: number };
  construction: { months: number; unlockLevel: UnlockLevel; roomRange: [min: number, max: number] };
  headquartersLevel: UnlockLevel;
  /** Prime d'arrivée d'un membre du siège, en mois de salaire. */
  hiringBonusMonths: number;
  /** Réglages d'un hôtel à l'achat ; ils servent aussi à estimer sa valeur. */
  standardPolicies: HotelPolicies;
}

export interface HotelData {
  rules: HotelRules;
  categories: HotelCategory[];
  destinations: Destination[];
  styles: HotelStyle[];
  amenities: HotelAmenity[];
  services: HotelService[];
  upkeeps: HotelUpkeep[];
  channels: HotelChannel[];
  talents: HotelTalent[];
  sellers: HotelSeller[];
  rivals: RivalGroup[];
}

// ---------------------------------------------------------------------------
// Événements de vie (src/data/events.json) et d'hôtel (src/data/hotelEvents.json)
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
  /** Variation durable de ce que vaut le joueur sur le marché du travail (formation, promotion…). */
  skillRate?: number;
  /** Variation durable du bénéfice normal de l'entreprise du joueur. */
  businessRate?: number;
  /** Variation des dépenses mensuelles, en euros. */
  monthlyExpenses?: number;
  /** Variation du moral, en points (moral de 0 à 100). */
  morale?: number;
  /** Nouvelle situation professionnelle. */
  workStatus?: WorkStatus;
  /** Conséquences pour les hôtels que l'événement concerne. */
  hotel?: HotelEffect;
  /** Phrase à écrire dans le journal de vie quand l'effet se produit ; {hotel} y devient son nom. */
  memory?: string;
}

/** Ce qu'un événement change dans un hôtel et dans les comptes du groupe. */
export interface HotelEffect {
  /**
   * Gain (+) ou coût (−) du groupe pour chaque chambre, en nuits au prix de référence :
   * le même événement pèse ainsi autant dans une auberge que dans un palace.
   */
  nights?: number;
  /** Variation immédiate de la note, en points sur 10. */
  rating?: number;
  /** Variation immédiate de l'état : 0.1 = 10 points sur 100. */
  condition?: number;
  /** Variation de la demande (0.1 = +10 %) pendant `demandMonths` mois. */
  demandRate?: number;
  demandMonths?: number;
}

/** Autre événement que ce choix déclenchera, des mois ou des années plus tard. */
export interface FollowUp {
  eventId: string;
  /** Le délai est tiré au sort entre ces deux bornes. */
  minMonths: number;
  maxMonths: number;
}

/** Issue possible d'un choix. Les probabilités d'un même choix totalisent 1. */
export interface EventOutcome {
  probability: number;
  text: string;
  effects: EventEffect[];
  followUps?: FollowUp[];
}

export interface EventChoice {
  id: string;
  label: string;
  outcomes: EventOutcome[];
}

export interface EventConditions {
  /** Réserve l'événement à une situation professionnelle. */
  workStatus?: WorkStatus;
  /** Réserve l'événement au joueur qui dirige une entreprise. */
  ownsBusiness?: boolean;
  /** Retard des revenus du joueur sur le marché du travail : 0.12 = le marché paie 12 % de plus. */
  minMarketGap?: number;
  minMonth?: number;
  minLevel?: UnlockLevel;
  minMorale?: number;
  maxMorale?: number;
  minAge?: number;
  maxAge?: number;
}

/** Petits tracas du quotidien, belle occasion ou coup dur : l'écran les distingue au premier regard. */
export type EventTone = 'routine' | 'opportunity' | 'crisis';

export interface LifeEvent {
  id: string;
  title: string;
  description: string;
  tone: EventTone;
  /**
   * Fréquence relative par rapport aux autres événements possibles.
   * Absente : l'événement n'est jamais tiré au sort, il n'arrive que comme suite d'un choix.
   */
  weight?: number;
  /** Mois minimum entre deux tirages ; null = un seul tirage par partie. Absent pour une suite. */
  cooldownMonths?: number | null;
  /**
   * « hotel » : concerne un hôtel ouvert du groupe, tiré au sort, et {hotel} devient son nom.
   * « group » : concerne tous les hôtels ouverts. Absent : la vie personnelle du joueur.
   */
  scope?: 'hotel' | 'group';
  conditions?: EventConditions;
  choices: EventChoice[];
}

// ---------------------------------------------------------------------------
// Personnage (src/data/profiles.json et src/data/goals.json)
// ---------------------------------------------------------------------------

/** Détermine la régularité des revenus, le regard de la banque et certains événements. */
export type WorkStatus = 'student' | 'employee' | 'freelance' | 'founder';

/** Situation de départ au choix du joueur. */
export interface StartingProfile {
  id: string;
  name: string;
  age: number;
  description: string;
  workStatus: WorkStatus;
  cash: number;
  /** Revenus du travail nets avant impôt ; une moyenne pour un indépendant. */
  monthlyIncome: number;
  monthlyExpenses: number;
  morale: number;
  /** Résumé pour le joueur de ce qui l'aide et de ce qui le freine. */
  bonus: string;
  malus: string;
  /** Effets de départ, immédiats ou différés, comme ceux d'un événement. */
  effects: EventEffect[];
}

// ---------------------------------------------------------------------------
// Carrière (src/data/careers.json)
// ---------------------------------------------------------------------------

/** Hausse de revenus d'une démarche réussie : elle rattrape surtout le retard sur le marché. */
export interface CareerRaise {
  /** Part du retard rattrapée d'un coup. */
  catchUp: number;
  /** Petit plus, même sans retard. */
  bonus: number;
  min: number;
  max: number;
}

/** Démarche que le joueur lance quand il veut pour faire progresser ses revenus. */
export interface CareerMove {
  id: string;
  workStatuses: WorkStatus[];
  name: string;
  description: string;
  /** Premier mois de la partie où elle est possible, puis attente entre deux tentatives. */
  firstMonth: number;
  cooldownMonths: number;
  /** Autres démarches qui repartent de zéro : on ne demande pas d'augmentation en arrivant. */
  postpones?: string[];
  /** Coût en euros du début de partie. */
  cost?: number;
  /** Chances de réussite ; avec `raise`, le retard, le moral et la conjoncture les font varier. */
  chance: number;
  raise?: CareerRaise;
  successes: EventOutcome[];
  failures: EventOutcome[];
}

export interface CareerData {
  /** Chaque année d'expérience augmente la valeur du joueur sur le marché, jusqu'à cet âge. */
  experience: { annualGrowth: AnnualRate; untilAge: number };
  chances: {
    /** Points de chance gagnés pour 1 % de retard, et pour un point de moral. */
    perGapPoint: number;
    perMoralePoint: number;
    phases: Record<MarketPhase, number>;
    min: number;
    max: number;
  };
  /** Retour au travail après une entreprise à plein temps. */
  comeback: { salaryShare: number; searchMonths: number; searchIncomeShare: number };
  moves: CareerMove[];
}

// ---------------------------------------------------------------------------
// Retraite (src/data/retirement.json)
// ---------------------------------------------------------------------------

export interface RetirementRules {
  age: number;
  /** Mois de comptes nécessaires : une ancienne partie, convertie tard, attend d'avoir du recul. */
  minMonths: number;
  /** Part du patrimoine que l'on peut dépenser chaque année sans l'épuiser. */
  withdrawalRate: number;
  /** Portefeuille témoin : quelques mois de dépenses sur un livret, tout le reste en ETF. */
  passive: { savingsAssetId: string; securityAssetId: string; reserveMonths: number };
}

/** Chiffres clés du joueur, utilisés par les niveaux et les objectifs de vie. */
export interface PlayerMetrics {
  month: number;
  netWorth: number;
  /** Nombre de mois de dépenses couverts par les livrets. */
  emergencyFundMonths: number;
  /** Nombre d'années de dépenses couvertes par tout le patrimoine net. */
  yearsOfExpenses: number;
  propertyCount: number;
  hotelCount: number;
  hotelRoomCount: number;
  /** Note moyenne des hôtels sur 10, pondérée par leurs chambres ; 0 sans hôtel. */
  hotelRating: number;
}

export interface Requirement {
  metric: keyof PlayerMetrics;
  required: number;
}

export interface LifeGoal {
  id: string;
  name: string;
  description: string;
  /** À remplir toutes en même temps. */
  requirements: Requirement[];
}

/** Personnage créé par le joueur au début de la partie. */
export interface Player {
  firstName: string;
  /** Dessin choisi dans l'interface ; le moteur ne s'en sert pas. */
  avatarId: string;
  profileId: string;
  goalId: string;
}

/** Contenu du jeu, chargé depuis src/data/. */
export interface GameData {
  assets: AssetDefinition[];
  events: LifeEvent[];
  profiles: StartingProfile[];
  goals: LifeGoal[];
  careers: CareerData;
  retirement: RetirementRules;
  hotels: HotelData;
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

/** PEA du joueur. Les achats et les ventes faits dans le plan ne paient aucun impôt. */
export interface Pea {
  openedMonth: number;
  /** Versements cumulés depuis l'ouverture : ce sont eux que le plafond limite. */
  deposits: number;
  /** Versements encore dans le plan : le reste de sa valeur est un gain, imposé au retrait. */
  costBasis: number;
  /** Argent en attente dans le plan, par exemple après une vente. */
  cash: number;
  holdings: Record<string, Holding>;
}

/** Perte en bourse, encore déductible des gains suivants. */
export interface CapitalLoss {
  month: number;
  amount: number;
}

/** Portefeuille témoin : la même vie que le joueur, sans aucune autre décision d'investissement. */
export interface PassivePortfolio {
  savings: number;
  security: Holding;
}

/**
 * Comptes tenus depuis le début de la partie pour le bilan de retraite.
 * Tout est en euros du premier mois : on peut ainsi additionner des sommes payées à trente ans d'écart.
 */
export interface Ledger {
  /** Premier mois compté : 0, sauf pour une partie plus ancienne que ces comptes. */
  startMonth: number;
  /** Par actif : argent reçu moins argent versé. Avec sa valeur actuelle, on obtient son gain. */
  flows: Record<string, number>;
  /** Revenus du travail, avant impôt. */
  workIncome: number;
  taxes: number;
  fees: number;
  loanInterest: number;
  passive: PassivePortfolio;
}

/** Bilan figé le jour de la retraite, en euros de ce jour-là. */
export interface RetirementReport {
  month: number;
  /** Premier mois compté dans ce bilan. */
  startMonth: number;
  netWorth: number;
  monthlyExpenses: number;
  /** Gain de chaque actif après frais, impôt et inflation, du meilleur au pire. */
  gains: { assetId: string; amount: number }[];
  workIncome: number;
  taxes: number;
  fees: number;
  loanInterest: number;
  /** Ce qu'aurait donné la même vie avec un livret et un ETF, sans jamais rien changer. */
  passiveNetWorth: number;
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
  commitment: BusinessCommitment;
  /** Métier quitté pour s'y consacrer à plein temps, à retrouver ensuite. */
  formerWorkStatus?: WorkStatus;
}

/** Réglages d'un hôtel, modifiables à tout moment. */
export interface HotelPolicies {
  /** Prix de la nuit par saison, en part du prix de référence. */
  prices: Record<SeasonBand, number>;
  /** Ferme l'hôtel pendant les mois morts de sa destination. */
  isClosedOffSeason: boolean;
  serviceId: string;
  upkeepId: string;
  channelId: string;
}

export type HotelWork =
  /** Par étages : deux fois plus long, mais la moitié des chambres reste ouverte. */
  | { kind: 'renovation'; styleId: string; isPhased: boolean }
  | { kind: 'upgrade'; styleId: string }
  | { kind: 'extension'; rooms: number }
  | { kind: 'amenity'; amenityId: string }
  | { kind: 'construction' };

/** Chantier en cours. */
export interface HotelProject {
  work: HotelWork;
  cost: number;
  totalMonths: number;
  monthsLeft: number;
  /** Part des chambres fermées pendant les travaux. */
  closedShare: number;
}

/** Ce qui décrit un hôtel, qu'il soit à vendre ou déjà au groupe. */
export interface HotelBuilding {
  id: string;
  name: string;
  destinationId: string;
  stars: HotelStars;
  rooms: number;
  /** Nombre de chambres que le terrain peut accueillir. */
  maxRooms: number;
  styleId: string;
  amenityIds: string[];
  /** De 0 (à refaire) à 1 (neuf). */
  condition: number;
  /** Note des clients, sur 10. */
  rating: number;
}

/** Un mois d'exploitation d'un hôtel. */
export interface HotelMonth {
  month: number;
  occupancy: number;
  /** Prix moyen d'une nuit vendue ; 0 si l'hôtel était fermé. */
  averagePrice: number;
  revenue: number;
  operatingProfit: number;
}

/** Hôtel à construire, tel que le joueur l'imagine. */
export type HotelPlan = Pick<
  HotelBuilding,
  'name' | 'destinationId' | 'stars' | 'rooms' | 'styleId' | 'amenityIds'
>;

/** Crédit demandé pour un hôtel ; `borrowed` à 0 = payé comptant. */
export interface HotelFinancing {
  borrowed: number;
  durationMonths: number;
}

/** Crédit d'un hôtel, à taux variable : la mensualité est recalculée chaque mois. */
export interface HotelLoan {
  /** Capital restant dû. */
  balance: number;
  monthsLeft: number;
  /** Marge de la banque, fixée à la signature : elle s'ajoute au taux du marché. */
  margin: AnnualRate;
}

export interface Hotel extends HotelBuilding {
  /** Distinctions du guide, de 0 à 3, revues chaque fin d'année. */
  laurels: number;
  policies: HotelPolicies;
  project: HotelProject | null;
  /** Effets passagers des événements sur la demande. */
  demandBoosts: { lastMonth: number; rate: number }[];
  /** Mois d'achat, ou d'ouverture pour un hôtel construit par le groupe. */
  openingMonth: number;
  /** Total investi : prix, frais et travaux. */
  costBasis: number;
  /** Valeur comptable, qui baisse chaque mois : elle sert à calculer l'impôt. */
  bookValue: number;
  loan: HotelLoan | null;
  /** Derniers mois d'exploitation, du plus ancien au plus récent. */
  recentMonths: HotelMonth[];
}

/** Hôtel à vendre. `condition` est l'état réel, connu seulement après un audit ou l'achat. */
export interface HotelListing extends HotelBuilding {
  sellerId: string;
  price: number;
  /** État annoncé par le vendeur, parfois embelli. */
  claimedCondition: number;
  isAudited: boolean;
  /** Réponse du vendeur à la remise demandée ; ensuite, le prix ne bouge plus. */
  negotiation: { discount: number; isAccepted: boolean } | null;
  listedMonth: number;
  /** Dernier mois où l'hôtel est à vendre. */
  lastMonth: number;
}

/** Comptes du groupe pour un mois. Les montants sont positifs, sauf les résultats. */
export interface HotelGroupReport {
  revenue: number;
  operatingProfit: number;
  headquartersCost: number;
  loanPayments: number;
  overdraftFees: number;
  /** Impôt sur les sociétés, payé une fois par an, en décembre. */
  tax: number;
  /** Gains ou coûts d'événements dans les hôtels. */
  eventCash: number;
  netCashFlow: number;
  /** Chantiers terminés ce mois-ci. */
  finishedProjects: { hotelId: string; work: HotelWork }[];
}

/** Bilan d'une année civile du groupe. */
export interface HotelGroupYear {
  /** Mois de décembre de cette année. */
  month: number;
  revenue: number;
  operatingProfit: number;
  tax: number;
  rooms: number;
  rating: number;
}

export interface HotelGroup {
  name: string;
  foundedMonth: number;
  cash: number;
  /** Argent apporté par le joueur et pas encore repris : il le récupère sans impôt. */
  shareholderLoan: number;
  hotels: Hotel[];
  listings: HotelListing[];
  /** Numéro du prochain hôtel, acheté ou à vendre. */
  nextHotelNumber: number;
  talentIds: string[];
  /** Conjoncture du tourisme : 1 = normale. */
  tourismIndex: number;
  /** Taux du marché : tous les crédits du groupe le suivent. */
  marketRate: AnnualRate;
  /** Mode de chaque destination : 0.1 = 10 % de demande en plus. */
  trends: Record<string, number>;
  /** Meilleur rang atteint parmi les groupes hôteliers. */
  bestRank: number;
  /** Comptes de l'année en cours, remis à zéro en janvier. */
  currentYear: { revenue: number; operatingProfit: number; taxableProfit: number };
  /** Pertes des années passées, déduites des prochains bénéfices imposables. */
  carriedLoss: number;
  /** Mois passés de suite au-delà du découvert ou de la dette que la banque accepte. */
  monthsOverLimit: number;
  lastReport: HotelGroupReport | null;
  /** Valeur du groupe à la fin de chaque mois terminé. */
  history: { month: number; value: number }[];
  years: HotelGroupYear[];
}

/** Effet en attente ; ses montants sont déjà ajustés à l'inflation. */
export interface ScheduledEffect {
  dueMonth: number;
  effect: EventEffect;
  /** Hôtels concernés, si l'événement en visait. */
  hotelIds?: string[];
}

/** Suite d'un ancien choix, qui attend son heure. */
export interface ScheduledEvent {
  dueMonth: number;
  eventId: string;
  /** Hôtels de l'événement d'origine ; vide pour la vie personnelle. */
  hotelIds: string[];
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
  /** Revenus du travail réellement reçus : ils varient chaque mois pour un indépendant. */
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

/** Moment marquant du parcours. L'interface le raconte en français. */
export type JournalEvent =
  | { kind: 'start'; cash: number }
  /** Issue marquante d'un choix que le joueur vient de faire. */
  | { kind: 'choice'; text: string }
  /** Conséquence qui arrive plus tard, sans action du joueur. */
  | { kind: 'consequence'; text: string }
  | { kind: 'level-up'; level: UnlockLevel }
  | { kind: 'crash' }
  | { kind: 'purchase'; assetId: string; amount: number; borrowed: number }
  | { kind: 'sale'; assetId: string; gain: number }
  | { kind: 'pea-opened' }
  /** Le plan a cinq ans : ses gains échappent désormais à l'impôt sur le revenu. */
  | { kind: 'pea-matured' }
  | { kind: 'job-quit'; assetId: string }
  | { kind: 'retirement'; netWorth: number; passiveNetWorth: number }
  | { kind: 'business-failed'; assetId: string; loss: number }
  | { kind: 'group-founded'; name: string }
  | {
      kind: 'hotel-opened';
      /** Acheté, ou construit de zéro. */
      isNew: boolean;
      hotelName: string;
      destinationId: string;
      stars: HotelStars;
      rooms: number;
      amount: number;
    }
  | { kind: 'hotel-upgraded'; hotelName: string; stars: HotelStars }
  /** Verdict annuel du guide : tous les hôtels qui montent, ou tous ceux qui descendent. */
  | { kind: 'laurels'; isGain: boolean; hotels: { name: string; laurels: number }[] }
  | { kind: 'hotel-sold'; hotelName: string; gain: number; isForced: boolean }
  | { kind: 'group-rank'; rank: number }
  | { kind: 'group-failed'; name: string; loss: number }
  | { kind: 'goal-reached'; goalId: string }
  | { kind: 'bankruptcy' };

export type JournalEntry = JournalEvent & { month: number };

/** Situation à la fin d'un mois, pour tracer les courbes. */
export interface MonthlySnapshot {
  month: number;
  netWorth: number;
  /** Prix de chaque actif de marché, par identifiant. */
  prices: Record<string, number>;
}

export interface GameState {
  /** Absent des parties commencées avant la création de personnage. */
  player: Player | null;
  /** Âge du joueur au début de la partie. */
  startAge: number;
  workStatus: WorkStatus;
  /** Nombre de mois écoulés depuis le début de la partie. */
  month: number;
  status: 'playing' | 'bankrupt';
  /** Tirages séparés : les choix du joueur ne changent pas l'évolution du marché. */
  randomStates: { market: number; life: number; hotels: number };
  market: MarketState;
  /** Solde du compte courant ; négatif en cas de découvert. */
  cash: number;
  /** Solde de chaque livret, par identifiant d'actif. */
  savings: Record<string, number>;
  /** Titres du compte-titres : ceux du PEA sont dans le plan. */
  holdings: Record<string, Holding>;
  pea: Pea | null;
  /** Pertes en bourse reportées, de la plus ancienne à la plus récente. */
  capitalLosses: CapitalLoss[];
  properties: Property[];
  nextPropertyNumber: number;
  businesses: Business[];
  nextBusinessNumber: number;
  /** Société séparée du patrimoine personnel ; null tant que le joueur ne l'a pas fondée. */
  hotelGroup: HotelGroup | null;
  /**
   * Revenus du travail mensuels nets avant impôt, hors variations temporaires.
   * Ils ne suivent pas les prix : c'est au joueur de les faire progresser.
   */
  baseSalary: number;
  /** Ce que le marché du travail paierait au joueur, en euros du premier mois. */
  marketSalary: number;
  /** Dernier mois où chaque démarche professionnelle a été tentée. */
  careerHistory: Record<string, number>;
  /** Dépenses de vie mensuelles, hors variations temporaires. */
  baseExpenses: number;
  /** De 0 à 100. */
  morale: number;
  unlockedLevel: UnlockLevel;
  scheduledEffects: ScheduledEffect[];
  scheduledEvents: ScheduledEvent[];
  modifiers: TemporaryModifier[];
  /** Événement qui attend un choix du joueur. */
  pendingEventId: string | null;
  /** Hôtels que cet événement concerne ; vide pour un événement de la vie personnelle. */
  pendingEventHotelIds: string[];
  /** Dernier mois d'apparition de chaque événement. */
  eventHistory: Record<string, number>;
  lastReport: MonthlyReport | null;
  /** Mois terminés, du plus ancien au plus récent. Le mois en cours n'y figure pas encore. */
  history: MonthlySnapshot[];
  /** Moments marquants, du plus ancien au plus récent. */
  journal: JournalEntry[];
  ledger: Ledger;
  /** null jusqu'à l'âge de la retraite. */
  retirementReport: RetirementReport | null;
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
  | 'business-limit-reached'
  | 'pea-exists'
  | 'no-pea'
  | 'pea-too-young'
  | 'not-listed'
  | 'too-soon'
  | 'goal-not-reached'
  | 'invalid-name'
  | 'no-hotel-group'
  | 'hotel-group-exists'
  | 'unknown-hotel'
  | 'unknown-option'
  | 'insufficient-group-funds'
  | 'loan-too-large'
  | 'price-is-final'
  | 'already-audited'
  | 'project-in-progress'
  | 'nothing-to-renovate'
  | 'no-room-to-extend'
  | 'no-clientele'
  | 'missing-amenities'
  | 'rating-too-low'
  | 'already-hired';

export type ActionFailure = { ok: false; error: ActionError };
export type ActionResult = { ok: true; state: GameState } | ActionFailure;
/** Résultat d'un choix d'événement, avec l'issue tirée au sort à raconter au joueur. */
export type EventChoiceResult =
  | { ok: true; state: GameState; outcome: EventOutcome }
  | ActionFailure;
