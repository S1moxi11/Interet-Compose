import type { ReactNode } from 'react';

interface AvatarStyle {
  id: string;
  /** Nom lu par les lecteurs d'écran. */
  label: string;
  /** Absent : l'avatar montre l'initiale du prénom. */
  icon?: ReactNode;
  isFilled?: boolean;
}

/** Que des dessins sobres, en noir et blanc : la couleur est réservée aux gains et aux pertes. */
export const AVATARS: AvatarStyle[] = [
  { id: 'initial-light', label: 'Initiale claire', isFilled: true },
  { id: 'initial-dark', label: 'Initiale sombre' },
  { id: 'mountain', label: 'Montagne', icon: <path d="M3 18 9.5 7l4 6.5 2-3L21 18z" /> },
  {
    id: 'compass',
    label: 'Boussole',
    icon: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="m15.5 8.5-2 5-5 2 2-5z" />
      </>
    ),
  },
  { id: 'leaf', label: 'Feuille', icon: <path d="M7 17C3.5 10 10 5 19.5 4.5 19 14 14 20.5 7 17zm-2.5 3C7 15 10 12 14 10" /> },
  {
    id: 'wave',
    label: 'Vague',
    icon: <path d="M3 9.5c3-3.5 6-3.5 9 0s6 3.5 9 0M3 15.5c3-3.5 6-3.5 9 0s6 3.5 9 0" />,
  },
];

interface AvatarProps {
  avatarId: string;
  firstName: string;
  /** Taille du cercle et du texte (classes Tailwind). */
  className?: string;
}

export function Avatar({ avatarId, firstName, className = 'size-9 text-sm' }: AvatarProps) {
  const style = AVATARS.find(({ id }) => id === avatarId) ?? AVATARS[0];
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${style.isFilled ? 'bg-ink text-canvas' : 'bg-raised text-ink'} ${className}`}
    >
      {style.icon ? (
        <svg
          viewBox="0 0 24 24"
          className="size-[55%]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {style.icon}
        </svg>
      ) : (
        // Découpe par caractère complet, pour les lettres accentuées composées.
        ([...firstName.trim()][0]?.toLocaleUpperCase('fr-FR') ?? '?')
      )}
    </span>
  );
}
