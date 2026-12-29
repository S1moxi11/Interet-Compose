import type { ReactNode } from 'react';

interface RowProps {
  label: string;
  value: ReactNode;
  isStrong?: boolean;
}

/** Ligne « libellé, montant » d'un récapitulatif (dans une balise dl). */
export function Row({ label, value, isStrong }: RowProps) {
  return (
    <div className={`flex justify-between gap-3 ${isStrong ? 'font-medium' : ''}`}>
      <dt className={isStrong ? '' : 'text-ink-soft'}>{label}</dt>
      <dd className="text-right tabular-nums">{value}</dd>
    </div>
  );
}
