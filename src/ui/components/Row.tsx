import type { ReactNode } from 'react';
import { Label, type Term } from './Explain';

interface RowProps {
  label: string;
  /** Notion à expliquer à côté du libellé. */
  term?: Term;
  value: ReactNode;
  isStrong?: boolean;
}

/** Ligne « libellé, montant » d'un récapitulatif (dans une balise dl). */
export function Row({ label, term, value, isStrong }: RowProps) {
  return (
    <div className={`flex justify-between gap-3 ${isStrong ? 'font-medium' : ''}`}>
      <dt className={isStrong ? '' : 'text-ink-soft'}>
        <Label text={label} term={term} />
      </dt>
      <dd className="text-right tabular-nums">{value}</dd>
    </div>
  );
}
