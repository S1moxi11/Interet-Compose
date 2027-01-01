import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getDefaultAppearance, TRAITS } from '../src/core/character';
import { GAME_DATA } from '../src/core/gameData';
import type { Appearance, Mood, Garment } from '../src/types';
import { ACCESSORIES, DRAWN_WATCHES } from '../src/ui/character/Accessories';
import { getArm, getBuild, getPalette, mirror, mixColors } from '../src/ui/character/anatomy';
import { Character, type Framing } from '../src/ui/character/Character';
import { DRAWN_HAIR_STYLES } from '../src/ui/character/Hair';
import { LOOKS } from '../src/ui/character/Outfit';
import { getChildLook, getPartnerLook } from '../src/ui/character/relatives';

const { character, wardrobe, privateLife } = GAME_DATA;
const BASE = getDefaultAppearance();
const MOODS: Mood[] = ['serene', 'joyful', 'thoughtful', 'stressed', 'shocked'];

interface DrawOptions {
  look?: Partial<Appearance>;
  items?: Garment[];
  age?: number;
  mood?: Mood;
  framing?: Framing;
}

const draw = ({ look, items = [wardrobe.items[0]], age = 30, ...props }: DrawOptions = {}) =>
  renderToStaticMarkup(
    createElement(Character, { appearance: { ...BASE, ...look }, items, age, ...props }),
  );

/** Un dessin cassé laisse toujours une de ces traces. */
const expectCleanDrawing = (markup: string) => {
  expect(markup).toMatch(/^<svg/);
  expect(markup).not.toMatch(/NaN|undefined|null|Infinity/);
};

describe('personnage dessiné', () => {
  it('a un dessin pour chaque coiffure, vêtement, montre et accessoire des données', () => {
    expect([...DRAWN_HAIR_STYLES].sort()).toEqual(character.hairStyles.map(({ id }) => id).sort());
    const looksOf = (...slots: string[]) =>
      wardrobe.items
        .filter(({ slot }) => slots.includes(slot))
        .map(({ look }) => look)
        .sort();
    expect(Object.keys(LOOKS).sort()).toEqual(looksOf('outfit', 'coat'));
    expect(Object.keys(ACCESSORIES).sort()).toEqual(looksOf('accessory'));
    expect([...DRAWN_WATCHES].sort()).toEqual(looksOf('watch'));
  });

  it('se dessine sans erreur avec chaque trait, à tout âge et de toute humeur', () => {
    const lists = {
      silhouetteId: character.silhouettes,
      skinId: character.skins,
      hairStyleId: character.hairStyles,
      hairColorId: character.hairColors,
      eyeColorId: character.eyeColors,
      beardId: character.beards,
      glassesId: character.glasses,
    };
    expect(Object.keys(lists).sort()).toEqual([...TRAITS].sort());
    for (const [trait, options] of Object.entries(lists)) {
      for (const { id } of options) {
        expectCleanDrawing(draw({ look: { [trait]: id } }));
      }
    }
    for (const mood of MOODS) {
      for (const age of [0, 6, 13, 14, 40, 60, 95]) {
        expectCleanDrawing(draw({ mood, age }));
      }
    }
  });

  it('porte chaque vêtement sur chaque silhouette', () => {
    for (const { id: silhouetteId } of character.silhouettes) {
      for (const item of wardrobe.items) {
        const items = item.slot === 'outfit' ? [item] : [wardrobe.items[0], item];
        expectCleanDrawing(draw({ look: { silhouetteId }, items, framing: 'figure' }));
      }
    }
  });

  it('montre un visage différent pour chaque trait et chaque humeur', () => {
    for (const { trait, options } of [
      { trait: 'hairStyleId', options: character.hairStyles },
      { trait: 'skinId', options: character.skins },
      { trait: 'beardId', options: character.beards },
      { trait: 'glassesId', options: character.glasses },
      { trait: 'silhouetteId', options: character.silhouettes },
    ]) {
      expect(new Set(options.map(({ id }) => draw({ look: { [trait]: id } }))).size).toBe(
        options.length,
      );
    }
    expect(new Set(MOODS.map((mood) => draw({ mood }))).size).toBe(MOODS.length);
  });

  it('cache les lunettes de vue sous des lunettes de soleil', () => {
    const sunglasses = wardrobe.items.find(({ look }) => look === 'sunglasses')!;
    const worn = (glassesId: string) =>
      draw({ look: { glassesId }, items: [wardrobe.items[0], sunglasses] });
    expect(worn('round')).toBe(worn('none'));
  });
});

describe('géométrie et couleurs', () => {
  it('referme un contour par son reflet', () => {
    expect(mirror([0, 10], [[5, 10, 10, 15, 10, 20]])).toBe(
      'M120 10C125 10 130 15 130 20L110 20C110 15 115 10 120 10Z',
    );
  });

  it('dessine une manche courte sur la même ligne que la longue', () => {
    const build = getBuild('neutral', 30);
    const start = (path: string) => path.slice(0, path.indexOf('C'));
    expect(start(getArm(build, 1, 212))).toBe(start(getArm(build, 1, 313)));
    expect(getArm(build, 1, 212)).toMatch(/ 212$/);
  });

  it('mélange les couleurs', () => {
    expect(mixColors('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mixColors('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(mixColors('#102030', '#304050', 0.5)).toBe('#203040');
  });

  it('grisonne avec l’âge, sans changer la peau ni les yeux', () => {
    const look = { ...BASE, hairColorId: 'black' };
    const [young, adult, old] = [20, 40, 75].map((age) => getPalette(look, age));
    expect(adult).toEqual(young);
    expect(old.hair).not.toBe(young.hair);
    expect([old.skin, old.eye]).toEqual([young.skin, young.eye]);
  });

  it('donne un corps d’enfant avant 14 ans', () => {
    expect(getBuild('masculine', 13)).toBe(getBuild('feminine', 5));
    expect(getBuild('masculine', 14)).not.toBe(getBuild('feminine', 14));
  });
});

describe('proches', () => {
  const { names } = privateLife.couple;

  it('gardent toujours le même visage', () => {
    for (const name of names) {
      expect(getPartnerLook(name, 30).appearance).toEqual(getPartnerLook(name, 50).appearance);
    }
  });

  it('ont des visages variés', () => {
    const faces = names.map((name) => JSON.stringify(getPartnerLook(name, 30).appearance));
    expect(new Set(faces).size).toBe(names.length);
  });

  it('se dessinent sans erreur', () => {
    for (const name of names) {
      const { appearance, items, age } = getPartnerLook(name, 33);
      expectCleanDrawing(draw({ look: appearance, items, age }));
    }
  });

  it('ressemblent au joueur quand ce sont ses enfants', () => {
    const parent = { ...BASE, skinId: 'brown', hairColorId: 'black', beardId: 'full' };
    for (const name of privateLife.family.names) {
      for (const age of [0, 8, 17]) {
        const child = getChildLook(name, age, parent);
        expect(child.appearance.skinId).toBe('brown');
        expect(child.appearance.beardId).toBe('none');
        expectCleanDrawing(draw({ look: child.appearance, items: child.items, age }));
      }
      const [young, older] = [getChildLook(name, 3, parent), getChildLook(name, 12, parent)];
      expect(young.appearance.hairStyleId).toBe(older.appearance.hairStyleId);
    }
    expectCleanDrawing(draw({ look: getChildLook('Lina', 4, null).appearance }));
  });
});
