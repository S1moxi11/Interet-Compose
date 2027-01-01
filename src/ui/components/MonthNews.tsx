import { suggestAutoInvestTarget } from '../../core/autoInvest';
import { requireById } from '../../core/common';
import { GAME_DATA } from '../../core/gameData';
import type { GameState, JournalEntry } from '../../types';
import { describeEntry, isNews } from '../journalText';
import { getEntryRender } from '../renders';
import { Button } from './Button';
import { Notice } from './Notice';

/** Vrai si ce niveau ouvre au placement automatique une destination qui lui convient mieux. */
function opensBetterTarget(entry: JournalEntry, game: GameState): boolean {
  if (entry.kind !== 'level-up' || !game.autoInvest) {
    return false;
  }
  const { assetId } = suggestAutoInvestTarget(game);
  return (
    assetId !== game.autoInvest.assetId &&
    requireById(GAME_DATA.assets, assetId).unlockLevel === entry.level
  );
}

interface MonthNewsProps {
  game: GameState;
  onOpenAutoInvest?: () => void;
}

/** Moments du journal arrivés ce mois-ci sans décision du joueur. */
export function MonthNews({ game, onOpenAutoInvest }: MonthNewsProps) {
  return game.journal
    .filter((entry) => entry.month === game.month && isNews(entry))
    .map((entry, index) => {
      const { title, detail, tone } = describeEntry(entry, game.player);
      const hasNextStep = onOpenAutoInvest !== undefined && opensBetterTarget(entry, game);
      return (
        <Notice
          key={`${entry.month}-${index}`}
          title={title}
          tone={tone}
          render={getEntryRender(entry)}
          action={hasNextStep && <Button onClick={onOpenAutoInvest}>Choisir la suite</Button>}
        >
          {detail}
          {hasNextStep &&
            ' Ton épargne de précaution est prête\u00a0: ton placement automatique peut viser plus loin.'}
        </Notice>
      );
    });
}
