import { getItem } from '../../core/character';
import { GAME_DATA } from '../../core/gameData';
import { createRandom } from '../../core/market';
import type { Appearance, Garment } from '../../types';
import { CHILD_UNTIL } from './anatomy';

// Visages des proches. Ils se déduisent du prénom : rien à enregistrer, et toujours le même visage.

export interface Look {
  appearance: Appearance;
  items: Garment[];
  age: number;
}

const HAIR_BY_SILHOUETTE: Record<string, string[]> = {
  feminine: ['bob', 'long', 'wavy', 'bun', 'braids', 'curly', 'afro'],
  masculine: ['short', 'side-part', 'swept', 'curly', 'afro', 'buzz'],
  neutral: ['short', 'bob', 'curly', 'swept', 'bun', 'wavy'],
};
const CHILD_HAIR = ['short', 'side-part', 'curly', 'bob', 'long', 'braids', 'bun', 'wavy'];
/** Un duvet, avant les vraies coiffures. */
const BABY_HAIR = 'buzz';
const BABY_UNTIL = 2;
const DARK_SKINS = ['tan', 'brown', 'deep'];
const DARK_HAIR = ['black', 'black', 'brown'];
const BEARDS = ['none', 'none', 'stubble', 'short', 'full'];
const GLASSES = ['none', 'none', 'none', 'round', 'square', 'thin'];
const ADULT_OUTFITS = ['linen-shirt', 'overshirt', 'roll-neck', 'merino-knit', 'striped-tee'];
const CHILD_OUTFITS = ['white-tee', 'striped-tee', 'grey-hoodie'];
/** Différence d'âge avec le joueur, en années. */
const AGE_GAPS = [-3, -2, -1, 0, 1, 2, 3];
const FATHER_AGE_GAP = 30;

type Picker = <T>(options: readonly T[]) => T;

/** Tirage toujours identique pour un même prénom. */
function createPicker(firstName: string): Picker {
  const seed = [...firstName].reduce((hash, letter) => (hash * 31 + letter.codePointAt(0)!) >>> 0, 7);
  const random = createRandom(seed);
  return (options) => options[Math.floor(random.next() * options.length)];
}

const pickHairColor = (pick: Picker, skinId: string): string =>
  DARK_SKINS.includes(skinId)
    ? pick(DARK_HAIR)
    : pick(GAME_DATA.character.hairColors.filter(({ id }) => id !== 'grey')).id;

/** Visage d'adulte tiré au sort, avec des traits qui vont ensemble. */
export function pickAppearance(pick: Picker): Appearance {
  const { silhouettes, skins, eyeColors } = GAME_DATA.character;
  const silhouetteId = pick(silhouettes).id;
  const skinId = pick(skins).id;
  return {
    silhouetteId,
    skinId,
    hairStyleId: pick(HAIR_BY_SILHOUETTE[silhouetteId]),
    hairColorId: pickHairColor(pick, skinId),
    eyeColorId: pick(eyeColors).id,
    beardId: silhouetteId === 'masculine' ? pick(BEARDS) : 'none',
    glassesId: pick(GLASSES),
  };
}

/** La personne qui partage la vie du joueur. */
export function getPartnerLook(firstName: string, playerAge: number): Look {
  const pick = createPicker(firstName);
  return {
    appearance: pickAppearance(pick),
    items: [getItem(pick(ADULT_OUTFITS))],
    age: playerAge + pick(AGE_GAPS),
  };
}

/** Le père du joueur : sa peau et ses yeux, avec trente ans de plus. */
export function getFatherLook(playerAge: number, child: Appearance | null): Look {
  return {
    appearance: {
      silhouetteId: 'masculine',
      skinId: child?.skinId ?? 'light',
      hairStyleId: 'side-part',
      hairColorId: 'grey',
      eyeColorId: child?.eyeColorId ?? 'brown',
      beardId: 'moustache',
      glassesId: 'round',
    },
    items: [getItem('merino-knit')],
    age: playerAge + FATHER_AGE_GAP,
  };
}

/** Un enfant du joueur : sa peau et souvent ses cheveux, puis le reste à lui. */
export function getChildLook(firstName: string, age: number, parent: Appearance | null): Look {
  const pick = createPicker(firstName);
  const { silhouettes, skins, eyeColors } = GAME_DATA.character;
  const silhouetteId = pick(silhouettes).id;
  const skinId = parent?.skinId ?? pick(skins).id;
  const ownHairColor = pickHairColor(pick, skinId);
  const isAlike = pick([true, true, false]);
  const parentHairColor = parent?.hairColorId === 'grey' ? undefined : parent?.hairColorId;
  const childHair = pick(CHILD_HAIR);
  const adultHair = pick(HAIR_BY_SILHOUETTE[silhouetteId]);
  return {
    appearance: {
      silhouetteId,
      skinId,
      hairStyleId: age < BABY_UNTIL ? BABY_HAIR : age < CHILD_UNTIL ? childHair : adultHair,
      hairColorId: isAlike ? (parentHairColor ?? ownHairColor) : ownHairColor,
      eyeColorId: isAlike ? (parent?.eyeColorId ?? pick(eyeColors).id) : pick(eyeColors).id,
      beardId: 'none',
      glassesId: age < 5 ? 'none' : pick(GLASSES),
    },
    items: [getItem(pick(CHILD_OUTFITS))],
    age,
  };
}
