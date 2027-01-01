import type { GameState } from '../../types';
import { describeEntry, isNews } from '../journalText';
import { getEntryRender } from '../renders';
import { Notice } from './Notice';

/** Moments du journal arrivés ce mois-ci sans décision du joueur. */
export function MonthNews({ game }: { game: GameState }) {
  return game.journal
    .filter((entry) => entry.month === game.month && isNews(entry))
    .map((entry, index) => {
      const { title, detail, tone } = describeEntry(entry, game.player);
      return (
        <Notice
          key={`${entry.month}-${index}`}
          title={title}
          tone={tone}
          render={getEntryRender(entry)}
        >
          {detail}
        </Notice>
      );
    });
}
