import type {
  ActionError,
  ActionFailure,
  ActionResult,
  GameState,
  JournalEvent,
} from '../types';
import type { RandomGenerator } from './market';

export const sum = (values: number[]): number =>
  values.reduce((total, value) => total + value, 0);

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const clampMorale = (morale: number): number => clamp(morale, 0, 100);

/** Âge en années révolues : la partie commence le jour de l'anniversaire. */
export const getAge = (month: number, startAge: number): number =>
  startAge + Math.floor(month / 12);

/** Salaire que le joueur trouverait ailleurs, aux prix du moment. */
export const getMarketSalary = ({ marketSalary, market }: GameState): number =>
  marketSalary * market.priceLevel;

/** Écart avec le marché : 0.05 = le marché paie 5 % de plus que le salaire du joueur. */
export const getMarketGap = (state: GameState): number =>
  state.baseSalary > 0 ? getMarketSalary(state) / state.baseSalary - 1 : 0;

export const isPositiveAmount = (amount: number): boolean => Number.isFinite(amount) && amount > 0;

/** Élément des données du jeu ; son absence serait une erreur de données. */
export function requireById<T extends { id: string }>(items: T[], id: string): T {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) {
    throw new Error(`Unknown game data: ${id}`);
  }
  return item;
}

export function pickWeighted<T>(
  items: T[],
  getWeight: (item: T) => number,
  random: RandomGenerator,
): T {
  let draw = random.next() * sum(items.map(getWeight));
  for (const item of items) {
    draw -= getWeight(item);
    if (draw < 0) {
      return item;
    }
  }
  return items[items.length - 1];
}

export const fail = (error: ActionError): ActionFailure => ({ ok: false, error });
export const succeed = (state: GameState): ActionResult => ({ ok: true, state });

/** Ajoute un moment marquant au journal, daté du mois en cours. */
export const remember = (state: GameState, event: JournalEvent): GameState => ({
  ...state,
  journal: [...state.journal, { month: state.month, ...event }],
});

/** Vrai si le mois en cours a déjà laissé une trace dans le journal. */
export const hasFreshMemory = ({ journal, month }: GameState): boolean =>
  journal.at(-1)?.month === month;

/** Texte saisi par le joueur : sans espaces superflus ni excès de longueur ; vide si inutilisable. */
export const normalizeName = (input: string, maxLength: number): string =>
  input.replace(/\s+/g, ' ').trim().slice(0, maxLength).trim();

/** Articles qui se contractent avec « à » et « de ». */
const CONTRACTIONS: Record<string, Record<string, string>> = {
  à: { le: 'au', les: 'aux', au: 'au', aux: 'aux' },
  de: { le: 'du', les: 'des' },
};

/** Nom d'un hôtel au milieu d'une phrase, après « à », « de » ou un verbe. */
function introduceName(name: string, preposition = ''): string {
  const [first, ...others] = name.split(' ');
  const contraction = CONTRACTIONS[preposition]?.[first.toLowerCase()];
  if (contraction && others.length > 0) {
    return `${contraction} ${others.join(' ')}`;
  }
  if (/^h[oô]tel$/i.test(first)) {
    return `${preposition} l’${name}`.trim();
  }
  return preposition === 'de' && /^[aeiouyàâéèêëîïôöù]/i.test(name)
    ? `d’${name}`
    : `${preposition} ${name}`.trim();
}

/**
 * Remplace {hotel} par le nom de l'hôtel dans une phrase : « au Quai Rambert »,
 * « de l’Hôtel Canut », « d’Anemos ».
 */
export const nameHotel = (text: string, [hotel]: { name: string }[]): string =>
  hotel
    ? text.replace(/(?:(?<!\p{L})(à|de) )?\{hotel\}/giu, (_, preposition, offset) => {
        if (offset === 0 && !preposition) {
          return hotel.name;
        }
        const words = introduceName(hotel.name, preposition?.toLowerCase());
        return preposition === 'À' ? `${words[0].toUpperCase()}${words.slice(1)}` : words;
      })
    : text;

/** Remplace {partner} et {child} par leurs prénoms, quand on les connaît. */
export const namePeople = (
  text: string,
  { partner, child }: { partner?: string | null; child?: string | null },
): string =>
  text.replace(/\{(partner|child)\}/g, (token, person) =>
    (person === 'partner' ? partner : child) ?? token,
  );
