import { useState } from 'react';
import { getPrivateMoves, type PrivateMoveOption } from '../../core/lifeActions';
import { useGameStore } from '../../store/gameStore';
import type { ActionError, GameState } from '../../types';
import { Button } from '../components/Button';
import { OptionList } from '../components/OptionList';
import { Refusal } from '../components/Refusal';
import { Row } from '../components/Row';
import { formatDuration, formatEuros, formatWholePercent } from '../format';
import { ERROR_MESSAGES } from '../messages';
import { describeNextBalance } from './nextBalance';

interface ProjectsPanelProps {
  game: GameState;
  /** Ferme la fiche : l'issue se raconte dans sa propre fenêtre. */
  onDone: () => void;
}

/** Démarches du cœur et de la famille : le joueur voit ses chances avant de se lancer. */
export function ProjectsPanel({ game, onDone }: ProjectsPanelProps) {
  const pursuePrivateMove = useGameStore((store) => store.pursuePrivateMove);
  const [moveId, setMoveId] = useState('');
  const [error, setError] = useState<ActionError | null>(null);
  const options = getPrivateMoves(game);
  const isOpen = ({ monthsLeft, isMissingRoom }: PrivateMoveOption) =>
    monthsLeft === 0 && !isMissingRoom;
  const available = options.filter(isOpen);
  const selected = available.find(({ move }) => move.id === moveId);
  const later = options.filter((option) => !isOpen(option));

  if (options.length === 0) {
    return (
      <p className="mt-4 text-sm text-pretty text-ink-soft">
        Rien à tenter pour l’instant. La vie, elle, garde quelques idées en réserve.
      </p>
    );
  }
  return (
    <div className="mt-5">
      {available.length > 0 && (
        <OptionList
          legend={'Qu’as-tu envie de vivre\u00a0?'}
          options={available.map(({ move }) => ({
            value: move.id,
            name: move.name,
            description: move.description,
          }))}
          selected={moveId}
          onSelect={(id) => {
            setMoveId(id);
            setError(null);
          }}
        />
      )}
      {selected && (
        <dl className="mt-5 animate-rise space-y-1.5 border-t border-line pt-5 text-sm">
          <Row
            label="Chances"
            value={
              selected.chance === 1 ? 'C’est toi qui décides' : formatWholePercent(selected.chance)
            }
          />
          <Row
            label="À payer maintenant"
            value={selected.cost > 0 ? formatEuros(selected.cost) : 'Rien'}
          />
          {selected.nextBalance !== null && (
            <Row {...describeNextBalance(game, selected.nextBalance)} isStrong />
          )}
        </dl>
      )}
      {later.length > 0 && (
        <ul className="mt-4 space-y-1.5 text-sm text-pretty text-ink-soft">
          {later.map(({ move, monthsLeft, isMissingRoom }) => (
            <li key={move.id}>
              {move.name}&nbsp;:{' '}
              {isMissingRoom
                ? 'il te faut d’abord un logement plus grand.'
                : `dans ${formatDuration(monthsLeft)}.`}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <div className="mt-4">
          <Refusal>{ERROR_MESSAGES[error]}</Refusal>
        </div>
      )}
      {available.length > 0 && (
        <Button
          variant="primary"
          className="mt-5 w-full"
          disabled={!selected}
          onClick={() => {
            const refusal = pursuePrivateMove(moveId);
            setError(refusal);
            if (!refusal) {
              onDone();
            }
          }}
        >
          Me lancer
        </Button>
      )}
    </div>
  );
}
