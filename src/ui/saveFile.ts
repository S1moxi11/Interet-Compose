import { getAge } from '../core/common';
import { getNetWorth } from '../core/wealth';
import { parseSave, serializeSave, type ImportError, type ImportResult } from '../store/saves';
import type { GameState } from '../types';
import { formatGameDate, formatShortEuros, getYear } from './format';
import { describeEntry } from './journalText';

export const IMPORT_ERRORS: Record<ImportError, string> = {
  'not-a-save': 'Ce fichier n’est pas une partie du jeu.',
  'newer-version': 'Cette partie vient d’une version plus récente du jeu. Recharge la page, puis réessaie.',
  'damaged-save': 'Ce fichier est abîmé ou incomplet. Ta partie en cours n’a pas changé.',
};

/** « interet-compose-camille-2041-03.json » */
export function getSaveFileName({ player, month }: GameState): string {
  const name = (player?.firstName ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const date = `${getYear(month)}-${String((month % 12) + 1).padStart(2, '0')}`;
  return ['interet-compose', name, date].filter(Boolean).join('-') + '.json';
}

/** « Camille, 36 ans, mars 2041. Niveau 4, 245 000 € de patrimoine. » */
export function describeSave(game: GameState): string {
  const { player, month, startAge, unlockedLevel } = game;
  const who = [player?.firstName, `${getAge(month, startAge)}\u00a0ans`, formatGameDate(month)];
  return `${who.filter(Boolean).join(', ')}. Niveau ${unlockedLevel}, ${formatShortEuros(getNetWorth(game))} de patrimoine.`;
}

/** Fait enregistrer la partie dans un fichier par le navigateur. */
export function downloadSave(game: GameState): void {
  const url = URL.createObjectURL(new Blob([serializeSave(game)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = getSaveFileName(game);
  link.click();
  // Le téléchargement a déjà commencé : l'adresse temporaire ne sert plus.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Lit un fichier et vérifie que l'interface saura aussi raconter la partie. */
export function readSaveText(text: string): ImportResult {
  const result = parseSave(text);
  if (!result.ok) {
    return result;
  }
  const { journal, player } = result.game;
  return journal.every((entry) => describeEntry(entry, player)?.title)
    ? result
    : { ok: false, error: 'damaged-save' };
}
