import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/** Délai pendant lequel la fenêtre ignore les appuis, pour ne pas répondre par un double appui. */
const TAP_GUARD_MS = 350;

interface DialogProps {
  title: string;
  /** Ligne discrète au-dessus du titre. */
  eyebrow?: ReactNode;
  /** Filet coloré en haut de la fenêtre : bonne occasion ou coup dur. */
  accent?: keyof typeof ACCENTS;
  /** Illustration sur toute la largeur, au-dessus du titre. */
  banner?: ReactNode;
  /** Appelé avec Échap ou le geste retour. */
  onClose: () => void;
  /** Panneau à lire plutôt qu'à répondre : collé à droite sur ordinateur, avec un bouton Fermer. */
  isDrawer?: boolean;
  /** Tiroir plus large, pour régler et pas seulement lire. */
  isWide?: boolean;
  children: ReactNode;
}

const LAYOUTS = {
  modal:
    'max-h-[90dvh] sm:m-auto sm:max-w-lg sm:animate-pop sm:rounded-3xl sm:border sm:p-8',
  drawer:
    'h-[90dvh] max-h-none sm:my-0 sm:mr-0 sm:ml-auto sm:h-dvh sm:animate-drawer sm:rounded-none sm:border-t-0 sm:border-l sm:p-8',
};

const ACCENTS = { neutral: 'border-line', good: 'border-gain/50', bad: 'border-loss/50' };

/** Fenêtre modale native : panneau en bas de l'écran sur mobile, centrée sur ordinateur. */
export function Dialog({
  title,
  eyebrow,
  accent = 'neutral',
  banner,
  onClose,
  isDrawer = false,
  isWide = false,
  children,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    // Le focus va au titre : la touche Entrée ne valide pas un choix par accident.
    titleRef.current?.focus();
    const timer = setTimeout(() => setIsReady(true), TAP_GUARD_MS);
    return () => {
      clearTimeout(timer);
      dialog?.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // Un appui à côté du tiroir le referme ; une question, elle, attend une réponse.
      onClick={(event) => {
        if (isDrawer && event.target === event.currentTarget) {
          onClose();
        }
      }}
      className={`mx-0 mt-auto mb-0 w-full max-w-none animate-sheet overflow-y-auto rounded-t-3xl border-t bg-card p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-ink backdrop:animate-fade backdrop:bg-black/70 backdrop:backdrop-blur-sm ${ACCENTS[accent]} ${LAYOUTS[isDrawer ? 'drawer' : 'modal']} ${isDrawer ? (isWide ? 'sm:max-w-xl' : 'sm:max-w-md') : ''}`}
    >
      {banner && <div className="-mx-6 -mt-6 mb-5 sm:-mx-8 sm:-mt-8 sm:mb-6">{banner}</div>}
      {/* L'en-tête d'un tiroir reste visible : son bouton Fermer sert à tout moment. */}
      <header
        className={
          isDrawer
            ? 'sticky -top-6 z-10 -mx-6 -mt-6 bg-card px-6 pt-6 pb-3 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-4 after:bg-linear-to-b after:from-card sm:-top-8 sm:-mx-8 sm:-mt-8 sm:px-8 sm:pt-8'
            : undefined
        }
      >
        {isDrawer && (
          <button
            type="button"
            onClick={onClose}
            className="float-right -mt-2 -mr-3 min-h-11 rounded-full px-3 text-sm text-ink-soft transition-colors hover:text-ink"
          >
            Fermer
          </button>
        )}
        {eyebrow && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-ink-soft">
            {eyebrow}
          </p>
        )}
        <h2
          id={titleId}
          ref={titleRef}
          tabIndex={-1}
          className="mt-0.5 text-2xl font-semibold tracking-tight text-balance outline-none"
        >
          {title}
        </h2>
      </header>
      <div inert={!isReady}>{children}</div>
    </dialog>
  );
}
