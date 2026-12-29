import { contributeToGroup } from '../../core/hotelActions';
import { useGameStore } from '../../store/gameStore';
import type { ActionResult, GameState } from '../../types';
import { Button } from '../components/Button';
import { Row } from '../components/Row';
import { formatShortEuros } from '../format';
import { DecisionButton } from './DecisionButton';

interface GroupPaymentProps {
  game: GameState;
  /** Somme à sortir de la trésorerie. */
  amount: number;
  action: (game: GameState) => ActionResult;
  submitLabel: string;
  onDone?: () => void;
}

/** Dépense du groupe. S'il manque de l'argent, le joueur peut apporter la différence. */
export function GroupPayment({ game, amount, action, submitLabel, onDone }: GroupPaymentProps) {
  const act = useGameStore((store) => store.act);
  const treasury = game.hotelGroup?.cash ?? 0;
  // Arrondi à l'euro supérieur : l'apport suffit toujours, malgré les décimales.
  const missing = Math.ceil(amount - treasury);
  const isMissing = amount > treasury && missing > 0;

  return (
    <div className="space-y-4">
      <dl className="space-y-1.5 text-sm">
        <Row label="Trésorerie du groupe" value={formatShortEuros(treasury)} />
        {isMissing && (
          <Row
            label="Il manque"
            value={<span className="text-loss">{formatShortEuros(missing)}</span>}
            isStrong
          />
        )}
      </dl>
      {isMissing ? (
        <>
          <Button
            className="w-full"
            disabled={game.cash < missing}
            onClick={() => act((state) => contributeToGroup(state, missing))}
          >
            Apporter {formatShortEuros(missing)}
          </Button>
          <p className="text-sm text-pretty text-ink-soft">
            {game.cash < missing
              ? `Ton compte courant contient ${formatShortEuros(game.cash)}. Vends un placement, emprunte sur un hôtel, ou laisse le groupe grandir.`
              : 'L’argent vient de ton compte courant. Tu pourras le reprendre sans impôt.'}
          </p>
        </>
      ) : (
        <DecisionButton game={game} action={action} onDone={onDone}>
          {submitLabel}
        </DecisionButton>
      )}
    </div>
  );
}
