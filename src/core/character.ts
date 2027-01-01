import type {
  Appearance,
  Character,
  CharacterData,
  GameData,
  StyleTier,
  TraitOption,
  WardrobeItem,
  WardrobeSlot,
} from '../types';
import { clamp, requireById } from './common';
import { GAME_DATA } from './gameData';

// Personnage du joueur : ses traits, fixés une fois pour toutes, et ce qu'il porte.

export const MAX_STYLE: StyleTier = 4;
/** Il faut au moins autant d'accessoires plus chics que la tenue pour qu'ils la relèvent. */
const FINISHING_TOUCHES = 2;

/** Liste de character.json où se choisit chaque trait. */
const TRAIT_LISTS: Record<keyof Appearance, Exclude<keyof CharacterData, 'greying'>> = {
  silhouetteId: 'silhouettes',
  skinId: 'skins',
  hairStyleId: 'hairStyles',
  hairColorId: 'hairColors',
  eyeColorId: 'eyeColors',
  beardId: 'beards',
  glassesId: 'glasses',
};

export const TRAITS = Object.keys(TRAIT_LISTS) as (keyof Appearance)[];

export const getTraitOptions = (
  trait: keyof Appearance,
  data: GameData = GAME_DATA,
): TraitOption[] => data.character[TRAIT_LISTS[trait]];

/** Vrai si chaque trait existe dans les données du jeu. */
export const isValidAppearance = (
  appearance: Appearance,
  data: GameData = GAME_DATA,
): boolean =>
  TRAITS.every((trait) =>
    getTraitOptions(trait, data).some(({ id }) => id === appearance[trait]),
  );

/** Personnage de départ, à personnaliser : la première valeur de chaque trait. */
export const getDefaultAppearance = (data: GameData = GAME_DATA): Appearance =>
  Object.fromEntries(
    TRAITS.map((trait) => [trait, getTraitOptions(trait, data)[0].id]),
  ) as Record<keyof Appearance, string>;

export const createCharacter = (
  appearance: Appearance | null,
  outfitId: string,
): Character => ({
  appearance,
  ownedItemIds: [outfitId],
  worn: { outfit: outfitId, coat: null, watch: null, accessory: null },
});

/** Part de cheveux gris à cet âge, de 0 (aucun) à 1 (tous). */
export function getGreyShare(age: number, data: GameData = GAME_DATA): number {
  const { fromAge, toAge } = data.character.greying;
  return clamp((age - fromAge) / (toAge - fromAge), 0, 1);
}

export const getItem = (itemId: string, data: GameData = GAME_DATA): WardrobeItem =>
  requireById(data.wardrobe.items, itemId);

/** Vêtements portés en ce moment. */
export const getWornItems = (
  { worn }: Character,
  data: GameData = GAME_DATA,
): WardrobeItem[] =>
  Object.values(worn).flatMap((itemId) => (itemId === null ? [] : [getItem(itemId, data)]));

/** Vrai pour un emplacement qui peut rester vide : on porte toujours une tenue. */
export const canBeEmpty = (slot: WardrobeSlot): boolean => slot !== 'outfit';

/** Allure du joueur : celle de sa tenue, un cran de plus avec deux pièces encore plus chics. */
export function getStyleTier(character: Character, data: GameData = GAME_DATA): StyleTier {
  const items = getWornItems(character, data);
  const outfit = items.find(({ slot }) => slot === 'outfit');
  if (!outfit) {
    return 1;
  }
  const touches = items.filter(({ style }) => style > outfit.style).length;
  return touches >= FINISHING_TOUCHES
    ? (Math.min(MAX_STYLE, outfit.style + 1) as StyleTier)
    : outfit.style;
}

/** Ce que son allure ajoute aux chances d'un rendez-vous, au travail comme en amour. */
export const getStyleBonus = (character: Character, data: GameData = GAME_DATA): number =>
  data.wardrobe.chanceBonus[getStyleTier(character, data)];
