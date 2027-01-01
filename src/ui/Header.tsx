import type { ReactNode } from 'react';
import { getAge } from '../core/common';
import { MAX_LEVEL } from '../core/unlocks';
import { getNetWorth } from '../core/wealth';
import { useSettingsStore } from '../store/settingsStore';
import type { GameState } from '../types';
import { PlayerPortrait } from './character/Portrait';
import { AnimatedNumber } from './components/AnimatedNumber';
import { formatEuros, formatGameDate, formatShortEuros } from './format';
import { playSounds } from './sound';

const LEVELS = Array.from({ length: MAX_LEVEL }, (_, index) => index + 1);

/** Au-delà, le montant exact ne tient plus sur un téléphone. */
const EXACT_BELOW = 1e7;
const formatHeadline = (amount: number): string =>
  Math.abs(amount) < EXACT_BELOW ? formatEuros(amount) : formatShortEuros(amount);

interface HeaderProps {
  game: GameState;
  onOpenProfile: () => void;
  onOpenJournal: () => void;
  onOpenSettings: () => void;
  /** Choix de la vue et boutons du temps, affichés ici sur ordinateur seulement. */
  navigation: ReactNode;
  action: ReactNode;
}

export function Header({
  game,
  onOpenProfile,
  onOpenJournal,
  onOpenSettings,
  navigation,
  action,
}: HeaderProps) {
  const { player } = game;
  return (
    <header className="sticky top-0 z-20 bg-canvas/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="mx-auto max-w-6xl px-5 pt-1 pb-3 lg:px-8 lg:pt-3 lg:pb-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              aria-label="Ouvrir ton profil"
              title="Ouvrir ton profil"
              onClick={onOpenProfile}
              className="-ml-1 shrink-0 rounded-full p-1 transition duration-200 ease-soft hover:brightness-110 active:scale-95"
            >
              <PlayerPortrait
                game={game}
                framing="face"
                isAnimated
                className="size-10 rounded-full"
              />
            </button>
            <div className="min-w-0">
              {player && <p className="truncate text-sm font-medium">{player.firstName}</p>}
              <p className={player ? 'text-xs text-ink-soft' : 'text-sm font-medium'}>
                <span className="inline-block first-letter:uppercase">
                  {formatGameDate(game.month)}
                </span>
                <span className="text-ink-soft"> · {getAge(game.month, game.startAge)} ans</span>
              </p>
            </div>
          </div>
          <div className="hidden lg:block">{navigation}</div>
          <div className="-mr-3 flex">
            <IconButton label="Ouvrir le journal de vie" onClick={onOpenJournal}>
              <path d="M10 5.5C8.5 4.3 6.3 4 3.5 4v11c2.8 0 5 .3 6.5 1.5 1.5-1.2 3.7-1.5 6.5-1.5V4c-2.8 0-5 .3-6.5 1.5v11" />
            </IconButton>
            <SoundButton />
            <IconButton label="Ouvrir les réglages" onClick={onOpenSettings}>
              <path d="M3.5 6.5h7m4 0h2m-13 7h2m4 0h7" />
              <circle cx="12.5" cy="6.5" r="2" />
              <circle cx="7.5" cy="13.5" r="2" />
            </IconButton>
          </div>
        </div>

        <div className="mt-2 lg:flex lg:items-end lg:justify-between lg:gap-8">
          <dl className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-1.5 text-sm lg:grid-cols-[auto_auto] lg:justify-start lg:gap-x-10">
            <div className="col-span-2">
              <dt className="text-ink-soft">Patrimoine net</dt>
              <dd
                className={`text-[2.75rem] leading-none font-semibold tracking-[-0.04em] whitespace-nowrap lg:text-6xl ${getNetWorth(game) < 0 ? 'text-loss' : ''}`}
              >
                <AnimatedNumber value={getNetWorth(game)} format={formatHeadline} hasTint />
              </dd>
            </div>
            <div className="flex gap-2 whitespace-nowrap">
              <dt className="text-ink-soft">Compte courant</dt>
              <dd className={`font-medium ${game.cash < 0 ? 'text-loss' : ''}`}>
                <AnimatedNumber value={game.cash} format={formatShortEuros} hasTint />
              </dd>
            </div>
            <div className="flex items-baseline gap-2 whitespace-nowrap">
              <dt className="text-ink-soft">Niveau</dt>
              <dd className="flex items-center gap-2 font-medium tabular-nums">
                {game.unlockedLevel} / {MAX_LEVEL}
                <span className="flex gap-0.5" aria-hidden="true">
                  {LEVELS.map((level) => (
                    <span
                      key={level}
                      className={`h-2.5 w-1 rounded-full transition-colors duration-500 ${level <= game.unlockedLevel ? 'bg-ink' : 'bg-line'}`}
                    />
                  ))}
                </span>
              </dd>
            </div>
          </dl>
          <div className="hidden lg:block">{action}</div>
        </div>
      </div>
    </header>
  );
}

function SoundButton() {
  const { isMuted, toggleMuted } = useSettingsStore();
  return (
    <IconButton
      label={isMuted ? 'Activer le son' : 'Couper le son'}
      onClick={() => {
        toggleMuted();
        // Un aperçu quand le son revient ; rien ne sort s'il vient d'être coupé.
        playSounds(['coin']);
      }}
    >
      <path d="M3.5 8v4h2.5l3.5 3V5L6 8z" />
      {isMuted ? <path d="m12.5 8 4 4m0-4-4 4" /> : <path d="M12.5 7.5a3.5 3.5 0 0 1 0 5M14.8 5.5a6.4 6.4 0 0 1 0 9" />}
    </IconButton>
  );
}

interface IconButtonProps {
  label: string;
  onClick: () => void;
  children: ReactNode;
}

function IconButton({ label, onClick, children }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-11 items-center justify-center rounded-full text-ink-soft transition-colors hover:text-ink"
    >
      <svg
        viewBox="0 0 20 20"
        aria-hidden="true"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </svg>
    </button>
  );
}
