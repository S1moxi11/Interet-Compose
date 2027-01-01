import { GAME_DATA } from '../../core/gameData';
import { getChildAge, getTenure } from '../../core/privateLife';
import type { Child, GameState, LoveStatus, PrivateLife } from '../../types';
import { formatShortDate, getYear } from '../format';

// Phrases de la fiche « Vie privée », sans jamais supposer le genre du joueur ou de ses proches.

const LOVE_TEXTS: Record<LoveStatus, (partner: string) => string> = {
  single: () => 'Célibataire',
  dating: (partner) => `En couple avec ${partner}`,
  cohabiting: (partner) => `Vie à deux avec ${partner}`,
  married: (partner) => `Alliance au doigt avec ${partner}`,
};

export const describeLove = ({ love, partner }: PrivateLife): string =>
  LOVE_TEXTS[love](partner ?? 'quelqu’un');

const getHomeName = (homeId: string): string =>
  GAME_DATA.privateLife.homes.find(({ id }) => id === homeId)?.name ?? '';

/** « Trois-pièces, en location », « Studio, à toi », « Colocation ». */
export function describeHome(game: Pick<GameState, 'privateLife'>): string {
  const { home, abroadUntil } = game.privateLife;
  const name = getHomeName(home.homeId);
  if (abroadUntil !== null) {
    return `À Montréal jusqu’en ${formatShortDate(abroadUntil)}`;
  }
  if (home.purchase) {
    return home.purchase.share < 1 ? `${name}, à vous deux` : `${name}, à toi`;
  }
  return getTenure(game) === 'tenant' ? `${name}, en location` : name;
}

export function describeCar({ privateLife: { car } }: Pick<GameState, 'privateLife'>): string {
  if (!car) {
    return 'Sans voiture';
  }
  const model = GAME_DATA.privateLife.cars.find(({ id }) => id === car.carId);
  return car.lease ? `${model?.name}, en location` : `${model?.name}, à toi`;
}

export const describeLifestyle = ({ privateLife }: Pick<GameState, 'privateLife'>): string =>
  GAME_DATA.privateLife.lifestyles.find(({ id }) => id === privateLife.lifestyleId)?.name ?? '';

/** « 7 ans », « 1 an », « 5 mois » pour les tout-petits. */
export function describeChildAge(child: Child, month: number): string {
  const age = getChildAge(child, month);
  if (age < 1) {
    return month === child.birthMonth ? 'premier mois' : `${month - child.birthMonth} mois`;
  }
  return age === 1 ? '1 an' : `${age} ans`;
}

/** Ce que le joueur doit savoir de son foyer, en une phrase. */
export function describeHousehold({ privateLife, month }: GameState): string {
  const { love, loveSince, partner, expectedBirth } = privateLife;
  if (expectedBirth !== null) {
    return `Un enfant arrive en ${formatShortDate(expectedBirth)}. Tout le monde retient son souffle.`;
  }
  if (love === 'single' || !partner) {
    return 'Personne à prévenir quand tu rentres tard. C’est une liberté, parfois un silence.';
  }
  return month - loveSince < 12
    ? `Toi et ${partner}, c’est tout récent.`
    : `Toi et ${partner}, depuis ${getYear(loveSince)}.`;
}
