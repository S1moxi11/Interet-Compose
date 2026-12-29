import { useState } from 'react';
import { getNetWorth } from '../core/engine';
import { useGameStore } from '../store/gameStore';
import type { GameState } from '../types';
import { Button } from './components/Button';
import { Dialog } from './components/Dialog';
import { Dashboard } from './Dashboard';
import { EventModal, OutcomeModal } from './EventModal';
import { formatEuros, formatGameDate, getAge } from './format';
import { Header } from './Header';
import { Portfolio } from './Portfolio';

type Tab = 'dashboard' | 'portfolio';

const TABS: { id: Tab; label: string }[] = [
  { id: 'dashboard', label: 'Tableau de bord' },
  { id: 'portfolio', label: 'Portefeuille' },
];

export function App() {
  const game = useGameStore((store) => store.game);
  const resolvedEvent = useGameStore((store) => store.resolvedEvent);
  const nextMonth = useGameStore((store) => store.nextMonth);
  const restart = useGameStore((store) => store.restart);

  const [tab, setTab] = useState<Tab>('dashboard');
  const [isEventPostponed, setIsEventPostponed] = useState(false);
  const [isConfirmingRestart, setIsConfirmingRestart] = useState(false);

  const isBankrupt = game.status === 'bankrupt';

  const startOver = () => {
    restart();
    setTab('dashboard');
    setIsEventPostponed(false);
    setIsConfirmingRestart(false);
  };

  const selectTab = (next: Tab) => {
    setTab(next);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="min-h-dvh">
      <Header game={game} onRestart={() => setIsConfirmingRestart(true)} />

      {/* Un onglet à la fois sur mobile, les deux vues côte à côte sur ordinateur. */}
      <main className="mx-auto grid max-w-6xl gap-6 px-4 pt-4 pb-44 lg:grid-cols-[5fr_6fr] lg:items-start lg:px-8 lg:pt-6 lg:pb-12">
        <div className={`lg:sticky lg:top-36 ${tab === 'dashboard' ? '' : 'hidden lg:block'}`}>
          <Dashboard
            game={game}
            onNextMonth={() => {
              nextMonth();
              setIsEventPostponed(false);
            }}
            onOpenEvent={() => setIsEventPostponed(false)}
          />
        </div>
        <div className={tab === 'portfolio' ? '' : 'hidden lg:block'}>
          <Portfolio game={game} />
        </div>
      </main>

      <nav
        aria-label="Vues du jeu"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-2 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => selectTab(id)}
            className={`h-16 border-t-4 text-sm font-semibold ${tab === id ? 'border-ink text-ink' : 'border-transparent text-ink-soft'}`}
          >
            {label}
          </button>
        ))}
      </nav>

      {isConfirmingRestart ? (
        <RestartDialog
          month={game.month}
          onConfirm={startOver}
          onCancel={() => setIsConfirmingRestart(false)}
        />
      ) : isBankrupt ? (
        <BankruptDialog game={game} onRestart={startOver} />
      ) : resolvedEvent ? (
        <OutcomeModal key="outcome" resolved={resolvedEvent} />
      ) : game.pendingEventId && !isEventPostponed ? (
        <EventModal
          key={`${game.pendingEventId}-${game.month}`}
          game={game}
          onPostpone={() => setIsEventPostponed(true)}
        />
      ) : null}
    </div>
  );
}

interface RestartDialogProps {
  month: number;
  onConfirm: () => void;
  onCancel: () => void;
}

function RestartDialog({ month, onConfirm, onCancel }: RestartDialogProps) {
  return (
    <Dialog title="Recommencer une partie ?" onClose={onCancel}>
      <p className="mt-2">
        Ta partie en cours ({formatGameDate(month)}) sera effacée définitivement.
      </p>
      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <Button onClick={onCancel}>Continuer ma partie</Button>
        <Button variant="danger" onClick={onConfirm}>
          Effacer et recommencer
        </Button>
      </div>
    </Dialog>
  );
}

function BankruptDialog({ game, onRestart }: { game: GameState; onRestart: () => void }) {
  return (
    <Dialog title="Faillite" onClose={() => {}}>
      <p className="mt-2 text-pretty">
        Ton découvert dépasse la limite et il ne te reste rien à vendre pour le combler. Tu as tenu{' '}
        {game.month} mois, jusqu’à {getAge(game.month)} ans.
      </p>
      <p className="mt-3">
        Patrimoine net :{' '}
        <span className="font-semibold text-loss tabular-nums">
          {formatEuros(getNetWorth(game))}
        </span>
      </p>
      <p className="mt-3 text-sm text-ink-soft">
        La prochaine fois, garde quelques mois de dépenses sur ton livret : c’est ce qui absorbe les
        coups durs.
      </p>
      <Button variant="primary" className="mt-6 w-full" onClick={onRestart}>
        Nouvelle partie
      </Button>
    </Dialog>
  );
}
