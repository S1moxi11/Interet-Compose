import type { ReactNode } from 'react';
import { formatShortEuros, formatSignedShortEuros } from '../format';
import { AnimatedNumber } from './AnimatedNumber';

/** Aspect commun des cartes du jeu. */
export const CARD = 'rounded-3xl border border-line bg-card p-5 sm:p-6';

interface Line {
  label: string;
  amount: number;
}

/** Garde les lignes utiles : une ligne à 0 n'apprend rien au joueur. */
export const nonZero = (lines: Line[]): Line[] => lines.filter(({ amount }) => amount !== 0);

interface BudgetCardProps {
  title: string;
  net: number;
  netLabel: string;
  income: Line[];
  spending: Line[];
  footnote?: ReactNode;
  /** Ligne qui occupe tout le bas de la carte. */
  footer?: ReactNode;
}

/** Bilan d'un mois : ce qui reste, puis le détail des entrées et des sorties. */
export function BudgetCard({
  title,
  net,
  netLabel,
  income,
  spending,
  footnote,
  footer,
}: BudgetCardProps) {
  return (
    <section className={CARD} aria-live="polite">
      <h2 className="text-sm text-ink-soft">{title}</h2>
      <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
        <span
          className={`text-3xl font-semibold tracking-tight ${net < 0 ? 'text-loss' : 'text-gain'}`}
        >
          <AnimatedNumber value={net} format={formatSignedShortEuros} />
        </span>
        <span className="text-sm text-ink-soft">{netLabel}</span>
      </p>
      <div className="mt-6 grid gap-6 sm:grid-cols-2 sm:gap-8">
        <LineList title="Revenus" lines={income} />
        <LineList title="Dépenses" lines={spending} />
      </div>
      {footnote && (
        <p className="mt-5 border-t border-line pt-4 text-sm text-pretty text-ink-soft">{footnote}</p>
      )}
      {footer && (
        <div className="-mx-5 mt-5 -mb-5 border-t border-line sm:-mx-6 sm:-mb-6">{footer}</div>
      )}
    </section>
  );
}

function LineList({ title, lines }: { title: string; lines: Line[] }) {
  const total = lines.reduce((sum, { amount }) => sum + amount, 0);
  return (
    <div>
      <h3 className="flex justify-between border-b border-line pb-2 font-medium">
        <span>{title}</span>
        <span className="tabular-nums">{formatShortEuros(total)}</span>
      </h3>
      <dl className="mt-2.5 space-y-1.5 text-sm">
        {lines.map(({ label, amount }) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="tabular-nums">{formatShortEuros(amount)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
