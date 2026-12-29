import type { ReactNode } from 'react';

interface DrawerRowProps {
  title: ReactNode;
  /** Chiffre clé, en face du titre. */
  value: ReactNode;
  subtitle: ReactNode;
  /** Précision sous le chiffre clé. */
  note?: ReactNode;
  /** Ce qui mérite l'attention du joueur, sur sa propre ligne. */
  status?: string | null;
  onOpen: () => void;
}

/** Ligne d'une liste qui ouvre un tiroir. */
export function DrawerRow({ title, value, subtitle, note, status, onOpen }: DrawerRowProps) {
  return (
    <article>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-18 w-full items-center gap-3 rounded-3xl px-5 py-4 text-left transition-colors hover:bg-raised/50"
      >
        <span className="min-w-0 flex-1 tabular-nums">
          <span className="flex items-baseline justify-between gap-4 font-medium">
            <span className="min-w-0">{title}</span>
            <span className="shrink-0">{value}</span>
          </span>
          <span className="mt-0.5 flex items-baseline justify-between gap-4 text-sm">
            <span className="min-w-0 text-ink-soft">{subtitle}</span>
            {note && <span className="shrink-0">{note}</span>}
          </span>
          {status && <span className="mt-1 block text-sm font-medium">{status}</span>}
        </span>
        <svg viewBox="0 0 12 12" aria-hidden="true" className="size-3 shrink-0 text-ink-soft">
          <path
            d="m4.5 2 4 4-4 4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </article>
  );
}
