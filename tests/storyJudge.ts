import { GAME_DATA } from '../src/core/gameData';
import type {
  EventChoice,
  EventEffect,
  GameState,
  LifeEffect,
  LifeEvent,
  LoveStatus,
} from '../src/types';

// Un juge indépendant : il ne fait pas confiance aux conditions des cartes. Il lit leurs textes et
// leurs effets, et vérifie lui-même que la vie racontée est bien celle du joueur.

const { homes, family } = GAME_DATA.privateLife;

// ---------------------------------------------------------------------------
// Situation
// ---------------------------------------------------------------------------

const findHome = (homeId: string) => homes.find(({ id }) => id === homeId)!;

export const homeOf = ({ privateLife: { home } }: GameState) => ({
  ...findHome(home.homeId),
  isOwned: home.purchase !== null,
});
export const isCouple = ({ privateLife: { love } }: GameState) =>
  love === 'cohabiting' || love === 'married';
export const agesOf = ({ privateLife: { children }, month }: GameState) =>
  children.map(({ birthMonth }) => Math.floor((month - birthMonth) / 12));
const childrenAtHome = (state: GameState) => agesOf(state).filter((age) => age < 21).length;
const countPeople = (state: GameState) =>
  1 +
  (isCouple(state) ? 1 : 0) +
  childrenAtHome(state) +
  (state.privateLife.expectedBirth === null ? 0 : 1) +
  (state.privateLife.father === 'hosted' ? 1 : 0);
/** Personne ne dépend du joueur au quotidien : il peut partir six mois. */
const isFreeToGo = (state: GameState) =>
  countPeople(state) - (isCouple(state) ? 1 : 0) === 1 && state.privateLife.dogSince === null;

/** Ce qui cloche dans une situation, en une phrase ; null si elle se tient. */
export function findContradiction(state: GameState): string | null {
  const { love, partner, home, car, father, dogSince, abroadUntil, expectedBirth, children } =
    state.privateLife;
  const model = homeOf(state);
  const people = countPeople(state);
  if ((love === 'single') !== (partner === null)) return `partenaire ${partner} en étant ${love}`;
  if (people > model.capacity) return `${people} personnes dans « ${model.name} »`;
  if (model.tenure !== 'tenant' && people > 1) return `${people} personnes en ${model.tenure}`;
  if (model.tenure === 'family' && father === 'gone') return 'chez un père disparu';
  if ((model.tenure === 'student' || model.tenure === 'flatshare') && dogSince !== null) {
    return `un chien en ${model.tenure}`;
  }
  if (model.needsCar && !car) return `« ${model.name} » sans voiture`;
  if (home.purchase && !model.purchase) return `« ${model.name} » ne se vend pas`;
  if (home.purchase && home.purchase.share < 1 && !isCouple(state)) return 'copropriété en solo';
  if (abroadUntil !== null && (partner !== null || !isFreeToGo(state))) {
    return 'une famille oubliée à la maison';
  }
  if (expectedBirth !== null && expectedBirth < state.month) return 'une naissance oubliée';
  const names = [partner, ...children.map(({ firstName }) => firstName)].filter(Boolean);
  if (new Set(names).size !== names.length) return `deux personnes du même prénom : ${names}`;
  return null;
}

// ---------------------------------------------------------------------------
// Textes
// ---------------------------------------------------------------------------

/** Une carte, ou une démarche du joueur : ce sont les mêmes histoires. */
type Story = Pick<LifeEvent, 'id' | 'title' | 'description'>;

/** Une phrase qui contient ces mots n'est vraie que dans certaines situations. */
interface Claim {
  words: RegExp;
  isTrue: (state: GameState) => boolean;
  /** Ce que cette phrase raconte : un choix qui le change a le droit d'en parler. */
  about?: keyof LifeEffect;
  /** Cartes où ces mots parlent de quelqu'un d'autre, d'un projet ou d'un souvenir. */
  except?: string[];
}

const CLAIMS: Claim[] = [
  // Voiture
  {
    words:
      /voiture|garagiste|pare-brise|parking|portière|covoitur|embrayage|moteur|constat|la route chaque jour|faire le plein/i,
    about: 'car',
    isTrue: ({ privateLife: { car } }) => car !== null,
    except: ['trading-course', 'palace-keys', 'remote-work', 'lion-notary'],
  },
  {
    words: /ta voiture de location|restitution/i,
    isTrue: ({ privateLife: { car } }) => Boolean(car?.lease),
  },
  {
    words: /louer ta voiture/i,
    isTrue: ({ privateLife: { car } }) => car !== null && car.lease === null,
  },
  {
    words: /regarde ta voiture, puis ton devis|trois couches de vernis/i,
    isTrue: ({ privateLife: { car } }) => car?.carId === 'premium',
  },
  {
    words: /la ceinture du milieu/i,
    isTrue: (state) => state.privateLife.car?.carId === 'city' && childrenAtHome(state) >= 2,
  },
  // Logement
  {
    words: /ta terrasse/i,
    isTrue: ({ privateLife: { home } }) => home.homeId === 'penthouse',
  },
  {
    words: /ta chambre d|ta chambre f|mesuré ta chambre|tes parents|ta mère a/i,
    isTrue: (state) => homeOf(state).tenure === 'family',
  },
  {
    words: /examen demain/i,
    isTrue: (state) => homeOf(state).tenure === 'student',
  },
  {
    words: /colocataire|planning de vaisselle/i,
    about: 'home',
    isTrue: (state) => homeOf(state).tenure === 'flatshare',
    except: ['berlin-cafe', 'dishwasher-heirs'],
  },
  {
    words: /ton propriétaire|le loyer entier|ton bail|que tu loues|vous changez de ville/i,
    isTrue: (state) => homeOf(state).tenure === 'tenant' && !homeOf(state).isOwned,
  },
  {
    words: /copropri|taxe foncière|surface retenue|l’âge de voter/i,
    isTrue: (state) => homeOf(state).isOwned,
  },
  {
    words: /ta deuxième chambre/i,
    isTrue: (state) =>
      homeOf(state).isOwned && countPeople(state) - (isCouple(state) ? 1 : 0) === 1,
  },
  {
    words: /sa moitié du logement|vendre et partager|vendre le logement à l’amiable|la vente\b/i,
    isTrue: ({ privateLife: { home } }) => (home.purchase?.share ?? 1) < 1,
    except: ['family-house'],
  },
  {
    words: /cerisier|chaudière|ton toit/i,
    isTrue: (state) => homeOf(state).building === 'house',
    except: ['marcel-leaves'],
  },
  {
    words: /du troisième|du quatrième|du dessus|l’assemblée des copropriétaires/i,
    isTrue: (state) => homeOf(state).building === 'flat',
  },
  {
    words: /maison au vert|le coq/i,
    about: 'home',
    isTrue: ({ privateLife: { home } }) => home.homeId === 'cottage',
  },
  {
    words: /rester en ville/i,
    isTrue: ({ privateLife: { home } }) => home.homeId !== 'cottage',
  },
  // Couple
  {
    words: /\{partner\}|beau-père/,
    about: 'love',
    isTrue: ({ privateLife: { partner } }) => partner !== null,
  },
  { words: /divorce/i, isTrue: ({ privateLife: { love } }) => love === 'married' },
  {
    words: /mariage|la mairie|séparation|premier voyage/i,
    isTrue: isCouple,
  },
  {
    words: /dix ans que/i,
    isTrue: ({ privateLife: { loveSince }, month }) => month - loveSince >= 120,
  },
  {
    words: /et toi \? » avant même|un gâteau «.pour une personne/i,
    isTrue: (state) => countPeople(state) === 1,
  },
  // Enfants, chien et famille
  { words: /\{child\}/, isTrue: ({ privateLife: { children } }) => children.length > 0 },
  {
    words: /crèche|colonie|la principale du collège|argent de poche|la maîtresse/i,
    isTrue: (state) => agesOf(state).some((age) => age <= 18),
  },
  {
    words: /pas avoir d’enfant|encore un faire-part|tu as un cactus/i,
    isTrue: ({ privateLife: { children, expectedBirth } }) =>
      children.length === 0 && expectedBirth === null,
  },
  {
    words: /un deuxième enfant/i,
    isTrue: ({ privateLife: { children } }) => children.length === 1,
  },
  { words: /on vous propose deux tables/i, isTrue: (state) => childrenAtHome(state) >= 3 },
  {
    words: /six mois sans solde|un semestre à|dix-huit mois à/i,
    isTrue: isFreeToGo,
  },
  {
    words: /ton (?:vieux )?chien|les laisses/i,
    about: 'hasDog',
    isTrue: ({ privateLife: { dogSince } }) => dogSince !== null,
  },
  {
    words: /ton père/i,
    isTrue: ({ privateLife: { father } }) => father !== 'gone',
  },
  // Ailleurs, au travail, et train de vie
  {
    words: /à montréal|à la douane|sirop d’érable|moins quarante/i,
    isTrue: ({ privateLife: { abroadUntil } }) => abroadUntil !== null,
    except: ['montreal'],
  },
  {
    words: /ton responsable|ta direction|ton équipe|fiche de paie|en réunion/i,
    isTrue: ({ workStatus }) => workStatus === 'employee',
    // Un petit boulot d'étudiant a lui aussi un responsable.
    except: ['exams'],
  },
  {
    words: /tes tarifs|ton devis/i,
    isTrue: ({ workStatus }) => workStatus === 'freelance',
  },
  {
    words:
      /ta comptabilité|chiffre d’affaires|stagiaire|ton site est|tes étagères|vendre tes produits|boutique en ligne garde|le dernier devis/i,
    isTrue: ({ businesses }) => businesses.length > 0,
  },
  {
    words: /onglets|un défi circule|tes bocaux|ton budget, lui|vingt-cinq kilos|dos d’un cahier/i,
    isTrue: ({ privateLife: { lifestyleId } }) => lifestyleId === 'frugal',
  },
  {
    words: /carte noire|le sommelier|sérénité fiscale|confettis|une villa/i,
    isTrue: ({ privateLife: { lifestyleId } }) => ['comfortable', 'lavish'].includes(lifestyleId),
  },
];

/** Ce que le joueur lit avant de répondre : la carte et ses choix possibles. */
export const getVisibleTexts = (
  { title, description }: Story,
  choices: EventChoice[],
): string[] => [title, description, ...choices.map(({ label }) => label)];

const getTexts = (text: string, effects: EventEffect[]): string[] => [
  text,
  ...effects.flatMap(({ memory }) => memory ?? []),
];

// ---------------------------------------------------------------------------
// Effets
// ---------------------------------------------------------------------------

const LOVE_STEPS: Record<LoveStatus, LoveStatus[]> = {
  single: ['dating'],
  dating: ['cohabiting', 'single'],
  cohabiting: ['married', 'single'],
  married: ['single'],
};

/** Ce qu'une issue change d'impossible, ou sans prévenir ; null si tout est clair. */
function findImpossibleEffect(
  { love, home, car, hasDog, expectsChild, father, abroadMonths, buyOut }: LifeEffect,
  texts: string[],
  state: GameState,
): string | null {
  const { privateLife, month } = state;
  const { purchase } = privateLife.home;
  const says = (words: RegExp) => texts.some((text) => words.test(text));
  const isLeaseRunning = privateLife.car?.lease ? privateLife.car.lease.lastMonth > month : false;
  const next = home ? findHome(home.id) : homeOf(state);
  const arrivals =
    (love === 'cohabiting' ? 1 : 0) +
    (expectsChild ? 1 : 0) +
    (father === 'hosted' ? 1 : 0) -
    (love === 'single' && isCouple(state) ? 1 : 0);
  const people = countPeople(state) + arrivals;

  if (love && !LOVE_STEPS[privateLife.love].includes(love)) {
    return `passe de ${privateLife.love} à ${love}`;
  }
  if (love === 'single' && purchase && purchase.share < 1 && !buyOut && !says(/vend/i)) {
    return 'perd sa moitié du logement sans le dire';
  }
  if (buyOut && (purchase?.share ?? 1) === 1) return 'rachète un logement qui est déjà le sien';
  if (home && purchase && !says(/vend/i)) return 'vend le logement du joueur sans le dire';
  if (home?.id === privateLife.home.homeId && !purchase && !home.orBigger) {
    return 'déménage au même endroit';
  }
  if (people > next.capacity && !home?.orBigger) return `${people} personnes dans « ${next.name} »`;
  if (home && next.tenure !== 'tenant' && people > 1) return `une famille en ${next.tenure}`;
  if (hasDog !== undefined && hasDog === (privateLife.dogSince !== null)) return 'chien déjà là';
  if (hasDog && homeOf(state).tenure !== 'tenant') return 'un chien là où il est interdit';
  if (expectsChild && privateLife.expectedBirth !== null) return 'attend deux enfants à la fois';
  if (expectsChild && privateLife.children.length >= family.maxChildren) return 'trop d’enfants';
  if (car && isLeaseRunning) return 'change de voiture en pleine location';
  if (car === null && (!privateLife.car || next.needsCar)) return 'rend une voiture indispensable';
  if (next.needsCar && !privateLife.car && !car) return 'part au vert sans voiture';
  if (father === 'gone' && !['helped', 'hosted'].includes(privateLife.father)) {
    return 'un deuil sans prévenir';
  }
  if (father && father !== 'gone' && privateLife.father !== 'well') return 'une deuxième chute';
  if (abroadMonths && privateLife.partner !== null) return 'part sans la personne aimée';
  if (abroadMonths && !isFreeToGo(state)) return 'part sans sa famille';
  return null;
}

/** Tout ce qu'une histoire et ses choix racontent ou changent de faux dans une situation. */
export function findFalseStories(
  event: Story,
  choices: EventChoice[],
  state: GameState,
): string[] {
  const check = (text: string, effects: EventEffect[] = []) =>
    CLAIMS.filter(
      ({ words, isTrue, about, except = [] }) =>
        words.test(text) &&
        !isTrue(state) &&
        !except.includes(event.id) &&
        !effects.some(({ life }) => about && life?.[about] !== undefined),
    ).map(({ words }) => `${event.id} : « ${text} » ${words}`);
  return [
    ...getVisibleTexts(event, choices).flatMap((text) => check(text)),
    ...choices.flatMap(({ id, label, outcomes }) =>
      outcomes.flatMap(({ text, effects }) => {
        const texts = getTexts(text, effects);
        const impossible = effects.flatMap(({ life, delayMonths }) =>
          life && !delayMonths
            ? (findImpossibleEffect(life, [label, ...texts], state) ?? [])
            : [],
        );
        return [
          ...texts.flatMap((line) => check(line, effects)),
          ...impossible.map((problem) => `${event.id}/${id} ${problem}`),
        ];
      }),
    ),
  ];
}
