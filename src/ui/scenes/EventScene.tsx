import { useId, type CSSProperties } from 'react';
import type { GameState, Mood, Scene } from '../../types';
import { Dog } from '../character/Dog';
import { getPlayerLook } from '../character/Portrait';
import { DECORS, GROUND } from './decors';
import { FLOOR, SCENE_HEIGHT, SCENE_WIDTH } from './frame';
import { getGuest, GUEST_MOODS } from './guests';
import { Person, PERSON_WIDTH } from './Person';
import { PROPS } from './props';

// Une scène : le décor au fond, l'objet du moment au milieu, le joueur au premier plan et, parfois,
// la personne concernée en face de lui. Tout tient dans un seul dessin de 360 sur 156.

/** Couleur de ce qui compte dans la scène. */
export type SceneAccent = 'neutral' | 'good' | 'bad';
const ACCENTS: Record<SceneAccent, string> = {
  neutral: 'var(--color-ink)',
  good: 'var(--color-gain)',
  bad: 'var(--color-loss)',
};

export interface EventSceneProps {
  scene: Scene;
  accent: SceneAccent;
  /** Expression du joueur. */
  mood: Mood;
  /** Partie au moment de la carte. */
  game: GameState;
  /** Personne aimée à montrer, si elle vient d'entrer dans la vie du joueur ou d'en sortir. */
  partner?: string | null;
  /** Déjà installée : seule une personne nouvelle fait son entrée. */
  isSettled?: boolean;
}

export function EventScene({ scene, accent, mood, game, partner, isSettled = false }: EventSceneProps) {
  const haloId = useId();
  const Decor = DECORS[scene.decor];
  const Prop = PROPS[scene.prop];
  const player = getPlayerLook(game);
  const isDogHere = scene.guest === 'dog';
  const guest = isDogHere ? null : getGuest(scene.guest, game, partner);
  const hasCompany = isDogHere || guest !== null;

  // L'objet se place entre les personnages présents.
  const size = player && hasCompany ? 96 : 112;
  const center = player ? (hasCompany ? 180 : 226) : hasCompany ? 130 : 180;
  const { car, home } = game.privateLife;
  const isNewcomer = !isDogHere && getGuest(scene.guest, game) === null;

  return (
    <svg
      viewBox={`0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}`}
      aria-hidden="true"
      className="size-full"
      style={{ '--accent': ACCENTS[accent] } as CSSProperties}
    >
      <defs>
        <radialGradient id={haloId}>
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0.2" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className={isSettled ? '' : 'animate-fade'}>
        <Decor />
        <rect y={GROUND} width={SCENE_WIDTH} height={SCENE_HEIGHT - GROUND} className="fill-canvas/20" />
      </g>
      <circle cx={center} cy="86" r="96" fill={`url(#${haloId})`} />
      <g transform={`translate(${center - size / 2} ${FLOOR - size * 0.96}) scale(${size / 100})`}>
        <g className={isSettled ? '' : 'pivot-bottom animate-place'}>
          <Prop carId={car?.carId} homeId={home.homeId} />
        </g>
      </g>
      {player && (
        <g className={isSettled ? '' : 'animate-enter'}>
          <Person look={player} mood={mood} x={6} />
        </g>
      )}
      {hasCompany && (
        <g
          className={isSettled && !isNewcomer ? '' : 'animate-enter'}
          style={{ animationDelay: '180ms' }}
        >
          {guest ? (
            <Person
              look={guest.look}
              mood={GUEST_MOODS[mood]}
              x={SCENE_WIDTH - 6 - (PERSON_WIDTH * (1 + guest.size)) / 2}
              size={guest.size}
            />
          ) : (
            <Dog x="264" y="68" width="88" height="88" />
          )}
        </g>
      )}
    </svg>
  );
}
