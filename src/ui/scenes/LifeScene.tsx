import type { CSSProperties } from 'react';
import { getChildAge, getChildrenAtHome, getHomeModel } from '../../core/privateLife';
import type { Child, GameState, Mood } from '../../types';
import { Dog } from '../character/Dog';
import { getPlayerLook } from '../character/Portrait';
import { getChildLook } from '../character/relatives';
import { getRenderUrl } from '../renders';
import { DECORS } from './decors';
import { FLOOR, SCENE_HEIGHT, SCENE_WIDTH } from './frame';
import { getGuest, getHeight, GUEST_MOODS, STANDING_AGE } from './guests';
import { Person, PERSON_WIDTH } from './Person';
import { PROPS } from './props';

/** Un peu en retrait du cadre : la maison et la voiture comptent autant que les visages. */
const ADULT_SIZE = 0.78;
const CRADLE_SIZE = 56;
const MAX_CHILDREN = 4;
/** Dès cet âge, un enfant cacherait ses parents : il se tient à côté d'eux, et non devant. */
const ROW_AGE = 11;
/** Milieu de chaque personne de la rangée, selon leur nombre. */
const ROWS = [
  [],
  [305],
  [249, 305],
  [225, 277, 329],
  [204, 248, 292, 336],
  [188, 226, 264, 302, 340],
  [178, 211, 244, 277, 310, 343],
];
/** Les plus jeunes se glissent devant, dans les creux : `FRONT[taille de la rangée][nombre]`. */
const FRONT = [
  [[], [277], [277, 333], [237, 277, 333], [197, 237, 277, 333]],
  [[], [277], [277, 333], [237, 277, 333], [197, 237, 277, 333]],
  [[], [277], [221, 333], [221, 277, 333], [181, 221, 277, 333]],
  [[], [251], [251, 303], [199, 251, 303]],
  [[], [270], [226, 314]],
  [[], [245]],
  [[]],
];

export interface LifeSceneProps {
  game: GameState;
  /** Expression du joueur. */
  mood: Mood;
}

/** La vie du joueur en une image : son logement, sa voiture et ceux qui la partagent. */
export function LifeScene({ game, mood }: LifeSceneProps) {
  const { home, car, dogSince, abroadUntil } = game.privateLife;
  const isAway = abroadUntil !== null;
  const player = getPlayerLook(game);
  const partner = getGuest('partner', game);
  const children = getChildrenAtHome(game).slice(0, MAX_CHILDREN);
  const isTall = (child: Child) => getChildAge(child, game.month) >= ROW_AGE;
  const tall = children.filter(isTall);
  const small = children.filter((child) => !isTall(child));
  const adults = [
    partner && { id: 'partner', look: partner.look, mood: GUEST_MOODS[mood] },
    player && { id: 'player', look: player, mood },
  ].filter((adult) => adult !== null);
  const row = ROWS[tall.length + adults.length];
  // Les grands enfants entourent leurs parents.
  const leftCount = Math.floor(tall.length / 2);
  const isHouse = getHomeModel(home.homeId).building === 'house';
  const Decor = DECORS[isAway ? 'winter' : isHouse ? 'nature' : 'street'];

  return (
    <svg
      viewBox={`0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}`}
      aria-hidden="true"
      className="size-full"
      style={{ '--accent': 'var(--color-ink)' } as CSSProperties}
    >
      <g className="animate-fade">
        <Decor />
      </g>
      {isAway ? (
        <Belonging name="suitcase" x={56} size={92} />
      ) : (
        // La clé rejoue l'entrée quand le joueur déménage ou change de voiture.
        <>
          <image
            key={home.homeId}
            href={getRenderUrl(`home-${home.homeId}`)}
            x="-2"
            y="8"
            width="184"
            height="138"
            className="animate-enter"
          />
          {car && (
            <image
              key={car.carId}
              href={getRenderUrl(`car-${car.carId}`)}
              x="96"
              y="84"
              width="112"
              height="70"
              className="animate-enter"
            />
          )}
        </>
      )}
      {tall.map((child, index) => (
        <FamilyChild
          key={child.birthMonth}
          child={child}
          game={game}
          center={row[index < leftCount ? index : index + adults.length]}
          mood={GUEST_MOODS[mood]}
        />
      ))}
      {adults.map(({ id, ...adult }, index) => (
        <g key={id} className="animate-enter">
          <Person {...adult} x={getLeft(row[leftCount + index], ADULT_SIZE)} size={ADULT_SIZE} />
        </g>
      ))}
      {small.map((child, index) => (
        <FamilyChild
          key={child.birthMonth}
          child={child}
          game={game}
          center={FRONT[row.length][small.length][index]}
          mood={GUEST_MOODS[mood]}
        />
      ))}
      {dogSince !== null && (
        <Dog x="150" y="112" width="44" height="44" className="animate-enter" />
      )}
    </svg>
  );
}

const getLeft = (center: number, size: number): number => center - (PERSON_WIDTH * size) / 2;

/** Un objet des cartes, posé dans la scène. */
function Belonging({ name, x, size }: { name: string; x: number; size: number }) {
  const Prop = PROPS[name];
  return (
    <g transform={`translate(${x} ${FLOOR - size * 0.96}) scale(${size / 100})`}>
      <g className="animate-enter">
        <Prop />
      </g>
    </g>
  );
}

interface FamilyChildProps {
  child: Child;
  game: GameState;
  center: number;
  mood: Mood;
}

function FamilyChild({ child, game, center, mood }: FamilyChildProps) {
  const age = getChildAge(child, game.month);
  if (age < STANDING_AGE) {
    const left = Math.min(center - CRADLE_SIZE / 2, SCENE_WIDTH - CRADLE_SIZE);
    return <Belonging name="cradle" x={left} size={CRADLE_SIZE} />;
  }
  const size = getHeight(age) * ADULT_SIZE;
  return (
    <g className="animate-enter">
      <Person
        look={getChildLook(child.firstName, age, game.character.appearance)}
        x={getLeft(center, size)}
        size={size}
        mood={mood}
      />
    </g>
  );
}
