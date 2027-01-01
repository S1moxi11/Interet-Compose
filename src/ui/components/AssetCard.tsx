import { useId, useState, type ReactNode } from 'react';
import { formatShortEuros } from '../format';
import { AnimatedNumber } from './AnimatedNumber';
import { Sparkline } from './Chart';
import { Label, type Term } from './Explain';

/** Liste d'actifs dans une seule carte, séparés par un filet. */
export function AssetList({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-line rounded-3xl border border-line bg-card">{children}</div>
  );
}

interface ExpandableRowProps {
  title: string;
  /** Ligne discrète sous le nom. */
  subtitle?: ReactNode;
  /** Partie droite de la ligne. */
  aside: ReactNode;
  isOpenAtFirst?: boolean;
  children: ReactNode;
}

/** Ligne qui s'ouvre d'un appui pour montrer le détail. */
export function ExpandableRow({
  title,
  subtitle,
  aside,
  isOpenAtFirst = false,
  children,
}: ExpandableRowProps) {
  const [isOpen, setIsOpen] = useState(isOpenAtFirst);
  const contentId = useId();

  return (
    <article>
      <h3>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={contentId}
          onClick={() => setIsOpen(!isOpen)}
          className="flex min-h-18 w-full items-center gap-2 rounded-3xl px-5 py-4 sm:gap-3 text-left transition-colors hover:bg-raised/50"
        >
          <span className="min-w-0 flex-1">
            <span className="block font-medium text-pretty wrap-anywhere">{title}</span>
            {subtitle && (
              <span className="mt-0.5 block text-sm text-ink-soft tabular-nums">{subtitle}</span>
            )}
          </span>
          {aside}
          <Chevron isOpen={isOpen} />
        </button>
      </h3>
      <div id={contentId}>
        {isOpen && <div className="animate-rise px-5 pt-1 pb-6">{children}</div>}
      </div>
    </article>
  );
}

function Chevron({ isOpen }: { isOpen: boolean }) {
  return (
    <svg
      viewBox="0 0 12 12"
      aria-hidden="true"
      className={`size-3 shrink-0 text-ink-soft transition-transform duration-300 ease-soft ${isOpen ? 'rotate-180' : ''}`}
    >
      <path
        d="M2 4.5 6 8.5l4-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface AssetCardProps {
  name: string;
  description: string;
  subtitle: ReactNode;
  /** Valeur détenue, en euros. */
  value: number;
  /** Précision sous la valeur, par exemple le gain. */
  note?: ReactNode;
  /** Prix récents, pour la mini-courbe. */
  recentPrices?: number[];
  isOpenAtFirst?: boolean;
  children: ReactNode;
}

export function AssetCard({
  name,
  description,
  subtitle,
  value,
  note,
  recentPrices,
  isOpenAtFirst,
  children,
}: AssetCardProps) {
  return (
    <ExpandableRow
      title={name}
      subtitle={subtitle}
      isOpenAtFirst={isOpenAtFirst}
      aside={
        <>
          {recentPrices && <Sparkline values={recentPrices} />}
          <span className="min-w-18 shrink-0 text-right tabular-nums">
            <span className={`block font-medium ${value === 0 ? 'text-ink-soft' : ''}`}>
              <AnimatedNumber value={value} format={formatShortEuros} />
            </span>
            {note && <span className="mt-0.5 block text-sm">{note}</span>}
          </span>
        </>
      }
    >
      <p className="text-sm text-pretty text-ink-soft">{description}</p>
      {children}
    </ExpandableRow>
  );
}

interface Fact {
  label: string;
  /** Notion à expliquer à côté du libellé. */
  term?: Term;
  value: ReactNode;
}

/** Caractéristiques d'un actif, sur deux ou trois colonnes. */
export function Facts({ items }: { items: Fact[] }) {
  return (
    <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
      {items.map(({ label, term, value }) => (
        <div key={label}>
          <dt className="text-xs text-ink-soft">
            <Label text={label} term={term} />
          </dt>
          <dd className="mt-0.5 font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
