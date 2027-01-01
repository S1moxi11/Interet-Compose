import type { Mood } from '../../types';
import { Character } from '../character/Character';
import type { Look } from '../character/relatives';
import { SCENE_HEIGHT } from './frame';

/** Un adulte au premier plan, coupé par le bas du cadre. */
export const PERSON_WIDTH = 111;
const PERSON_HEIGHT = 155.4;

interface PersonProps {
  look: Look;
  /** Bord gauche du personnage. */
  x: number;
  /** 1 pour un adulte au premier plan. */
  size?: number;
  mood?: Mood;
}

/** Personnage debout dans une scène, les pieds hors du cadre. */
export const Person = ({ look, x, size = 1, mood }: PersonProps) => (
  <Character
    {...look}
    mood={mood}
    framing="stage"
    isAnimated
    x={x}
    y={SCENE_HEIGHT - PERSON_HEIGHT * size}
    width={PERSON_WIDTH * size}
    height={PERSON_HEIGHT * size}
  />
);
