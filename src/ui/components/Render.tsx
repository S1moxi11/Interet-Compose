import { getRenderUrl } from '../renders';

interface RenderProps {
  /** Nom de l'image dans `public/assets/`, sans son extension. */
  name: string;
  className?: string;
}

/** Image 3D sur fond anthracite. Décorative : le texte voisin dit la même chose. */
export const Render = ({ name, className = '' }: RenderProps) => (
  <div
    className={`h-40 rounded-2xl bg-linear-to-b from-ink-soft/30 to-ink-soft/10 p-2 sm:h-48 ${className}`}
  >
    {/* La clé rejoue l'apparition quand l'image change. */}
    <img
      key={name}
      src={getRenderUrl(name)}
      alt=""
      decoding="async"
      className="size-full animate-rise object-contain"
    />
  </div>
);
