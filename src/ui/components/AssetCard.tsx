import type { ReactNode } from 'react';

interface AssetCardProps {
  name: string;
  description: string;
  /** Valeur détenue, affichée en grand à droite du nom. */
  value?: string;
  children?: ReactNode;
}

export function AssetCard({ name, description, value, children }: AssetCardProps) {
  return (
    <article className="rounded-2xl bg-white p-5">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-lg font-bold">{name}</h3>
        {value && <p className="shrink-0 text-lg font-bold tabular-nums">{value}</p>}
      </div>
      <p className="mt-1 text-sm text-pretty text-ink-soft">{description}</p>
      {children}
    </article>
  );
}

/** Caractéristiques d'un actif, sur deux colonnes. */
export function Facts({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
      {items.map(({ label, value }) => (
        <div key={label}>
          <dt className="text-xs text-ink-soft">{label}</dt>
          <dd className="font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Montant coloré selon son signe, avec un + ou un − explicite. */
export function SignedValue({ value, children }: { value: number; children: ReactNode }) {
  const tone = value > 0 ? 'text-gain' : value < 0 ? 'text-loss' : '';
  return <span className={tone}>{children}</span>;
}
