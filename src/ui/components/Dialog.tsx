import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/** Délai pendant lequel la fenêtre ignore les appuis, pour ne pas répondre par un double appui. */
const TAP_GUARD_MS = 350;

interface DialogProps {
  title: string;
  eyebrow?: string;
  /** Appelé avec Échap ou le geste retour. */
  onClose: () => void;
  children: ReactNode;
}

/** Fenêtre modale native : panneau en bas de l'écran sur mobile, centrée sur ordinateur. */
export function Dialog({ title, eyebrow, onClose, children }: DialogProps) {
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
      className="mx-0 mt-auto mb-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-ink shadow-2xl backdrop:bg-ink/60 sm:m-auto sm:max-w-lg sm:rounded-3xl sm:p-7"
    >
      {eyebrow && <p className="text-sm font-medium text-ink-soft">{eyebrow}</p>}
      <h2
        id={titleId}
        ref={titleRef}
        tabIndex={-1}
        className="text-2xl font-bold text-balance outline-none"
      >
        {title}
      </h2>
      <div inert={!isReady}>{children}</div>
    </dialog>
  );
}
