/** Les seules fonctions de Node utiles aux tests : pas de quoi ajouter une dépendance. */
declare module 'node:fs' {
  export function readdirSync(
    path: string,
    options?: { recursive: boolean; encoding: 'utf-8' },
  ): string[];
  export function readFileSync(path: string, encoding: 'utf-8'): string;
  export function statSync(path: string): { size: number };
}
