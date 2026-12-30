import { GAME_DATA } from '../core/gameData';
import type { GameState, JournalEntry, Player } from '../types';
import { Avatar } from './components/Avatar';
import { Button } from './components/Button';
import { Dialog } from './components/Dialog';
import { formatMonthName, getYear } from './format';
import { describeEntry, groupByYear } from './journalText';

const DOT_COLORS = { neutral: 'bg-ink-soft', good: 'bg-gain', bad: 'bg-loss' };

interface LifeLogProps {
  game: GameState;
  onOpenReport: () => void;
  onClose: () => void;
}

/** Tiroir discret qui raconte le parcours, du plus récent au plus ancien. */
export function LifeLog({ game, onOpenReport, onClose }: LifeLogProps) {
  const { player, journal, retirementReport } = game;
  return (
    <Dialog title="Journal de vie" onClose={onClose} isDrawer>
      {player && <Identity player={player} startAge={game.startAge} />}
      {retirementReport && (
        <Button className="mt-6 w-full" onClick={onOpenReport}>
          Lire mon bilan de retraite
        </Button>
      )}
      {journal.length === 0 ? (
        <p className="mt-6 text-pretty text-ink-soft">
          Ton histoire s’écrit à partir d’aujourd’hui. Les moments marquants apparaîtront ici.
        </p>
      ) : (
        groupByYear(journal, getYear).map(({ year, entries }) => (
          <section key={year} className="mt-8">
            <h3 className="mb-4 text-sm text-ink-soft tabular-nums">{year}</h3>
            <ol className="ml-1 border-l border-line">
              {entries.map((entry, index) => (
                <Moment key={`${entry.month}-${entry.kind}-${index}`} entry={entry} player={player} />
              ))}
            </ol>
          </section>
        ))
      )}
    </Dialog>
  );
}

function Identity({ player, startAge }: { player: Player; startAge: number }) {
  const profile = GAME_DATA.profiles.find(({ id }) => id === player.profileId);
  return (
    <div className="mt-6 flex items-center gap-4">
      <Avatar
        avatarId={player.avatarId}
        firstName={player.firstName}
        className="size-14 text-xl"
      />
      <div className="min-w-0">
        <p className="truncate text-lg font-medium">{player.firstName}</p>
        <p className="text-sm text-ink-soft">
          {profile?.name}, à {startAge} ans
        </p>
      </div>
    </div>
  );
}

function Moment({ entry, player }: { entry: JournalEntry; player: Player | null }) {
  const { title, detail, tone } = describeEntry(entry, player);
  return (
    <li className="relative pb-6 pl-6 last:pb-0">
      <span
        aria-hidden="true"
        className={`absolute top-1.5 -left-[4.5px] size-2 rounded-full ring-4 ring-card ${DOT_COLORS[tone]}`}
      />
      <p className="text-xs text-ink-soft first-letter:uppercase">{formatMonthName(entry.month)}</p>
      <p className="mt-1 font-medium text-pretty">{title}</p>
      {detail && <p className="mt-0.5 text-sm text-pretty text-ink-soft tabular-nums">{detail}</p>}
    </li>
  );
}
