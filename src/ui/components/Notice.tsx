import type { ReactNode } from 'react';

const TONES = {
  neutral: { box: 'border-line bg-raised', title: '' },
  good: { box: 'border-gain/25 bg-gain-soft', title: 'text-gain' },
  bad: { box: 'border-loss/25 bg-loss-soft', title: 'text-loss' },
};

interface NoticeProps {
  title: string;
  tone: keyof typeof TONES;
  children?: ReactNode;
  /** Bouton pour réagir tout de suite. */
  action?: ReactNode;
}

/** Nouvelle importante à lire avant de continuer. */
export function Notice({ title, tone, children, action }: NoticeProps) {
  return (
    <section
      role="status"
      className={`animate-rise rounded-3xl border px-5 py-4 ${TONES[tone].box}`}
    >
      <h2 className={`font-medium text-pretty ${TONES[tone].title}`}>{title}</h2>
      {children && <p className="mt-1 text-sm text-pretty">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </section>
  );
}
