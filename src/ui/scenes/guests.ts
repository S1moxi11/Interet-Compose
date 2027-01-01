import { getAge } from '../../core/common';
import { GAME_DATA } from '../../core/gameData';
import { getChildAge } from '../../core/privateLife';
import type { GameState, Mood } from '../../types';
import { getChildLook, getFatherLook, getPartnerLook, type Look } from '../character/relatives';

/** Personne d'une scène, avec sa taille par rapport à un adulte. */
export interface Guest {
  look: Look;
  size: number;
}

/** Visage des autres : ils partagent la joie du joueur, et s'inquiètent un peu avec lui. */
export const GUEST_MOODS: Record<Mood, Mood> = {
  joyful: 'joyful',
  serene: 'serene',
  thoughtful: 'serene',
  stressed: 'thoughtful',
  shocked: 'stressed',
};

/** Taille selon l'âge : un tout-petit arrive à la taille d'un adulte, un ado presque à ses yeux. */
const HEIGHTS: [untilAge: number, size: number][] = [
  [3, 0.56],
  [7, 0.66],
  [11, 0.76],
  [14, 0.85],
  [18, 0.95],
];

export const getHeight = (age: number): number =>
  HEIGHTS.find(([untilAge]) => age < untilAge)?.[1] ?? 1;

/** Avant cet âge, un nourrisson est dans son berceau : c'est l'autre parent qui apparaît. */
export const STANDING_AGE = 1;

/**
 * Personne concernée par une carte : un proche du joueur, tel qu'il est dans la partie, ou un rôle
 * de `scenes.json`. null si le joueur n'a pas, ou pas encore, ce proche dans sa vie.
 */
export function getGuest(
  guestId: string | undefined,
  game: GameState,
  partner: string | null = game.privateLife.partner,
): Guest | null {
  const { month, startAge, character, privateLife, pendingEventChild } = game;
  const playerAge = getAge(month, startAge);
  const parent = character.appearance;
  const couple = partner ? { look: getPartnerLook(partner, playerAge), size: 1 } : null;
  switch (guestId) {
    case undefined:
      return null;
    case 'partner':
      return couple;
    case 'father':
      return { look: getFatherLook(playerAge, parent), size: 1 };
    case 'child': {
      const child =
        privateLife.children.find(({ firstName }) => firstName === pendingEventChild) ??
        privateLife.children.at(-1);
      if (!child) {
        return null;
      }
      const age = getChildAge(child, month);
      if (age < STANDING_AGE) {
        return couple;
      }
      return { look: getChildLook(child.firstName, age, parent), size: getHeight(age) };
    }
    default: {
      const role = GAME_DATA.scenes.guests[guestId];
      return role ? { look: { age: playerAge, ...role }, size: getHeight(role.age ?? playerAge) } : null;
    }
  }
}
