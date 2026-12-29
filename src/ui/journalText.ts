import { GAME_DATA, getLifeGoal } from '../core/engine';
import type { AssetDefinition, JournalEntry, Player } from '../types';
import { formatEuros } from './format';

export interface JournalText {
  title: string;
  detail?: string;
  tone: 'neutral' | 'good' | 'bad';
}

const findAsset = (assetId: string): AssetDefinition | undefined =>
  GAME_DATA.assets.find(({ id }) => id === assetId);

const listUnlockedNames = (level: number): string =>
  GAME_DATA.assets
    .filter(({ unlockLevel }) => unlockLevel === level)
    .map(({ name }) => name)
    .join(', ');

/** Raconte un moment du journal. */
export function describeEntry(entry: JournalEntry, player: Player | null): JournalText {
  switch (entry.kind) {
    case 'start': {
      const profile = GAME_DATA.profiles.find(({ id }) => id === player?.profileId);
      const goal = getLifeGoal(player);
      return {
        title: player ? `${player.firstName} se lance` : 'Le début de l’histoire',
        detail: [
          profile && `${profile.name}, ${formatEuros(entry.cash)} en poche.`,
          goal && `Objectif\u00a0: ${goal.name}.`,
        ]
          .filter(Boolean)
          .join(' '),
        tone: 'neutral',
      };
    }
    case 'choice':
    case 'consequence':
      return { title: entry.text, tone: 'neutral' };
    case 'level-up':
      return {
        title: `Niveau ${entry.level} débloqué`,
        detail: `À ta portée\u00a0: ${listUnlockedNames(entry.level)}.`,
        tone: 'neutral',
      };
    case 'crash':
      return { title: 'Krach en bourse', detail: 'Les marchés s’effondrent.', tone: 'bad' };
    case 'purchase':
      return describePurchase(entry);
    case 'sale':
      return {
        title: describeSale(entry.assetId),
        detail:
          entry.gain >= 0
            ? `${formatEuros(entry.gain)} de gain, frais et impôt déduits.`
            : `${formatEuros(-entry.gain)} de perte, frais compris.`,
        tone: entry.gain >= 0 ? 'good' : 'bad',
      };
    case 'business-failed':
      return {
        title: 'Ton entreprise ferme',
        detail: `Les ${formatEuros(entry.loss)} investis au départ sont perdus.`,
        tone: 'bad',
      };
    case 'goal-reached':
      return {
        title: `Objectif atteint\u00a0: ${GAME_DATA.goals.find(({ id }) => id === entry.goalId)?.name ?? ''}`,
        detail: 'Tu y es. La suite t’appartient.',
        tone: 'good',
      };
    case 'bankruptcy':
      return { title: 'Faillite', detail: 'Il ne reste plus rien à vendre.', tone: 'bad' };
  }
}

function describePurchase(entry: JournalEntry & { kind: 'purchase' }): JournalText {
  const asset = findAsset(entry.assetId);
  const amount = formatEuros(entry.amount);
  switch (asset?.kind) {
    case 'realEstate':
      return {
        title: 'Tu achètes un logement',
        detail:
          entry.borrowed > 0
            ? `${asset.name}, ${amount} dont ${formatEuros(entry.borrowed)} à crédit.`
            : `${asset.name}, ${amount} payés comptant.`,
        tone: 'neutral',
      };
    case 'business':
      return { title: 'Tu crées ton entreprise', detail: `${amount} investis.`, tone: 'neutral' };
    default:
      return {
        title: `Tu investis\u00a0: ${asset?.name ?? 'placement'}`,
        detail: `${amount} placés.`,
        tone: 'neutral',
      };
  }
}

function describeSale(assetId: string): string {
  const asset = findAsset(assetId);
  switch (asset?.kind) {
    case 'realEstate':
      return 'Tu vends un logement';
    case 'business':
      return 'Tu vends ton entreprise';
    default:
      return `Tu vends\u00a0: ${asset?.name ?? 'placement'}`;
  }
}

/** Regroupe le journal par année, du plus récent au plus ancien. */
export function groupByYear(
  journal: JournalEntry[],
  getYear: (month: number) => number,
): { year: number; entries: JournalEntry[] }[] {
  const groups: { year: number; entries: JournalEntry[] }[] = [];
  for (const entry of [...journal].reverse()) {
    const year = getYear(entry.month);
    const last = groups.at(-1);
    if (last?.year === year) {
      last.entries.push(entry);
    } else {
      groups.push({ year, entries: [entry] });
    }
  }
  return groups;
}
