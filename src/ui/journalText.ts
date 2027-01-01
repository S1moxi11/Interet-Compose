import { nameHotel } from '../core/common';
import { getLifeGoal } from '../core/engine';
import { MATURE_PEA_TAX_RATE } from '../core/finance';
import { GAME_DATA } from '../core/gameData';
import type { AssetDefinition, HotelStars, JournalEntry, Player } from '../types';
import {
  formatDuration,
  formatEuros,
  formatPercent,
  formatRooms,
  formatShortEuros,
} from './format';

export interface JournalText {
  title: string;
  detail?: string;
  tone: 'neutral' | 'good' | 'bad';
}

const findAsset = (assetId: string): AssetDefinition | undefined =>
  GAME_DATA.assets.find(({ id }) => id === assetId);

/** Ce que rend possible un niveau : placements, puis villes et catégories d'hôtels. */
export function listUnlockedNames(level: number): string {
  const { rules, categories, destinations } = GAME_DATA.hotels;
  const isNew = ({ unlockLevel }: { unlockLevel: number }) => unlockLevel === level;
  const assets = GAME_DATA.assets.filter(isNew);
  // Un nouveau placement suffit à présenter un niveau : ses villes se découvrent avec lui.
  const names =
    assets.length > 0
      ? assets.map(({ name }) => name)
      : [...destinations.filter(isNew), ...categories.filter(isNew)].map(({ name }) => name);
  if (rules.construction.unlockLevel === level) names.push('construction d’hôtels');
  if (rules.headquartersLevel === level) names.push('équipe de direction');
  return names.join(', ');
}

export const getCategoryName = (stars: HotelStars): string =>
  GAME_DATA.hotels.categories.find((category) => category.stars === stars)?.name ?? '';

export const getDestinationName = (destinationId: string): string =>
  GAME_DATA.hotels.destinations.find(({ id }) => id === destinationId)?.name ?? '';

const getHomeName = (homeId: string): string =>
  GAME_DATA.privateLife.homes.find(({ id }) => id === homeId)?.name ?? '';

const getCarName = (carId: string): string =>
  GAME_DATA.privateLife.cars.find(({ id }) => id === carId)?.name ?? '';

/** Moments qui arrivent d'eux-mêmes à la fin d'un mois, sans décision du joueur. */
export const isNews = (entry: JournalEntry): boolean => {
  switch (entry.kind) {
    case 'consequence':
    case 'birth':
    case 'level-up':
    case 'goal-reached':
    case 'milestone':
    case 'tipping-point':
    case 'pea-matured':
    case 'hotel-upgraded':
    case 'laurels':
    case 'group-rank':
    case 'group-failed':
      return true;
    case 'hotel-opened':
      return entry.isNew;
    case 'hotel-sold':
      return entry.isForced;
    default:
      return false;
  }
};

/** Raconte un moment du journal. */
export function describeEntry(entry: JournalEntry, player: Player | null): JournalText {
  switch (entry.kind) {
    case 'start': {
      const profile = GAME_DATA.profiles.find(({ id }) => id === player?.profileId);
      const goal = getLifeGoal(player);
      return {
        title: player ? `${player.firstName} se lance` : 'Le début de l’histoire',
        detail: [
          profile && `${profile.name}, ${formatEuros(entry.cash)} en poche.`,
          goal && `Objectif\u00a0: ${goal.name}.`,
        ]
          .filter(Boolean)
          .join(' '),
        tone: 'neutral',
      };
    }
    case 'choice':
    case 'consequence':
      return { title: entry.text, tone: 'neutral' };
    case 'level-up':
      return {
        title: `Niveau ${entry.level} débloqué`,
        detail: `À ta portée\u00a0: ${listUnlockedNames(entry.level)}.`,
        tone: 'neutral',
      };
    case 'crash':
      return { title: 'Krach en bourse', detail: 'Les marchés s’effondrent.', tone: 'bad' };
    case 'purchase':
      return describePurchase(entry);
    case 'sale':
      return {
        title: describeSale(entry.assetId),
        ...describeGain(entry.gain, 'frais et impôt déduits'),
      };
    case 'pea-opened':
      return {
        title: 'Tu ouvres un PEA',
        detail: 'Ses cinq ans commencent aujourd’hui.',
        tone: 'neutral',
      };
    case 'pea-matured':
      return {
        title: 'Ton PEA a cinq ans',
        detail: `Tu peux en retirer de l’argent, et ses gains ne paient plus que ${formatPercent(MATURE_PEA_TAX_RATE)}.`,
        tone: 'good',
      };
    case 'job-quit':
      return {
        title: 'Tu quittes ton travail',
        detail: 'Ton entreprise devient ton métier.',
        tone: 'neutral',
      };
    case 'birth':
      return {
        title: `Bienvenue à ${entry.child}`,
        detail: 'Ton foyer compte une personne de plus.',
        tone: 'good',
      };
    case 'moved':
      return { title: 'Tu changes de logement', detail: `${getHomeName(entry.homeId)}.`, tone: 'neutral' };
    case 'car':
      return {
        title: entry.isLeased ? 'Tu loues une voiture' : 'Tu achètes une voiture',
        detail: `${getCarName(entry.carId)}.`,
        tone: 'neutral',
      };
    case 'retirement':
      return {
        title: 'Ton bilan de retraite',
        detail: `${formatShortEuros(entry.netWorth)} de patrimoine. ${
          entry.passiveNetWorth < 0
            ? 'Un livret et un ETF n’auraient pas suffi à payer ta vie.'
            : `Un livret et un ETF en auraient donné ${formatShortEuros(entry.passiveNetWorth)}.`
        }`,
        tone: entry.netWorth >= entry.passiveNetWorth ? 'good' : 'neutral',
      };
    case 'business-failed':
      return {
        title: 'Ton entreprise ferme',
        detail: `Les ${formatEuros(entry.loss)} investis au départ sont perdus.`,
        tone: 'bad',
      };
    case 'group-founded':
      return {
        title: `Tu fondes ${entry.name}`,
        detail: 'Un groupe hôtelier, encore sans hôtel. Tout commence.',
        tone: 'neutral',
      };
    case 'hotel-opened':
      return describeOpening(entry);
    case 'hotel-upgraded':
      return {
        title:
          entry.stars === 6
            ? `${entry.hotelName} devient un palace`
            : `${entry.hotelName} obtient sa ${entry.stars}ᵉ étoile`,
        tone: 'good',
      };
    case 'laurels':
      return describeLaurels(entry);
    case 'hotel-sold': {
      const result = describeGain(entry.gain, 'frais compris');
      return entry.isForced
        ? {
            title: nameHotel('La banque vend {hotel}', [{ name: entry.hotelName }]),
            detail: `${result.detail} Le groupe a dépassé trop longtemps les limites de la banque.`,
            tone: 'bad',
          }
        : { title: nameHotel('Tu vends {hotel}', [{ name: entry.hotelName }]), ...result };
    }
    case 'group-rank':
      return {
        title:
          entry.rank === 1
            ? 'Premier groupe hôtelier du classement'
            : `${entry.rank}ᵉ groupe hôtelier du classement`,
        detail: 'Un concurrent de plus derrière toi.',
        tone: 'good',
      };
    case 'group-failed':
      return {
        title: `La banque liquide ${entry.name}`,
        detail:
          entry.loss > 0
            ? `Les ${formatShortEuros(entry.loss)} que tu y avais laissés sont perdus, et ton moral en prend un coup. Tes biens personnels, eux, ne sont pas touchés.`
            : 'Ton moral en prend un coup, mais tes biens personnels ne sont pas touchés.',
        tone: 'bad',
      };
    case 'goal-reached':
      return {
        title: `Objectif atteint\u00a0: ${GAME_DATA.goals.find(({ id }) => id === entry.goalId)?.name ?? ''}`,
        detail: 'Tu y es. La suite t’appartient.',
        tone: 'good',
      };
    case 'milestone':
      return describeMilestone(entry);
    case 'tipping-point':
      return {
        title: 'Tes gains dépassent ton épargne',
        detail: `Tes placements ont gagné ${formatShortEuros(entry.gained)}, plus que les ${formatShortEuros(entry.saved)} venus de toi, capital de départ compris. C’est la force des intérêts composés.`,
        tone: 'good',
      };
    case 'bankruptcy':
      return { title: 'Faillite', detail: 'Il ne reste plus rien à vendre.', tone: 'bad' };
  }
}

/** Étape après étape, la même somme demande moins de temps et moins d'épargne. */
function describeMilestone({
  amount,
  previous,
  months,
  gained,
  firstMonths,
}: JournalEntry & { kind: 'milestone' }): JournalText {
  const pace =
    months !== null &&
    (previous === 0
      ? `Atteints en ${formatDuration(months)}`
      : `${formatShortEuros(amount - previous)} de plus en ${formatDuration(months)}`);
  const share =
    gained !== null && gained >= 1
      ? `, dont ${formatShortEuros(gained)} gagnés par tes placements`
      : '';
  return {
    title: `${formatShortEuros(amount)} de patrimoine`,
    detail: [
      pace ? `${pace}${share}.` : 'Tu n’avais encore jamais possédé autant.',
      firstMonths !== null &&
        `Au début, la même somme t’avait pris ${formatDuration(firstMonths)}.`,
    ]
      .filter(Boolean)
      .join(' '),
    tone: 'good',
  };
}

const describeGain = (gain: number, deductions: string): Pick<JournalText, 'detail' | 'tone'> =>
  gain >= 0
    ? { detail: `${formatShortEuros(gain)} de gain, ${deductions}.`, tone: 'good' }
    : { detail: `${formatShortEuros(-gain)} de perte, frais compris.`, tone: 'bad' };

function describeOpening(entry: JournalEntry & { kind: 'hotel-opened' }): JournalText {
  const place = `${getCategoryName(entry.stars)} à ${getDestinationName(entry.destinationId)}, ${formatRooms(entry.rooms)}`;
  const amount = formatShortEuros(entry.amount);
  return entry.isNew
    ? {
        title: `${entry.hotelName} ouvre ses portes`,
        detail: `${place}. Construit pour ${amount}.`,
        tone: 'good',
      }
    : {
        title: nameHotel('Tu achètes {hotel}', [{ name: entry.hotelName }]),
        detail: `${place}. ${amount}.`,
        tone: 'neutral',
      };
}

/** Au-delà, une liste de noms devient illisible. */
const LISTED_NAMES = 3;

function describeLaurels({ hotels, isGain }: JournalEntry & { kind: 'laurels' }): JournalText {
  const verb = isGain ? 'distingue' : 'déclasse';
  const tone = isGain ? 'good' : 'bad';
  if (hotels.length === 1) {
    const [{ laurels }] = hotels;
    return {
      title: nameHotel(`Le guide ${verb} {hotel}`, hotels),
      detail:
        laurels === 0 ? 'Plus aucun laurier.' : `${laurels} laurier${laurels > 1 ? 's' : ''} sur 3.`,
      tone,
    };
  }
  return {
    title: `Le guide ${verb} ${hotels.length} de tes hôtels`,
    detail: `${listNames(hotels)}.`,
    tone,
  };
}

/** Plusieurs hôtels en une phrase : « Anemos, Le Ponton, L’Horloge et 2 autres ». */
export function listNames(hotels: { name: string }[]): string {
  const names = hotels.slice(0, LISTED_NAMES).map(({ name }) => name);
  const others = hotels.length - names.length;
  const last = others > 0 ? `${others} autre${others > 1 ? 's' : ''}` : names.pop();
  return `${names.join(', ')} et ${last}`;
}

function describePurchase(entry: JournalEntry & { kind: 'purchase' }): JournalText {
  const asset = findAsset(entry.assetId);
  const amount = formatEuros(entry.amount);
  switch (asset?.kind) {
    case 'realEstate':
    case 'home':
      return {
        title: asset.kind === 'home' ? 'Tu achètes ton logement' : 'Tu achètes un logement',
        detail:
          entry.borrowed > 0
            ? `${asset.name}, ${amount} dont ${formatEuros(entry.borrowed)} à crédit.`
            : `${asset.name}, ${amount} payés comptant.`,
        tone: 'neutral',
      };
    case 'business':
      return { title: 'Tu crées ton entreprise', detail: `${amount} investis.`, tone: 'neutral' };
    default:
      return {
        title: `Tu investis\u00a0: ${asset?.name ?? 'placement'}`,
        detail: `${amount} placés.`,
        tone: 'neutral',
      };
  }
}

function describeSale(assetId: string): string {
  const asset = findAsset(assetId);
  switch (asset?.kind) {
    case 'realEstate':
      return 'Tu vends un logement';
    case 'home':
      return 'Tu vends ton logement';
    case 'business':
      return 'Tu vends ton entreprise';
    default:
      return `Tu vends\u00a0: ${asset?.name ?? 'placement'}`;
  }
}

/** Regroupe le journal par année, du plus récent au plus ancien. */
export function groupByYear(
  journal: JournalEntry[],
  getYear: (month: number) => number,
): { year: number; entries: JournalEntry[] }[] {
  const groups: { year: number; entries: JournalEntry[] }[] = [];
  for (const entry of [...journal].reverse()) {
    const year = getYear(entry.month);
    const last = groups.at(-1);
    if (last?.year === year) {
      last.entries.push(entry);
    } else {
      groups.push({ year, entries: [entry] });
    }
  }
  return groups;
}
