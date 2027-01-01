import { getGreyShare } from '../../core/character';
import { clamp } from '../../core/common';
import { GAME_DATA } from '../../core/gameData';
import type { Appearance, TraitOption } from '../../types';

// Géométrie du personnage. Repère commun à tous les dessins : 240 × 400, axe du corps en x = 120,
// visage entre y = 42 et y = 128, poignets vers y = 318.

export const AXIS = 120;

/** Courbe de Bézier dont les abscisses se comptent depuis l'axe du corps. */
type Curve = [x1: number, y1: number, x2: number, y2: number, x: number, y: number];

const round = (value: number): number => Math.round(value * 100) / 100;

/** Contour symétrique : des courbes côté droit, puis leur reflet à gauche. */
export function mirror(start: [x: number, y: number], curves: Curve[]): string {
  const points = [start, ...curves.map((curve): [number, number] => [curve[4], curve[5]])];
  const right = curves.map(
    ([x1, y1, x2, y2, x, y]) =>
      `C${round(AXIS + x1)} ${y1} ${round(AXIS + x2)} ${y2} ${round(AXIS + x)} ${y}`,
  );
  const left = curves
    .map(([x1, y1, x2, y2], index) => {
      const [x, y] = points[index];
      return `C${round(AXIS - x2)} ${y2} ${round(AXIS - x1)} ${y1} ${round(AXIS - x)} ${y}`;
    })
    .reverse();
  const [endX, endY] = points[points.length - 1];
  return `M${round(AXIS + start[0])} ${start[1]}${right.join('')}L${round(AXIS - endX)} ${endY}${left.join('')}Z`;
}

/** Mesures d'une silhouette : des demi-largeurs, sauf `arm`, l'épaisseur d'un bras. */
export interface Build {
  face: string;
  neck: number;
  shoulder: number;
  chest: number;
  waist: number;
  hip: number;
  arm: number;
  /** Les yeux d'un enfant sont plus grands et placés plus bas. */
  eyes: { y: number; scale: number };
}

const FACES = {
  feminine: mirror([0, 43], [
    [21, 43, 32, 58, 32, 80],
    [32, 98, 25.5, 111, 15, 120.5],
    [10, 125.5, 5, 127.5, 0, 127.5],
  ]),
  masculine: mirror([0, 42], [
    [23, 42, 34, 57, 34, 79],
    [34, 97, 30.5, 110, 22.5, 119],
    [15, 126.5, 7, 129, 0, 129],
  ]),
  neutral: mirror([0, 42], [
    [22, 42, 33, 57, 33, 80],
    [33, 98, 28, 111, 18.5, 120],
    [12, 126, 6, 128, 0, 128],
  ]),
  child: mirror([0, 45], [
    [24, 45, 35.5, 62, 35.5, 86],
    [35.5, 106, 22, 124, 0, 124],
  ]),
};

const ADULT_EYES = { y: 85, scale: 1 };

const BUILDS: Record<string, Build> = {
  feminine: { face: FACES.feminine, neck: 11, shoulder: 47, chest: 35, waist: 29, hip: 43, arm: 17, eyes: ADULT_EYES },
  masculine: { face: FACES.masculine, neck: 15.5, shoulder: 61, chest: 46, waist: 41, hip: 42, arm: 23, eyes: ADULT_EYES },
  neutral: { face: FACES.neutral, neck: 13, shoulder: 53, chest: 40, waist: 35, hip: 41, arm: 20, eyes: ADULT_EYES },
};

const CHILD_BUILD: Build = {
  face: FACES.child,
  neck: 10,
  shoulder: 36,
  chest: 28,
  waist: 28,
  hip: 30,
  arm: 15,
  eyes: { y: 90, scale: 1.18 },
};

/** Avant cet âge, le corps est celui d'un enfant. */
export const CHILD_UNTIL = 14;

export const getBuild = (silhouetteId: string, age: number): Build =>
  age < CHILD_UNTIL ? CHILD_BUILD : (BUILDS[silhouetteId] ?? BUILDS.neutral);

/** Contour du buste et des hanches, côté droit, du cou jusqu'à `bottom`. */
const getSide = ({ neck, shoulder, chest, waist, hip }: Build, ease: number, bottom: number) => {
  const curves: Curve[] = [
    [neck + 7, 151, shoulder - 15, 152, shoulder - 6, 160],
    [shoulder + 1 + ease, 166, shoulder + ease, 180, chest + 2 + ease, 206],
    [chest + ease, 230, waist + ease, 240, waist + ease, 262],
    [waist + ease, 282, hip + ease, 286, hip + ease, 306],
    [hip + ease, 310, hip + ease, bottom - 8, hip + ease, bottom],
  ];
  return { start: [neck + 2, 143] as [number, number], curves };
};

/**
 * Vêtement fermé, avec un peu d'aisance s'il est ample. `neckline` est le point le plus bas de
 * l'encolure : le cou du personnage apparaît au-dessus.
 */
export function getTorso(build: Build, ease = 0, bottom = 400, neckline = 146): string {
  const { start, curves } = getSide(build, ease, bottom);
  const [x, y] = start;
  return mirror(
    [0, neckline],
    [[x * 0.55, neckline, x * 0.95, neckline - 5, x, y], ...curves],
  );
}

/** Bord de cette encolure, pour y dessiner une couture. */
export function getNeckline({ neck }: Build, neckline: number): string {
  const x = neck + 2;
  const at = (offset: number, y: number) => `${round(AXIS + offset)} ${y}`;
  return `M${at(-x, 143)}C${at(-x * 0.95, neckline - 5)} ${at(-x * 0.55, neckline)} ${at(0, neckline)}C${at(x * 0.55, neckline)} ${at(x * 0.95, neckline - 5)} ${at(x, 143)}`;
}

/** Un pan d'un vêtement ouvert. `gaps` : demi-ouverture sur la poitrine, puis en bas. */
export function getPanel(
  build: Build,
  side: 1 | -1,
  ease: number,
  bottom: number,
  [gapTop, gapBottom]: [number, number],
): string {
  const { start, curves } = getSide(build, ease, bottom);
  const at = (x: number, y: number) => `${round(AXIS + side * x)} ${y}`;
  const outline = curves.map(([x1, y1, x2, y2, x, y]) => `C${at(x1, y1)} ${at(x2, y2)} ${at(x, y)}`);
  return `M${at(start[0], start[1])}${outline.join('')}L${at(gapBottom, bottom)}L${at(gapTop, 205)}Z`;
}

const WRIST_Y = 318;

/** Ligne d'un bras, de l'épaule jusqu'à `endY`. `side` vaut 1 à droite de l'image, -1 à gauche. */
export function getArm({ shoulder, arm }: Build, side: 1 | -1, endY: number, ease = 0): string {
  const top = shoulder - arm / 2 + ease / 2;
  const startY = 162 + arm / 2;
  // Une manche courte suit le début de la même courbe : elle ne dépasse jamais d'un manteau.
  const share = clamp((endY - startY) / (WRIST_Y - startY), 0, 1);
  const [a, b, c, d] = [top, top + 4, top + 9, top + 8];
  const blend = (from: number, to: number) => from + (to - from) * share;
  const [ab, bc, cd] = [blend(a, b), blend(b, c), blend(c, d)];
  const [abc, bcd] = [blend(ab, bc), blend(bc, cd)];
  const step = (endY - startY) / 3;
  const at = (x: number, index: number) =>
    `${round(AXIS + side * x)} ${round(startY + step * index)}`;
  return `M${at(a, 0)}C${at(ab, 1)} ${at(abc, 2)} ${at(blend(abc, bcd), 3)}`;
}

/** Centre du poignet qui porte la montre. */
export const getWrist = ({ shoulder, arm }: Build): { x: number; y: number } => ({
  x: AXIS + shoulder - arm / 2 + 8,
  y: WRIST_Y + 1,
});

/** Mélange deux couleurs #rrggbb : 0 garde la première, 1 donne la seconde. */
export function mixColors(from: string, to: string, share: number): string {
  const channel = (color: string, index: number) =>
    parseInt(color.slice(1 + index * 2, 3 + index * 2), 16);
  const mixed = [0, 1, 2].map((index) =>
    Math.round(channel(from, index) + (channel(to, index) - channel(from, index)) * share)
      .toString(16)
      .padStart(2, '0'),
  );
  return `#${mixed.join('')}`;
}

/** Reflet d'un tissu ou d'un métal : la même couleur, plus claire. */
export const lighten = (color: string, share: number): string => mixColors(color, '#ffffff', share);

const getColors = (options: TraitOption[], id: string): string[] =>
  (options.find((option) => option.id === id) ?? options[0]).colors ?? [];

/** Palette du personnage : peau, ombre et lèvres, puis cheveux et reflets, gris avec l'âge. */
export interface Palette {
  skin: string;
  shade: string;
  lip: string;
  hair: string;
  hairLight: string;
  eye: string;
}

export function getPalette(appearance: Appearance, age: number): Palette {
  const { skins, hairColors, eyeColors, greying } = GAME_DATA.character;
  const [skin, shade, lip] = getColors(skins, appearance.skinId);
  const greyShare = getGreyShare(age);
  const [hair, hairLight] = getColors(hairColors, appearance.hairColorId).map((color) =>
    mixColors(color, greying.color, greyShare * 0.85),
  );
  const [eye] = getColors(eyeColors, appearance.eyeColorId);
  return { skin, shade, lip, hair, hairLight, eye };
}
