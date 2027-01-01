import { useId } from 'react';
import glossary from '../../data/glossary.json';

/** Notion du glossaire. */
export type Term = keyof typeof glossary;

const BUBBLE_WIDTH = 288;
/** Place à prévoir pour l'explication la plus longue. */
const BUBBLE_MAX_HEIGHT = 200;
/** Distance minimale entre la bulle et le bord de l'écran. */
const SCREEN_MARGIN = 12;
const BUTTON_GAP = 8;

/** Place la bulle au-dessus du bouton : la valeur expliquée reste visible. Sinon, dessous. */
function placeBubble(bubble: HTMLElement): void {
  const button = bubble.previousElementSibling!.getBoundingClientRect();
  const width = Math.min(BUBBLE_WIDTH, window.innerWidth - 2 * SCREEN_MARGIN);
  const maxLeft = window.innerWidth - width - SCREEN_MARGIN;
  const centered = button.left + button.width / 2 - width / 2;
  const isAbove = button.top > BUBBLE_MAX_HEIGHT;
  Object.assign(bubble.style, {
    width: `${width}px`,
    left: `${Math.max(SCREEN_MARGIN, Math.min(maxLeft, centered))}px`,
    top: isAbove ? 'auto' : `${button.bottom + BUTTON_GAP}px`,
    bottom: isAbove ? `${window.innerHeight - button.top + BUTTON_GAP}px` : 'auto',
  });
}

/** Petit « ? » qui explique une notion en deux phrases au plus. */
export function Explain({ term }: { term: Term }) {
  const { title, text } = glossary[term];
  const id = useId();
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={`Comprendre\u00a0: ${title}`}
        // La zone d'appui dépasse largement le dessin, sans prendre de place.
        className="relative inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-ink-soft/50 text-[0.625rem] leading-none font-medium text-ink-soft transition-colors after:absolute after:-inset-3.75 hover:border-ink hover:text-ink"
      >
        ?
      </button>
      {/* Bulle native : elle passe au-dessus des fenêtres et se ferme d'un appui à côté ou avec Échap. */}
      <span
        id={id}
        popover="auto"
        role="note"
        onBeforeToggle={({ newState, currentTarget }) => {
          if (newState === 'open') {
            placeBubble(currentTarget);
          }
        }}
        onToggle={({ newState, currentTarget }) => {
          if (newState === 'open') {
            // Elle ne suit pas la page : mieux vaut la fermer dès que le joueur la fait défiler.
            const close = () => currentTarget.hidePopover();
            window.addEventListener('scroll', close, { capture: true, once: true });
          }
        }}
        className="fixed m-0 rounded-2xl border border-line bg-raised p-4 text-left text-sm font-normal text-pretty text-ink shadow-2xl shadow-black/60 open:animate-pop"
      >
        <span className="block font-medium">{title}</span>
        <span className="mt-1 block text-ink-soft">{text}</span>
      </span>
    </>
  );
}

/** Libellé, suivi de son explication s'il en a une. */
export function Label({ text, term }: { text: string; term?: Term }) {
  return term ? (
    <span className="inline-flex items-center gap-1.5">
      {text}
      <Explain term={term} />
    </span>
  ) : (
    text
  );
}
