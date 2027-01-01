import { getAge } from '../../core/common';
import { getWornItems } from '../../core/character';
import { getMood } from '../../core/mood';
import type { GameState, Mood } from '../../types';
import { Character, type Framing } from './Character';
import type { Look } from './relatives';

/** Fond commun des portraits : assez clair pour détacher des cheveux noirs. */
export const BACKDROP = 'shrink-0 overflow-hidden bg-linear-to-b from-ink-soft/45 to-ink-soft/15';

interface PortraitProps {
  look: Look;
  mood?: Mood;
  framing?: Framing;
  isAnimated?: boolean;
  label?: string;
  /** Taille et arrondi du cadre (classes Tailwind). */
  className?: string;
}

export function Portrait({ look, className = 'size-14 rounded-full', ...props }: PortraitProps) {
  return (
    <span className={`block ${BACKDROP} ${className}`}>
      <Character {...look} {...props} className="size-full" />
    </span>
  );
}

/** Allure actuelle du joueur ; null tant qu'une ancienne partie n'a pas de visage. */
export function getPlayerLook(game: GameState): Look | null {
  const { appearance } = game.character;
  return (
    appearance && {
      appearance,
      items: getWornItems(game.character),
      age: getAge(game.month, game.startAge),
    }
  );
}

type PlayerPortraitProps = Omit<PortraitProps, 'look'> & { game: GameState };

/** Portrait du joueur, avec l'humeur du moment. */
export function PlayerPortrait({ game, mood = getMood(game), ...props }: PlayerPortraitProps) {
  const look = getPlayerLook(game);
  if (look) {
    return <Portrait look={look} mood={mood} {...props} />;
  }
  // Une silhouette sans visage, en attendant que le joueur dessine le sien.
  return (
    <span className={`block ${BACKDROP} ${props.className ?? 'size-14 rounded-full'}`}>
      <svg viewBox="0 0 48 48" aria-hidden="true" className="size-full fill-ink-soft">
        <circle cx="24" cy="19" r="8.5" />
        <path d="M6 48c0-11 8-16.5 18-16.5S42 37 42 48z" />
      </svg>
    </span>
  );
}
