import type { ReactNode } from 'react';

/** Montant coloré selon son signe. Le texte doit porter lui-même le + ou le −. */
export function SignedValue({ value, children }: { value: number; children: ReactNode }) {
  const tone = value > 0 ? 'text-gain' : value < 0 ? 'text-loss' : 'text-ink-soft';
  return <span className={tone}>{children}</span>;
}
