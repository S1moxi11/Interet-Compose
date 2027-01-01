import { getMonthlyBalance } from '../../core/wealth';
import type { GameState } from '../../types';
import { formatEuros } from '../format';

/**
 * Ce qu'une décision durable laissera chaque mois au joueur, à côté de ce qui lui reste aujourd'hui.
 * Le libellé dit déjà si le budget tient : la couleur ne fait que le souligner.
 */
export function describeNextBalance(game: GameState, next: number) {
  const isShort = Math.round(next) < 0;
  return {
    label: isShort ? 'Il te manquera par mois' : 'Il te restera par mois',
    value: (
      <>
        <span className={isShort ? 'text-loss' : ''}>{formatEuros(Math.abs(next))}</span>
        <span className="block text-xs font-normal whitespace-nowrap text-ink-soft">
          {formatEuros(getMonthlyBalance(game))} aujourd’hui
        </span>
      </>
    ),
  };
}
