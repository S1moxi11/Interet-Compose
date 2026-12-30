import { nameHotel } from '../../core/common';
import { GAME_DATA } from '../../core/gameData';
import {
  getDeadMonths,
  getDestination,
  isUnderConstruction,
  type HotelContext,
} from '../../core/hotel';
import {
  canSellToReassure,
  getBankConcern,
  getDebtShare,
  getForcedSales,
  getGroupOverdraftLimit,
  getMaxDebtShare,
  getRecessionContext,
  getRequiredContribution,
  hasFailed,
} from '../../core/hotelGroup';
import type { Hotel, HotelBuilding, HotelGroup, HotelStars, HotelWork } from '../../types';
import {
  formatPercent,
  formatRooms,
  formatShortEuros,
  formatShortMonthName,
  formatWholePercent,
} from '../format';
import { getCategoryName, getDestinationName, listNames } from '../journalText';

const { amenities, styles } = GAME_DATA.hotels;

/** Hausse des taux montrée au joueur avant qu'il ne signe : elle peut arriver en deux ou trois ans. */
export const RATE_SHOCK = 0.02;

export const getAmenityName = (amenityId: string): string =>
  amenities.find(({ id }) => id === amenityId)?.name ?? '';

export const getStyleName = (styleId: string): string =>
  styles.find(({ id }) => id === styleId)?.name ?? '';

/** « 3 étoiles · Annecy ». */
export const describePlace = ({
  stars,
  destinationId,
}: Pick<HotelBuilding, 'stars' | 'destinationId'>): string =>
  `${getCategoryName(stars)} · ${getDestinationName(destinationId)}`;

/** État des lieux en un mot, d'après sa valeur entre 0 et 1. */
export function describeCondition(condition: number): string {
  if (condition >= 0.9) return 'Comme neuf';
  if (condition >= 0.7) return 'Bon état';
  if (condition >= 0.5) return 'Correct';
  return condition >= 0.3 ? 'Fatigué' : 'À refaire';
}

/** En dessous, les clients se plaignent : le jeu le signale. */
export const isWornOut = ({ condition }: Pick<HotelBuilding, 'condition'>): boolean =>
  condition < 0.4;

/** Nom d'un chantier. `stars` : catégorie de l'hôtel avant les travaux. */
export function describeWork(work: HotelWork, { stars }: Pick<HotelBuilding, 'stars'>): string {
  switch (work.kind) {
    case 'renovation':
      return work.isPhased ? 'Rénovation par étages' : 'Rénovation';
    case 'upgrade':
      return `Passage en ${getCategoryName((stars + 1) as HotelStars)}`;
    case 'extension':
      return `Agrandissement de ${formatRooms(work.rooms)}`;
    case 'amenity':
      return `Installation\u00a0: ${getAmenityName(work.amenityId)}`;
    case 'construction':
      return 'Construction';
  }
}

/** Annonce les travaux finis ce mois-ci, regroupés quand il y en a plusieurs. */
export function describeFinishedWorks(finished: { hotel: Hotel; work: HotelWork }[]): {
  title: string;
  text: string;
} {
  const hotels = finished.map(({ hotel }) => hotel);
  const [{ hotel, work }] = finished;
  return {
    title:
      finished.length === 1
        ? nameHotel('Travaux terminés à {hotel}', hotels)
        : `Travaux terminés dans ${finished.length} hôtels`,
    text: `${finished.length === 1 ? describeWork(work, hotel) : listNames(hotels)}. Les clients vont vite s’en apercevoir.`,
  };
}

/** Ce qui occupe un hôtel en dehors de ses clients ; null s'il tourne normalement. */
export function describeStatus(hotel: Hotel, month: number): string | null {
  const { project, policies } = hotel;
  if (isUnderConstruction(hotel) && project) {
    return `Ouvre dans ${project.monthsLeft} mois`;
  }
  if (project) {
    return project.closedShare === 1
      ? `Fermé pour travaux, encore ${project.monthsLeft} mois`
      : `En travaux, encore ${project.monthsLeft} mois`;
  }
  const isOffSeason = getDeadMonths(getDestination(GAME_DATA.hotels, hotel)).includes(month % 12);
  if (policies.isClosedOffSeason && isOffSeason) {
    return 'Fermé hors saison';
  }
  return isWornOut(hotel) ? 'À rénover' : null;
}

/** Regroupe les mois qui se suivent, même d'une année à l'autre : « nov. à févr. ». */
export function describeMonths(calendarMonths: number[]): string {
  if (calendarMonths.length === 12) {
    return 'toute l’année';
  }
  const includes = (month: number) => calendarMonths.includes((month + 12) % 12);
  return calendarMonths
    .filter((month) => !includes(month - 1))
    .map((first) => {
      let last = first;
      while (includes(last + 1)) last += 1;
      const [from, to] = [first, last % 12].map(formatShortMonthName);
      if (first === last) return from;
      return last === first + 1 ? `${from}, ${to}` : `${from} à ${to}`;
    })
    .join(', ');
}

/** Conjoncture du tourisme : 1 = normale. */
export function describeTourism(
  tourismIndex: number,
): 'Porteuse' | 'Normale' | 'En baisse' | 'En crise' {
  if (tourismIndex >= 0.99) return 'Porteuse';
  if (tourismIndex >= 0.93) return 'Normale';
  return tourismIndex >= 0.85 ? 'En baisse' : 'En crise';
}

/** Mode d'une destination, en part de demande : 0.1 = 10 % de clients en plus. */
export function describeTrend(trend: number): string {
  if (trend >= 0.08) return 'Très en vue';
  if (trend >= 0.03) return 'En vogue';
  if (trend > -0.03) return 'Stable';
  return trend > -0.08 ? 'Un peu délaissée' : 'Passée de mode';
}

/** Taux du marché comparé à une année ordinaire, et ce qu'il change pour le joueur. */
export function describeMarketRate({ data, marketRate }: HotelContext): string {
  const gap = marketRate - data.rules.loan.marketRate;
  if (gap >= 0.01) {
    return 'Plus haut que d’habitude\u00a0: tes mensualités pèsent plus, et les hôtels valent moins.';
  }
  return gap <= -0.01
    ? 'Plus bas que d’habitude\u00a0: tes mensualités s’allègent, et les hôtels valent plus.'
    : 'Proche de la moyenne.';
}

/** Poids de la dette d'un groupe, et ce qu'il deviendrait au creux d'une récession. */
export function describeDebt(
  group: HotelGroup,
  context: HotelContext,
): { share: number; text: string; isRisky: boolean } {
  const share = getDebtShare(group, context);
  const recessionShare = getDebtShare(group, getRecessionContext(context));
  const maxShare = getMaxDebtShare(context);
  const limit = formatWholePercent(maxShare);
  if (share === 0) {
    return { share, text: 'La trésorerie suffirait à tout rembourser.', isRisky: false };
  }
  if (share > maxShare) {
    return { share, text: `C’est plus que les ${limit} acceptés par la banque.`, isRisky: true };
  }
  const recession = `Une récession la porterait à ${formatWholePercent(recessionShare)}`;
  return recessionShare > maxShare
    ? { share, text: `${recession}, et la banque réagit dès ${limit}.`, isRisky: true }
    : { share, text: `${recession}, sous la limite de ${limit} de la banque.`, isRisky: false };
}

/** Avertissement de la banque : ce qu'elle fera si rien ne change. null si elle a confiance. */
export function describeBankWarning(
  group: HotelGroup,
  context: HotelContext,
): { title: string; text: string } | null {
  const { overdraftAnnualRate, bankPatienceMonths, forcedSaleDiscount } = context.data.rules;
  const limit = formatShortEuros(getGroupOverdraftLimit(group, context));
  const concern = getBankConcern(group, context);
  if (!concern) {
    return group.cash < 0
      ? {
          title: 'Le groupe est à découvert',
          text: `La banque facture ${formatPercent(overdraftAnnualRate)} d’intérêts par an et accepte jusqu’à ${limit} de découvert. Au-delà, elle finira par vendre un hôtel.`,
        }
      : null;
  }

  const monthsLeft = Math.max(1, bankPatienceMonths - group.monthsOverLimit);
  const delay = monthsLeft === 1 ? 'le mois prochain' : `dans ${monthsLeft} mois`;
  const discount = formatWholePercent(forcedSaleDiscount);
  const { sales, after } = getForcedSales(group, context);
  // D'ici plusieurs mois, son choix peut encore changer : elle ne nomme l'hôtel que le dernier.
  const target =
    monthsLeft === 1 || group.hotels.length === 1 ? '{hotel}' : 'un de tes hôtels';
  const threat =
    sales.length > 1
      ? `elle vendra tous tes hôtels ${delay}, ${discount} sous leur prix.`
      : nameHotel(
          `elle vendra ${target} ${delay}, ${discount} sous son prix.`,
          sales.map(({ hotel }) => hotel),
        );
  const ending = hasFailed(after) ? ' Ce serait la fin du groupe.' : '';
  const amount = formatShortEuros(Math.ceil(getRequiredContribution(group, context)));
  const advice = canSellToReassure(group, context)
    ? `Apporte ${amount}, ou vends un hôtel toi-même.`
    : `Seul un apport de ${amount} la rassurerait.`;
  return concern === 'debt'
    ? {
        title: 'La banque s’inquiète de ta dette',
        text: `Elle atteint ${formatWholePercent(getDebtShare(group, context))} de la valeur de tes hôtels, et la banque n’en accepte que ${formatWholePercent(getMaxDebtShare(context))}. Si rien ne change, ${threat}${ending} ${advice}`,
      }
    : {
        title: 'La banque perd patience',
        text: `Le découvert dépasse les ${limit} autorisés. Si rien ne change, ${threat}${ending} ${advice}`,
      };
}
