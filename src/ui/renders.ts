import type { JournalEntry } from '../types';

/**
 * Adresse d'une image 3D de `public/assets/`, fabriquée par `tools/blender/`. Elle reste relative :
 * le jeu vit aussi dans un sous-dossier.
 */
export const getRenderUrl = (name: string): string =>
  `${import.meta.env.BASE_URL}assets/${name}.webp`;

/** Rendu d'un hôtel selon ses étoiles ; au-delà de cinq, c'est un palace. */
export const getHotelRender = (stars: number): string =>
  stars <= 2 ? 'hotel-inn' : stars <= 4 ? 'hotel-grand' : 'hotel-palace';

/** Image d'un moment du journal, pour les seules étapes qui changent le décor de la partie. */
export function getEntryRender(entry: JournalEntry): string | null {
  switch (entry.kind) {
    case 'moved':
      return `home-${entry.homeId}`;
    case 'car':
      return `car-${entry.carId}`;
    case 'hotel-opened':
    case 'hotel-upgraded':
      return getHotelRender(entry.stars);
    case 'laurels':
      return entry.isGain ? 'laurels' : null;
    default:
      return null;
  }
}
