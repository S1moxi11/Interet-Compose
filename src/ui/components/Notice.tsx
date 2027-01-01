import type { ReactNode } from 'react';
import { getRenderUrl } from '../renders';

const TONES = {
  neutral: {
    box: 'border-line bg-raised',
    title: '',
    // Un filet détache le bouton de cette carte, du même gris que lui.
    action: '*:ring-1 *:ring-ink-soft/50 *:ring-inset',
  },
  good: { box: 'border-gain/25 bg-gain-soft', title: 'text-gain', action: '' },
  bad: { box: 'border-loss/25 bg-loss-soft', title: 'text-loss', action: '' },
};

interface NoticeProps {
  title: string;
  tone: keyof typeof TONES;
  children?: ReactNode;
  /** Bouton pour réagir tout de suite. */
  action?: ReactNode;
  /** Image 3D qui célèbre la nouvelle. */
  render?: string | null;
}

/** Nouvelle importante à lire avant de continuer. */
export function Notice({ title, tone, children, action, render }: NoticeProps) {
  return (
    <section
      role="status"
      className={`animate-rise rounded-3xl border px-5 py-4 ${TONES[tone].box}`}
    >
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h2 className={`font-medium text-pretty ${TONES[tone].title}`}>{title}</h2>
          {children && <p className="mt-1 text-sm text-pretty">{children}</p>}
        </div>
        {render && <img src={getRenderUrl(render)} alt="" className="size-20 object-contain" />}
      </div>
      {action && <div className={`mt-4 ${TONES[tone].action}`}>{action}</div>}
    </section>
  );
}
