import { getExpenseBreakdown, getHomeLoanPayment } from '../../core/privateLife';
import type { GameState } from '../../types';
import { Row } from '../components/Row';
import { formatEuros } from '../format';

/** Du plus clair au plus sombre : chaque part se lit aussi dans la liste, dans le même ordre. */
const SHADES = ['bg-ink', 'bg-ink/70', 'bg-ink/50', 'bg-ink/35', 'bg-ink/25', 'bg-ink/15'];

/** Ce que coûte la vie du joueur chaque mois, poste par poste. */
export function LifeBudget({ game }: { game: GameState }) {
  const costs = getExpenseBreakdown(game);
  const isOwner = game.privateLife.home.purchase !== null;
  const lines = [
    { label: 'Quotidien', amount: costs.daily },
    { label: isOwner ? 'Charges du logement' : 'Loyer', amount: costs.housing },
    { label: 'Crédit du logement', amount: getHomeLoanPayment(game) },
    { label: 'Voiture', amount: costs.car },
    { label: 'Enfants', amount: costs.children },
    { label: 'Chien', amount: costs.dog },
  ].filter(({ amount }) => amount > 0);
  const total = lines.reduce((sum, { amount }) => sum + amount, 0);

  return (
    <section className="mt-8">
      <h3 className="flex items-baseline justify-between gap-4">
        <span className="font-medium">Ta vie, chaque mois</span>
        <span className="text-xl font-semibold tracking-tight tabular-nums">
          {formatEuros(total + costs.temporary)}
        </span>
      </h3>
      <div aria-hidden="true" className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full">
        {lines.map(({ label, amount }, index) => (
          <span
            key={label}
            className={`h-full transition-[width] duration-700 ease-soft ${SHADES[index]}`}
            style={{ width: `${(amount / total) * 100}%` }}
          />
        ))}
      </div>
      <dl className="mt-4 space-y-1.5 text-sm">
        {lines.map(({ label, amount }) => (
          <Row key={label} label={label} value={formatEuros(amount)} />
        ))}
        {Math.abs(costs.temporary) >= 1 && (
          <Row label="Variations passagères" value={formatEuros(costs.temporary)} />
        )}
      </dl>
    </section>
  );
}
