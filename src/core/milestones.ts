import type { GameData, GameState, JournalEvent, MonthlySnapshot } from '../types';
import { getHistory, getNetWorth, getSavedMoney } from './wealth';

// Étapes du patrimoine : des sommes rondes à franchir, et le jour où l'argent a gagné plus que le joueur.

/**
 * Premier mois connu où le patrimoine valait au moins cette somme. Une partie dont le début est
 * perdu ne sait pas dire quand elle a franchi les sommes qu'elle possédait déjà.
 */
const findFirst = (history: MonthlySnapshot[], amount: number): MonthlySnapshot | undefined => {
  const index = history.findIndex(({ netWorth }) => netWorth >= amount);
  return index > 0 || history[index]?.month === 0 ? history[index] : undefined;
};

/** Plus grande somme ronde atteinte pour la première fois ce mois-ci ; null s'il n'y en a pas. */
export function findMilestone(
  before: GameState,
  after: GameState,
  data: GameData,
): JournalEvent | null {
  const { milestones } = data.wealth;
  const netWorth = getNetWorth(after, data);
  // Le capital de départ n'est pas un exploit : il compte comme déjà atteint.
  const past = before.history.length > 0 ? before.history : getHistory(before, data);
  const best = Math.max(...past.map((snapshot) => snapshot.netWorth));
  const celebrated = before.journal.map((entry) => (entry.kind === 'milestone' ? entry.amount : 0));
  const index = milestones.findLastIndex(
    (amount) => amount <= netWorth && amount > Math.max(best, ...celebrated),
  );
  if (index === -1) {
    return null;
  }

  const amount = milestones[index];
  const previous = milestones[index - 1] ?? 0;
  const { history } = after;
  const start = findFirst(history, previous);
  const step = amount - previous;
  const first = previous > 0 && milestones.includes(step) ? findFirst(history, step) : undefined;
  return {
    kind: 'milestone',
    amount,
    previous,
    months: start ? after.month - start.month : null,
    gained:
      start?.saved === undefined
        ? null
        : netWorth - start.netWorth - (getSavedMoney(after) - start.saved),
    firstMonths: start && first && first.month > 0 ? first.month : null,
  };
}

/** Le jour où les placements ont rapporté plus que ce que le joueur a mis de côté, une fois par partie. */
export function findTippingPoint(
  before: GameState,
  after: GameState,
  data: GameData,
): JournalEvent | null {
  const netWorth = getNetWorth(after, data);
  const saved = getSavedMoney(after);
  const gained = netWorth - saved;
  return saved > 0 &&
    gained > saved &&
    netWorth >= data.wealth.milestones[0] &&
    !before.journal.some(({ kind }) => kind === 'tipping-point')
    ? { kind: 'tipping-point', saved, gained }
    : null;
}
