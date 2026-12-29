/** Valeur affichée pendant un compteur : rapide au début, puis de plus en plus douce. */
export function easeTo(from: number, to: number, progress: number): number {
  if (progress >= 1) {
    return to;
  }
  return from + (to - from) * (1 - (1 - Math.max(0, progress)) ** 4);
}
