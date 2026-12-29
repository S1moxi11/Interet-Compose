import type { ReactNode } from 'react';
import { useGameStore } from '../../store/gameStore';
import type { ActionResult, GameState } from '../../types';
import { Button } from '../components/Button';
import { ERROR_MESSAGES } from '../messages';

interface DecisionButtonProps {
  game: GameState;
  /** Décision du moteur : elle est d'abord simulée, puis jouée à l'appui. */
  action: (game: GameState) => ActionResult;
  variant?: 'primary' | 'outline' | 'danger';
  /** Masque la raison d'un refus, quand elle est déjà expliquée ailleurs. */
  isSilent?: boolean;
  onDone?: () => void;
  children: ReactNode;
}

/** Bouton grisé tant que le moteur refuse la décision, avec la raison du refus. */
export function DecisionButton({
  game,
  action,
  variant = 'primary',
  isSilent = false,
  onDone,
  children,
}: DecisionButtonProps) {
  const act = useGameStore((store) => store.act);
  const preview = action(game);
  return (
    <div className="space-y-3">
      {!preview.ok && !isSilent && (
        <p role="status" className="text-sm font-medium text-pretty text-loss">
          {ERROR_MESSAGES[preview.error]}
        </p>
      )}
      <Button
        variant={variant}
        className="w-full"
        disabled={!preview.ok}
        onClick={() => {
          if (act(action) === null) {
            onDone?.();
          }
        }}
      >
        {children}
      </Button>
    </div>
  );
}
