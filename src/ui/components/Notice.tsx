import type { ReactNode } from 'react';

/** Mauvaise nouvelle à lire avant de continuer. */
export function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      role="status"
      className="animate-rise rounded-3xl border border-loss/25 bg-loss-soft px-5 py-4"
    >
      <h2 className="font-medium text-loss">{title}</h2>
      <p className="mt-1 text-sm text-pretty">{children}</p>
    </section>
  );
}
