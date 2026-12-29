import { useMemo, useState } from 'react';
import { getHistory, getNetWorth } from '../core/engine';
import { useGameStore } from '../store/gameStore';
import type { GameState } from '../types';
import { Button } from './components/Button';
import { Dialog } from './components/Dialog';
import { Dashboard } from './Dashboard';
import { EventModal, OutcomeModal } from './EventModal';
import { formatEuros, getAge } from './format';
import { Header } from './Header';
import { LifeLog } from './LifeLog';
import { Portfolio } from './Portfolio';

type Tab = 'dashboard' | 'portfolio';

const TABS: { id: Tab; label: string }[] = [
  { id: 'dashboard', label: 'Tableau de bord' },
  { id: 'portfolio', label: 'Portefeuille' },
];

interface GameProps {
  game: GameState;
  onRestart: () => void;
}

/** Partie en cours : en-tête, onglets et fenêtres. */
export function Game({ game, onRestart }: GameProps) {
  const resolvedEvent = useGameStore((store) => store.resolvedEvent);
  const nextMonth = useGameStore((store) => store.nextMonth);

  const [tab, setTab] = useState<Tab>('dashboard');
  const [isEventPostponed, setIsEventPostponed] = useState(false);
  const [isJournalOpen, setIsJournalOpen] = useState(false);

  const history = useMemo(() => getHistory(game), [game]);
  const isBankrupt = game.status === 'bankrupt';
  const isEventPending = game.pendingEventId !== null;

  const selectTab = (next: Tab) => {
    setTab(next);
    window.scrollTo({ top: 0 });
  };

  const mainButton = (
    <Button
      variant="primary"
      className="min-h-14 w-full px-8 text-base"
      onClick={() => {
        if (!isEventPending) {
          nextMonth();
        }
        setIsEventPostponed(false);
      }}
    >
      {isEventPending ? 'Répondre à l’événement' : 'Passer au mois suivant'}
    </Button>
  );

  return (
    <div className="min-h-dvh">
      <Header
        game={game}
        onOpenJournal={() => setIsJournalOpen(true)}
        onRestart={onRestart}
        action={mainButton}
      />

      {/* Un onglet à la fois sur mobile, les deux vues côte à côte sur ordinateur. */}
      <main className="mx-auto grid max-w-6xl gap-8 px-5 pt-3 pb-48 lg:grid-cols-2 lg:items-start lg:px-8 lg:pt-6 lg:pb-16">
        {/* L'animation repart à chaque fois qu'un onglet caché réapparaît. */}
        <div className={`min-w-0 animate-rise ${tab === 'dashboard' ? '' : 'hidden lg:block'}`}>
          <Dashboard game={game} history={history} />
        </div>
        <div className={`min-w-0 animate-rise ${tab === 'portfolio' ? '' : 'hidden lg:block'}`}>
          <Portfolio game={game} history={history} />
        </div>
      </main>

      {/* Sur mobile, le bouton reste au même endroit, sous le pouce, au-dessus du menu. */}
      {tab === 'dashboard' && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 bg-linear-to-t from-canvas from-60% px-5 pt-10 pb-3 lg:hidden">
          {mainButton}
        </div>
      )}

      <nav
        aria-label="Vues du jeu"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-2 border-t border-line bg-canvas pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <span
          aria-hidden="true"
          className={`absolute -top-px left-0 flex w-1/2 justify-center transition-transform duration-400 ease-soft ${tab === 'portfolio' ? 'translate-x-full' : ''}`}
        >
          <span className="h-0.5 w-12 rounded-full bg-ink" />
        </span>
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => selectTab(id)}
            className={`h-16 text-sm font-medium transition-colors duration-300 ${tab === id ? 'text-ink' : 'text-ink-soft'}`}
          >
            {label}
          </button>
        ))}
      </nav>

      {isJournalOpen ? (
        <LifeLog game={game} onClose={() => setIsJournalOpen(false)} />
      ) : isBankrupt ? (
        <BankruptDialog game={game} onRestart={onRestart} onOpenJournal={() => setIsJournalOpen(true)} />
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

interface BankruptDialogProps {
  game: GameState;
  onRestart: () => void;
  onOpenJournal: () => void;
}

function BankruptDialog({ game, onRestart, onOpenJournal }: BankruptDialogProps) {
  return (
    <Dialog title="Faillite" onClose={() => {}}>
      <p className="mt-2 text-pretty">
        Ton découvert dépasse la limite et il ne te reste rien à vendre pour le combler. Tu as tenu{' '}
        {game.month} mois, jusqu’à {getAge(game.month, game.startAge)} ans.
      </p>
      <p className="mt-3">
        Patrimoine net :{' '}
        <span className="font-medium text-loss tabular-nums">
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
      <Button className="mt-2 w-full" onClick={onOpenJournal}>
        Relire mon parcours
      </Button>
    </Dialog>
  );
}
