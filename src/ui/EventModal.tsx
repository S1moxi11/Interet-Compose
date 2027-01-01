import {
  getAvailableChoices,
  getEventScene,
  getFittingChoices,
  getLastingExpenses,
  tellEvent,
} from '../core/events';
import { GAME_DATA } from '../core/gameData';
import { getEventMood, getOutcomeMood } from '../core/mood';
import { useGameStore, type ResolvedEvent } from '../store/gameStore';
import type { EventChoice, EventOutcome, GameState, Mood } from '../types';
import { BalanceBar } from './components/BalanceBar';
import { Button } from './components/Button';
import { Dialog } from './components/Dialog';
import { EventBadges } from './components/EventBadges';
import { SpendingProjection } from './components/Projection';
import {
  describeEffect,
  getBalanceChanges,
  previewChoice,
  type BalanceChange,
  type EffectLine,
} from './eventPreview';
import { capitalize, formatEuros, formatGameDate, formatShortEuros } from './format';
import type { SceneAccent } from './scenes/EventScene';
import { SceneBanner } from './scenes/SceneBanner';

const ACCENTS = { routine: 'neutral', opportunity: 'good', crisis: 'bad' } as const;

/** Une issue heureuse ou malheureuse colore la scène, comme elle change le visage du joueur. */
const OUTCOME_ACCENTS: Record<Mood, SceneAccent> = {
  joyful: 'good',
  serene: 'neutral',
  thoughtful: 'neutral',
  stressed: 'bad',
  shocked: 'bad',
};

interface EventModalProps {
  game: GameState;
  /** Ferme la fenêtre sans répondre, par exemple pour retirer de l'argent du livret. */
  onPostpone: () => void;
}

export function EventModal({ game, onPostpone }: EventModalProps) {
  const chooseOption = useGameStore((store) => store.chooseOption);
  const event = GAME_DATA.events.find(({ id }) => id === game.pendingEventId);
  if (!event) {
    return null;
  }

  const choices = getFittingChoices(event, game);
  const available = getAvailableChoices(game);
  const hasBlockedChoice = available.length < choices.length;
  // Un événement d'hôtel se règle avec l'argent du groupe, pas avec celui du joueur.
  const isGroupEvent = event.scope !== undefined;
  const balanceChanges = getBalanceChanges(choices, game, isGroupEvent);

  return (
    <Dialog
      title={tellEvent(event.title, game)}
      eyebrow={
        <>
          {capitalize(formatGameDate(game.month))}
          <EventBadges event={event} />
        </>
      }
      accent={ACCENTS[event.tone]}
      banner={
        <SceneBanner
          scene={getEventScene(event)}
          accent={ACCENTS[event.tone]}
          mood={getEventMood(event.tone)}
          game={game}
        />
      }
      onClose={onPostpone}
    >
      <p className="mt-2 text-pretty">{tellEvent(event.description, game)}</p>
      <p className="mt-3 text-sm text-ink-soft">
        {isGroupEvent ? 'Trésorerie du groupe' : 'Sur ton compte courant'}&nbsp;:{' '}
        <span className="font-medium text-ink tabular-nums">
          {isGroupEvent ? formatShortEuros(game.hotelGroup?.cash ?? 0) : formatEuros(game.cash)}
        </span>
      </p>

      <ul className="mt-5 space-y-2.5">
        {choices.map((choice, index) => (
          <li key={choice.id}>
            <ChoiceButton
              choice={choice}
              game={game}
              balanceChange={balanceChanges[index]}
              formatBalance={isGroupEvent ? formatShortEuros : formatEuros}
              isAvailable={available.includes(choice)}
              refusal={
                isGroupEvent ? 'Dépasse le découvert du groupe' : 'Dépasse ton découvert autorisé'
              }
              onChoose={() => chooseOption(choice.id)}
            />
          </li>
        ))}
      </ul>

      {hasBlockedChoice && (
        <p className="mt-4 text-sm text-ink-soft">
          {isGroupEvent
            ? 'Tu peux d’abord apporter de l’argent au groupe.'
            : 'Tu peux d’abord vendre un placement ou retirer de l’argent de ton livret.'}
        </p>
      )}
      <Button className="mt-4 w-full" onClick={onPostpone}>
        Voir mes comptes avant de choisir
      </Button>
    </Dialog>
  );
}

interface ChoiceButtonProps {
  choice: EventChoice;
  game: GameState;
  /** null si le montant est trop faible, ou s'il dépend de l'issue. */
  balanceChange: BalanceChange | null;
  formatBalance: (value: number) => string;
  isAvailable: boolean;
  /** Pourquoi le choix est grisé. */
  refusal: string;
  onChoose: () => void;
}

function ChoiceButton({
  choice,
  game,
  balanceChange,
  formatBalance,
  isAvailable,
  refusal,
  onChoose,
}: ChoiceButtonProps) {
  const { lines, isUncertain } = previewChoice(choice, game);
  return (
    <button
      type="button"
      disabled={!isAvailable}
      onClick={onChoose}
      className="w-full rounded-2xl border border-transparent bg-raised p-4 text-left transition duration-200 ease-soft not-disabled:hover:border-ink-soft not-disabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:border-line disabled:bg-transparent disabled:text-ink-soft"
    >
      <span className="block font-medium">{tellEvent(choice.label, game)}</span>
      <span className="mt-2 flex flex-wrap gap-1.5 text-sm">
        {lines.map((line) => (
          <EffectTag key={line.text} line={line} isMuted={!isAvailable} />
        ))}
        {isUncertain && (
          <span className="rounded-full bg-line px-2.5 py-0.5">Suite incertaine</span>
        )}
      </span>
      {balanceChange && (
        <BalanceBar change={balanceChange} formatValue={formatBalance} isMuted={!isAvailable} />
      )}
      {!isAvailable && (
        <span className="mt-2 block text-sm font-medium text-loss">{refusal}</span>
      )}
    </button>
  );
}

const TAG_TONES = {
  good: 'bg-gain-soft text-gain',
  bad: 'bg-loss-soft text-loss',
  neutral: 'bg-line text-ink',
};

function EffectTag({ line, isMuted = false }: { line: EffectLine; isMuted?: boolean }) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 tabular-nums ${isMuted ? 'bg-line text-ink-soft' : TAG_TONES[line.tone]}`}
    >
      {line.text}
    </span>
  );
}

/** En dessous de cette somme par mois, dix ans ne changent pas grand-chose. */
const MIN_PROJECTED_AMOUNT = 10;

/**
 * Dépense de tous les mois à projeter sur dix ans, ou null. Un coup dur n'a pas besoin d'une leçon,
 * et un chien n'est pas une ligne de budget.
 */
function getProjectedAmount(outcome: EventOutcome, before: GameState, mood: Mood): number | null {
  const isBlow = mood === 'shocked' || mood === 'stressed';
  const isAboutDog = outcome.effects.some(({ life }) => life?.hasDog !== undefined);
  const amount = isBlow || isAboutDog ? 0 : getLastingExpenses(before, outcome);
  return Math.abs(amount) < MIN_PROJECTED_AMOUNT ? null : amount;
}

interface OutcomeModalProps {
  resolved: ResolvedEvent;
  /** Partie après le choix. */
  game: GameState;
}

/** Raconte l'issue du choix. Les effets différés restent une surprise. */
export function OutcomeModal({ resolved, game }: OutcomeModalProps) {
  const dismiss = useGameStore((store) => store.dismissResolvedEvent);
  const { title, scene, outcome, before } = resolved;
  const mood = getOutcomeMood(outcome);
  const projectedAmount = getProjectedAmount(outcome, before, mood);
  const lines = outcome.effects
    .filter(({ delayMonths }) => !delayMonths)
    .flatMap((effect) => describeEffect(effect, before));

  return (
    <Dialog
      title={title}
      banner={
        <SceneBanner
          scene={scene}
          accent={OUTCOME_ACCENTS[mood]}
          mood={mood}
          game={before}
          partner={game.privateLife.partner ?? before.privateLife.partner}
          // La scène d'une carte est déjà connue ; celle d'une démarche s'ouvre ici.
          isSettled={before.pendingEventId !== null}
        />
      }
      onClose={dismiss}
    >
      <p className="mt-2 text-lg text-pretty">{outcome.text}</p>
      {lines.length > 0 && (
        <p className="mt-4 flex flex-wrap gap-1.5">
          {lines.map((line) => (
            <EffectTag key={line.text} line={line} />
          ))}
        </p>
      )}
      {projectedAmount !== null && <SpendingProjection monthlyAmount={projectedAmount} />}
      <Button variant="primary" className="mt-6 w-full" onClick={dismiss}>
        Continuer
      </Button>
    </Dialog>
  );
}
