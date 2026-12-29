import { getNetWorth } from '../core/engine';
import type { GameState, UnlockLevel } from '../types';
import { formatEuros, formatGameDate, getAge } from './format';

const LEVELS: UnlockLevel[] = [1, 2, 3, 4];

interface HeaderProps {
  game: GameState;
  onRestart: () => void;
}

export function Header({ game, onRestart }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 bg-ink pt-[env(safe-area-inset-top)] text-white">
      <div className="mx-auto max-w-6xl px-4 pt-2 pb-3 lg:px-8 lg:pt-3 lg:pb-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm">
            <span className="inline-block font-semibold first-letter:uppercase">
              {formatGameDate(game.month)}
            </span>
            <span className="text-white/70">, {getAge(game.month)} ans</span>
          </p>
          <button
            type="button"
            onClick={onRestart}
            className="-mr-2 min-h-11 rounded-lg px-2 text-sm text-white/80 underline decoration-white/40 underline-offset-4 hover:text-white"
          >
            Recommencer
          </button>
        </div>

        <dl className="grid grid-cols-[1fr_1fr_auto] items-end gap-x-4">
          <Stat label="Compte courant" value={game.cash} />
          <Stat label="Patrimoine net" value={getNetWorth(game)} />
          <div>
            <dt className="text-xs text-white/70">Niveau</dt>
            <dd>
              <span className="text-lg font-bold tabular-nums sm:text-2xl">
                {game.unlockedLevel}
                <span className="text-sm font-medium text-white/70"> / 4</span>
              </span>
              <span className="mt-0.5 flex gap-1" aria-hidden="true">
                {LEVELS.map((level) => (
                  <span
                    key={level}
                    className={`h-1 w-3 rounded-full ${level <= game.unlockedLevel ? 'bg-sun' : 'bg-white/25'}`}
                  />
                ))}
              </span>
            </dd>
          </div>
        </dl>
      </div>
    </header>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="min-w-0 pb-1.5">
      <dt className="text-xs text-white/70">{label}</dt>
      <dd
        className={`text-lg font-bold whitespace-nowrap tabular-nums sm:text-2xl ${value < 0 ? 'text-[#ffa9a3]' : ''}`}
      >
        {formatEuros(value)}
      </dd>
    </div>
  );
}
