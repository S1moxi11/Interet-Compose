import { useEffect, useMemo, useState } from 'react';
import { isAutoInvestBlocked } from '../core/autoInvest';
import { getAge, hasFreshMemory } from '../core/common';
import { isBankAlarmed } from '../core/engine';
import { GAME_DATA } from '../core/gameData';
import { isAssetUnlocked } from '../core/unlocks';
import { getHistory, getNetWorth } from '../core/wealth';
import { useGameStore } from '../store/gameStore';
import type { GameState } from '../types';
import { AutoInvest } from './AutoInvest';
import { Button } from './components/Button';
import { Dialog } from './components/Dialog';
import { PillTabs } from './components/PillTabs';
import { Dashboard } from './Dashboard';
import { EventModal, OutcomeModal } from './EventModal';
import { formatEuros } from './format';
import { Header } from './Header';
import { HotelsView } from './hotels/HotelsView';
import { LifeLog } from './LifeLog';
import { Portfolio } from './Portfolio';
import { ProfileDrawer, type ProfileTab } from './profile/ProfileDrawer';
import { RetirementNotice, RetirementReport } from './RetirementReport';
import { preloadScenes } from './scenes/SceneBanner';
import { Settings } from './Settings';

type Tab = 'dashboard' | 'portfolio' | 'hotels';
type Panel = 'profile' | 'auto-invest' | 'journal' | 'report' | 'settings';

const FINANCE_TABS: { id: Tab; label: string }[] = [
  { id: 'dashboard', label: 'Tableau de bord' },
  { id: 'portfolio', label: 'Portefeuille' },
];
const HOTELS_TAB: { id: Tab; label: string } = { id: 'hotels', label: 'Hôtels' };

/** L'onglet Hôtels apparaît quand le groupe hôtelier se débloque. */
const getTabs = ({ unlockedLevel }: GameState) =>
  GAME_DATA.assets.some(
    (asset) => asset.kind === 'hotelGroup' && isAssetUnlocked(asset, unlockedLevel),
  )
    ? [...FINANCE_TABS, HOTELS_TAB]
    : FINANCE_TABS;

/** Le bilan de retraite est proposé pendant un an ; ensuite, il reste dans le journal de vie. */
const REPORT_NEWS_MONTHS = 12;

/** Vrai si l'écran a quelque chose d'important à dire en haut de page. */
const needsAttention = (before: GameState, after: GameState): boolean =>
  hasFreshMemory(after) ||
  isBankAlarmed(after) ||
  (isAutoInvestBlocked(after) && !isAutoInvestBlocked(before));

interface GameProps {
  game: GameState;
  onRestart: () => void;
}

/** Partie en cours : en-tête, onglets et fenêtres. */
export function Game({ game, onRestart }: GameProps) {
  const resolvedEvent = useGameStore((store) => store.resolvedEvent);
  const nextMonth = useGameStore((store) => store.nextMonth);
  const skipMonths = useGameStore((store) => store.skipMonths);

  const [tab, setTab] = useState<Tab>('dashboard');
  const [isEventPostponed, setIsEventPostponed] = useState(false);
  const [openPanel, setOpenPanel] = useState<Panel | null>(null);
  const [profileTab, setProfileTab] = useState<ProfileTab>('life');
  const [hasReadReport, setHasReadReport] = useState(false);

  useEffect(preloadScenes, []);
  const history = useMemo(() => getHistory(game), [game]);
  const report = game.retirementReport;
  const isBankrupt = game.status === 'bankrupt';
  const isEventPending = game.pendingEventId !== null;
  const tabs = getTabs(game);
  const tabIndex = tabs.findIndex(({ id }) => id === tab);

  const openJournal = () => setOpenPanel('journal');
  const openAutoInvest = () => setOpenPanel('auto-invest');
  const closePanel = () => setOpenPanel(null);
  const openProfile = (tab: ProfileTab) => {
    setProfileTab(tab);
    setOpenPanel('profile');
  };
  const openReport = () => {
    setOpenPanel('report');
    setHasReadReport(true);
  };

  const selectTab = (next: Tab) => {
    setTab(next);
    window.scrollTo({ top: 0 });
  };

  /** Fait passer le temps, puis remonte l'écran là où s'affichent les nouvelles importantes. */
  const passTime = (advance: () => void) => {
    advance();
    setIsEventPostponed(false);
    const after = useGameStore.getState().game;
    if (after && needsAttention(game, after)) {
      window.scrollTo({ top: 0 });
    }
  };

  const timeControls = (
    <div className="flex gap-2">
      <Button
        variant="primary"
        className="min-h-14 flex-1 text-base whitespace-nowrap lg:px-8"
        onClick={() => (isEventPending ? setIsEventPostponed(false) : passTime(nextMonth))}
      >
        {isEventPending ? 'Répondre à l’événement' : 'Passer au mois suivant'}
      </Button>
      <FastForwardButton isDisabled={isEventPending} onClick={() => passTime(skipMonths)} />
    </div>
  );

  return (
    <div className="min-h-dvh">
      <Header
        game={game}
        onOpenProfile={() => openProfile('life')}
        onOpenJournal={openJournal}
        onOpenSettings={() => setOpenPanel('settings')}
        navigation={
          tabs.length > FINANCE_TABS.length && (
            <PillTabs
              label="Vues du jeu"
              options={[
                { value: 'finance', label: 'Finances' },
                { value: 'hotels', label: HOTELS_TAB.label },
              ]}
              selected={tab === 'hotels' ? 'hotels' : 'finance'}
              onSelect={(view) => selectTab(view === 'hotels' ? 'hotels' : 'dashboard')}
            />
          )
        }
        action={timeControls}
      />

      <main className="mx-auto max-w-6xl px-5 pt-3 pb-48 lg:px-8 lg:pt-6 lg:pb-16">
        {report && !hasReadReport && game.month - report.month < REPORT_NEWS_MONTHS && (
          <div className="mb-6">
            <RetirementNotice game={game} report={report} onOpen={openReport} />
          </div>
        )}
        {tab === 'hotels' ? (
          <div className="animate-rise">
            <HotelsView game={game} />
          </div>
        ) : (
          // Un onglet à la fois sur mobile, les deux vues côte à côte sur ordinateur.
          <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
            {/* L'animation repart à chaque fois qu'un onglet caché réapparaît. */}
            <div className={`min-w-0 animate-rise ${tab === 'dashboard' ? '' : 'hidden lg:block'}`}>
              <Dashboard
                game={game}
                history={history}
                onOpenHotels={() => selectTab('hotels')}
                onOpenProfile={openProfile}
                onOpenAutoInvest={openAutoInvest}
              />
            </div>
            <div className={`min-w-0 animate-rise ${tab === 'portfolio' ? '' : 'hidden lg:block'}`}>
              <Portfolio
                game={game}
                history={history}
                onOpenHotels={() => selectTab('hotels')}
                onOpenAutoInvest={openAutoInvest}
              />
            </div>
          </div>
        )}
      </main>

      {/* Sur mobile, le bouton reste au même endroit, sous le pouce, au-dessus du menu.
          Il s'efface là où un formulaire a déjà son bouton principal. */}
      {(tab === 'dashboard' || (tab === 'hotels' && game.hotelGroup)) && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 bg-linear-to-t from-canvas from-60% px-5 pt-10 pb-3 lg:hidden">
          <div className="pointer-events-auto">{timeControls}</div>
        </div>
      )}

      <nav
        aria-label="Vues du jeu"
        className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-canvas pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <span
          aria-hidden="true"
          className="absolute -top-px left-0 flex justify-center transition-[translate] duration-400 ease-soft"
          style={{ width: `${100 / tabs.length}%`, translate: `${tabIndex * 100}%` }}
        >
          <span className="h-0.5 w-12 rounded-full bg-ink" />
        </span>
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => selectTab(id)}
            className={`h-16 flex-1 text-sm font-medium transition-colors duration-300 ${tab === id ? 'text-ink' : 'text-ink-soft'}`}
          >
            {label}
          </button>
        ))}
      </nav>

      {openPanel === 'profile' ? (
        <ProfileDrawer game={game} initialTab={profileTab} onClose={closePanel} />
      ) : openPanel === 'auto-invest' ? (
        <AutoInvest game={game} onClose={closePanel} />
      ) : openPanel === 'journal' ? (
        <LifeLog game={game} onOpenReport={openReport} onClose={closePanel} />
      ) : openPanel === 'report' && report ? (
        <RetirementReport game={game} report={report} onClose={closePanel} />
      ) : openPanel === 'settings' ? (
        <Settings game={game} onRestart={onRestart} onClose={closePanel} />
      ) : isBankrupt ? (
        <BankruptDialog game={game} onRestart={onRestart} onOpenJournal={openJournal} />
      ) : resolvedEvent ? (
        <OutcomeModal key="outcome" resolved={resolvedEvent} game={game} />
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

/** Joue les mois calmes d'une traite, jusqu'à ce qu'il se passe quelque chose. */
function FastForwardButton({ isDisabled, onClick }: { isDisabled: boolean; onClick: () => void }) {
  const label = 'Avancer jusqu’à la prochaine nouvelle';
  return (
    <Button
      aria-label={label}
      title={label}
      disabled={isDisabled}
      onClick={onClick}
      className="flex size-14 shrink-0 items-center justify-center px-0"
    >
      <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5">
        <path
          d="m4.5 5 5 5-5 5m6-10 5 5-5 5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </Button>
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
        Patrimoine net&nbsp;:{' '}
        <span className="font-medium text-loss tabular-nums">
          {formatEuros(getNetWorth(game))}
        </span>
      </p>
      <p className="mt-3 text-sm text-ink-soft">
        La prochaine fois, garde quelques mois de dépenses sur ton livret&nbsp;: c’est ce qui absorbe les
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
