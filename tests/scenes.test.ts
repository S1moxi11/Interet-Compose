import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getTraitOptions, TRAITS } from '../src/core/character';
import { createInitialState } from '../src/core/engine';
import { getEventScene } from '../src/core/events';
import { GAME_DATA } from '../src/core/gameData';
import type { GameState, JournalEvent, Mood, PrivateLife, Scene } from '../src/types';
import { ACCESSORIES } from '../src/ui/character/Accessories';
import { LOOKS } from '../src/ui/character/Outfit';
import { getEntryRender, getHotelRender } from '../src/ui/renders';
import { DECORS } from '../src/ui/scenes/decors';
import { EventScene, type SceneAccent } from '../src/ui/scenes/EventScene';
import { getGuest } from '../src/ui/scenes/guests';
import { LifeScene } from '../src/ui/scenes/LifeScene';
import { PROPS } from '../src/ui/scenes/props';
import { PLAYER } from './fixtures';

const { scenes, events, careers, privateLife, character } = GAME_DATA;
const RELATIVES = ['partner', 'child', 'father', 'dog'];
const ASSETS = 'public/assets';

const allScenes: [id: string, scene: Scene][] = [
  ...events.map((event): [string, Scene] => [event.id, getEventScene(event)]),
  ...[...careers.moves, ...privateLife.moves].map(({ id, scene }): [string, Scene] => [id, scene]),
];

const newGame = createInitialState(3, { ...PLAYER, profileId: 'first-job' });
const createGame = (life: Partial<PrivateLife> = {}, overrides: Partial<GameState> = {}) => ({
  ...newGame,
  month: 150,
  ...overrides,
  privateLife: { ...newGame.privateLife, ...life },
});
const FAMILY = createGame({
  love: 'married',
  partner: 'Sacha',
  dogSince: 60,
  children: [
    { firstName: 'Lou', birthMonth: 20 },
    { firstName: 'Noa', birthMonth: 100 },
  ],
  home: { homeId: 'house', sinceMonth: 0, purchase: null },
  car: { carId: 'premium', sinceMonth: 0, price: 40_000, lease: null },
});

const draw = (
  scene: Scene,
  game: GameState = FAMILY,
  props: { accent?: SceneAccent; mood?: Mood; partner?: string | null; isSettled?: boolean } = {},
) =>
  renderToStaticMarkup(
    createElement(EventScene, { scene, game, accent: 'neutral', mood: 'serene', ...props }),
  );
const expectCleanDrawing = (markup: string, id: string) => {
  expect(markup, id).toMatch(/^<svg/);
  expect(markup, id).not.toMatch(/NaN|undefined|null|Infinity/);
};
/** Visages dessinés : chacun a une paire d'yeux qui cligne. */
const countPeople = (markup: string) => markup.match(/viewBox="30 2 180 252"/g)?.length ?? 0;

describe('scènes des événements', () => {
  it('donne à chaque carte et à chaque démarche un décor, un objet et une personne qui existent', () => {
    expect(allScenes.length).toBe(events.length + careers.moves.length + privateLife.moves.length);
    for (const event of events) {
      expect(scenes.categories[event.category], event.id).toBeDefined();
    }
    for (const [id, { decor, prop, guest }] of allScenes) {
      expect(DECORS[decor], `${id} : décor ${decor}`).toBeDefined();
      expect(PROPS[prop], `${id} : objet ${prop}`).toBeDefined();
      expect(
        guest === undefined || RELATIVES.includes(guest) || scenes.guests[guest] !== undefined,
        `${id} : personne ${guest}`,
      ).toBe(true);
    }
  });

  it('ne garde aucun dessin ni aucun visage qui ne servirait à rien', () => {
    // Le visuel par défaut d'une catégorie attend les cartes à venir.
    const shown = [...allScenes.map(([, scene]) => scene), ...Object.values(scenes.categories)];
    const used = (key: keyof Scene) => new Set(shown.map((scene) => scene[key]));
    const unused = (names: string[], usedNames: Set<string | undefined>) =>
      names.filter((name) => !usedNames.has(name));
    expect(unused(Object.keys(DECORS), used('decor'))).toEqual([]);
    expect(unused(Object.keys(PROPS), used('prop'))).toEqual([]);
    expect(unused(Object.keys(scenes.guests), used('guest'))).toEqual([]);
    const categories = new Set(events.map(({ category }) => category));
    expect(unused(Object.keys(scenes.categories), categories)).toEqual([]);
  });

  it('ne se ressemblent pas : cent cinquante objets, et peu de scènes identiques', () => {
    expect(new Set(events.map((event) => getEventScene(event).prop)).size).toBeGreaterThan(130);
    const kinds = new Set(events.map((event) => JSON.stringify(getEventScene(event))));
    expect(kinds.size / events.length).toBeGreaterThan(0.9);
  });

  it('se dessinent toutes sans erreur, dans une vie bien remplie comme dans une vie solitaire', () => {
    const accents: SceneAccent[] = ['neutral', 'good', 'bad'];
    const moods: Mood[] = ['serene', 'joyful', 'thoughtful', 'stressed', 'shocked'];
    allScenes.forEach(([id, scene], index) => {
      const props = { accent: accents[index % 3], mood: moods[index % 5] };
      expectCleanDrawing(draw(scene, FAMILY, props), id);
      expectCleanDrawing(draw(scene, createGame({}), props), id);
    });
    // Une ancienne partie dont le joueur n'a pas encore dessiné son visage.
    const faceless = { ...FAMILY, character: { ...FAMILY.character, appearance: null } };
    expectCleanDrawing(draw({ decor: 'home', prop: 'sofa' }, faceless), 'sans visage');
    expect(countPeople(draw({ decor: 'home', prop: 'sofa' }, faceless))).toBe(0);
  });

  it('montrent la voiture et le logement du joueur', () => {
    expect(draw({ decor: 'road', prop: 'car' })).toContain('car-premium.webp');
    expect(draw({ decor: 'road', prop: 'car' }, createGame({}))).toContain('car-city.webp');
    expect(draw({ decor: 'street', prop: 'home-for-sale' })).toContain('home-house.webp');
  });
});

describe('personnes des scènes', () => {
  it('ont des traits et des vêtements que le jeu sait dessiner', () => {
    for (const [id, { appearance, items }] of Object.entries(scenes.guests)) {
      for (const trait of TRAITS) {
        const options = getTraitOptions(trait).map((option) => option.id);
        expect(options, `${id} : ${trait}`).toContain(appearance[trait]);
      }
      for (const { slot, look, colors } of items) {
        expect(slot === 'accessory' ? ACCESSORIES[look] : LOOKS[look], `${id} : ${look}`).toBeDefined();
        for (const color of colors) {
          expect(color, id).toMatch(/^#[0-9A-F]{6}$/);
        }
      }
      expect(items.some(({ slot }) => slot === 'outfit'), id).toBe(true);
    }
  });

  it('ont des visages variés', () => {
    const looks = Object.values(scenes.guests).map(({ appearance }) => appearance);
    expect(new Set(looks.map((look) => JSON.stringify(look))).size).toBe(looks.length);
    const share = (matches: (look: (typeof looks)[number]) => boolean) =>
      looks.filter(matches).length / looks.length;
    expect(share(({ silhouetteId }) => silhouetteId === 'feminine')).toBeGreaterThan(0.35);
    expect(share(({ silhouetteId }) => silhouetteId === 'masculine')).toBeGreaterThan(0.35);
    for (const { id } of character.skins) {
      expect(share(({ skinId }) => skinId === id), id).toBeGreaterThan(0.04);
    }
  });

  it('sont les proches du joueur, tels qu’ils sont dans la partie', () => {
    const child = (firstName: string) =>
      getGuest('child', { ...FAMILY, pendingEventChild: firstName })!;
    expect(child('Lou').look.age).toBe(10);
    expect(child('Noa').look.age).toBe(4);
    expect(child('Lou').size).toBeGreaterThan(child('Noa').size);
    expect(getGuest('father', FAMILY)!.look.age).toBeGreaterThan(60);
    expect(getGuest('partner', FAMILY)!.size).toBe(1);
    // Personne dans sa vie : personne à l'écran.
    const alone = createGame();
    expect(getGuest('partner', alone)).toBeNull();
    expect(getGuest('child', alone)).toBeNull();
    expect(getGuest(undefined, FAMILY)).toBeNull();
    expect(getGuest('nobody', FAMILY)).toBeNull();
  });

  it('laissent un nourrisson dans son berceau : l’autre parent apparaît à sa place', () => {
    const newborn = [{ firstName: 'Lou', birthMonth: 149 }];
    const couple = createGame({ love: 'cohabiting', partner: 'Sacha', children: newborn });
    expect(getGuest('child', couple)).toEqual(getGuest('partner', couple));
    expect(getGuest('child', createGame({ children: newborn }))).toBeNull();
  });

  it('n’arrivent qu’à l’issue d’une rencontre réussie', () => {
    const rain = { decor: 'storm', prop: 'umbrella', guest: 'partner' };
    const alone = createGame();
    expect(countPeople(draw(rain, alone))).toBe(1);
    expect(countPeople(draw(rain, alone, { partner: 'Sacha', isSettled: true }))).toBe(2);
    // Le joueur est déjà là : seule la nouvelle venue fait son entrée.
    const entrances = (markup: string) => markup.match(/class="animate-enter"/g)?.length ?? 0;
    expect(entrances(draw(rain, alone, { partner: 'Sacha', isSettled: true }))).toBe(1);
    expect(entrances(draw(rain, FAMILY, { isSettled: true }))).toBe(0);
    expect(entrances(draw(rain, FAMILY))).toBe(2);
  });
});

describe('portrait de vie', () => {
  const drawLife = (game: GameState) =>
    renderToStaticMarkup(createElement(LifeScene, { game, mood: 'serene' }));

  it('montre le logement, la voiture et tous ceux qui vivent là', () => {
    const life = drawLife(FAMILY);
    expectCleanDrawing(life, 'famille');
    expect(life).toContain('home-house.webp');
    expect(life).toContain('car-premium.webp');
    expect(countPeople(life)).toBe(4);
    const alone = drawLife(createGame({ car: null }));
    expect(alone).not.toContain('car-');
    expect(countPeople(alone)).toBe(1);
  });

  it('se dessine dans chaque logement, avec chaque voiture et de plus en plus d’enfants', () => {
    privateLife.homes.forEach(({ id }, index) => {
      const names = ['Lou', 'Noa', 'Mia', 'Eden', 'Milo'].slice(0, index % 6);
      const life = drawLife(
        createGame({
          home: { homeId: id, sinceMonth: 0, purchase: null },
          car: { ...FAMILY.privateLife.car!, carId: privateLife.cars[index % 3].id },
          children: names.map((firstName, rank) => ({ firstName, birthMonth: rank * 20 })),
        }),
      );
      expectCleanDrawing(life, id);
      // Au-delà de quatre, les enfants ne tiendraient plus dans le cadre.
      expect(countPeople(life), id).toBe(1 + Math.min(4, names.length));
    });
  });

  it('ne cache jamais les parents derrière leurs ados', () => {
    // Du fond vers le premier plan : le milieu et la largeur de chaque personne.
    const readPeople = (markup: string) =>
      [...markup.matchAll(/<svg[^>]*viewBox="30 2 180 252"[^>]*>/g)].map(([tag]) => {
        const read = (name: string) => Number(tag.match(new RegExp(` ${name}="([\\d.-]+)"`))?.[1]);
        return { center: read('x') + read('width') / 2, width: read('width') };
      });
    const names = ['Lou', 'Noa', 'Mia', 'Eden'];
    const teens = names.map((firstName, rank) => ({ firstName, birthMonth: -20 - rank * 10 }));
    for (let count = 1; count <= teens.length; count++) {
      const children = teens.slice(0, count);
      const family = readPeople(drawLife(createGame({ ...FAMILY.privateLife, children })));
      expect(family).toHaveLength(count + 2);
      // Les deux parents, plus grands, sont dessinés en dernier : ils passent devant.
      const parents = family.slice(-2);
      expect(parents.every(({ width }) => width >= Math.max(...family.map((p) => p.width)))).toBe(true);
      const centers = family.map(({ center }) => center).sort((a, b) => a - b);
      centers.slice(1).forEach((center, index) => {
        expect(center - centers[index], `${count} ados`).toBeGreaterThan(30);
      });
    }
  });

  it('couche un nourrisson dans son berceau', () => {
    const newborn = createGame({ children: [{ firstName: 'Lou', birthMonth: 149 }] });
    expect(countPeople(drawLife(newborn))).toBe(1);
    expect(drawLife(newborn).length).toBeGreaterThan(drawLife(createGame()).length);
  });

  it('laisse la maison et la voiture derrière un joueur parti à l’étranger', () => {
    const away = drawLife(createGame({ ...FAMILY.privateLife, abroadUntil: 160 }));
    expect(away).not.toContain('.webp');
  });
});

describe('images de public/assets', () => {
  const files = readdirSync(ASSETS);

  it('existent toutes, et servent toutes', () => {
    const { homes, cars } = privateLife;
    const expected = [
      ...cars.map(({ id }) => `car-${id}`),
      ...homes.map(({ id }) => `home-${id}`),
      ...[2, 4, 6].map(getHotelRender),
      'laurels',
    ].map((name) => `${name}.webp`);
    expect([...files].sort()).toEqual(expected.sort());
    // Chaque image citée par une scène est un fichier du dossier.
    const cited = allScenes.flatMap(([, scene]) => draw(scene).match(/[\w-]+\.webp/g) ?? []);
    expect([...new Set(cited)].filter((name) => !files.includes(name))).toEqual([]);
  });

  it('illustrent les étapes du journal qui changent le décor', () => {
    const stars = 5 as const;
    const place = { hotelName: 'Test', destinationId: 'lyon', rooms: 20, amount: 1, isNew: true };
    const entries: [JournalEvent, string | null][] = [
      [{ kind: 'moved', homeId: 'cottage' }, 'home-cottage'],
      [{ kind: 'car', carId: 'sedan', isLeased: true }, 'car-sedan'],
      [{ kind: 'hotel-opened', stars: 2, ...place }, 'hotel-inn'],
      [{ kind: 'hotel-upgraded', stars, hotelName: 'Test' }, 'hotel-palace'],
      [{ kind: 'laurels', isGain: true, hotels: [] }, 'laurels'],
      // Perdre un laurier ne se fête pas.
      [{ kind: 'laurels', isGain: false, hotels: [] }, null],
      [{ kind: 'crash' }, null],
    ];
    for (const [entry, render] of entries) {
      expect(getEntryRender({ ...entry, month: 3 }), entry.kind).toBe(render);
      expect(render === null || files.includes(`${render}.webp`), entry.kind).toBe(true);
    }
  });

  it('restent légères', () => {
    const sizes = files.map((file) => statSync(`${ASSETS}/${file}`).size);
    expect(Math.max(...sizes)).toBeLessThan(60_000);
    expect(sizes.reduce((total, size) => total + size, 0)).toBeLessThan(600_000);
  });
});

describe('règles des dessins', () => {
  const read = (folder: string): [file: string, source: string][] =>
    readdirSync(folder, { recursive: true, encoding: 'utf-8' })
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => [file, readFileSync(`${folder}/${file}`, 'utf-8')]);
  const sources = read('src/ui');

  it('animent en boucle seulement si le joueur accepte les mouvements', () => {
    const css = readFileSync('src/index.css', 'utf-8');
    const loops = [...css.matchAll(/--animate-([\w-]+): [^;]*infinite/g)].map(([, name]) => name);
    expect(loops.length).toBeGreaterThan(10);
    const used = new Set<string>();
    for (const [file, source] of sources) {
      for (const [match, prefix, name] of source.matchAll(/([\w-]+:)?animate-([\w]+)/g)) {
        if (loops.includes(name)) {
          used.add(name);
          expect(prefix, `${file} : ${match}`).toBe('motion-safe:');
        }
      }
    }
    // Une boucle définie et jamais jouée alourdirait la feuille de style pour rien.
    expect(loops.filter((name) => !used.has(name))).toEqual([]);
  });

  it('n’écrivent aucune couleur ni aucun chemin absolu', () => {
    for (const [file, source] of sources) {
      // Seul le blanc pur sert de lumière, pour éclaircir une couleur venue des données.
      expect(source.match(/#(?!ffffff)[0-9a-f]{6}\b/gi), file).toBeNull();
      expect(source.match(/["'`(]\/assets\//g), file).toBeNull();
    }
  });
});
