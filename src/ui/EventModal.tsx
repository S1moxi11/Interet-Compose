import { nameHotel } from '../core/common';
import { getAvailableChoices, getEventHotels, getEventNightValue } from '../core/events';
import { GAME_DATA } from '../core/gameData';
import { useGameStore, type ResolvedEvent } from '../store/gameStore';
import type { EventChoice, GameState } from '../types';
import { Button } from './components/Button';
import { Dialog } from './components/Dialog';
import { EventBadges } from './components/EventBadges';
import { describeEffect, previewChoice, type EffectLine, type EventPrices } from './eventPreview';
import { capitalize, formatEuros, formatGameDate, formatShortEuros } from './format';

const ACCENTS = { routine: 'neutral', opportunity: 'good', crisis: 'bad' } as const;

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

  const available = getAvailableChoices(game);
  const hasBlockedChoice = available.length < event.choices.length;
  const hotels = getEventHotels(game, game.pendingEventHotelIds);
  // Un événement d'hôtel se règle avec l'argent du groupe, pas avec celui du joueur.
  const isGroupEvent = event.scope !== undefined;
  const prices = { priceLevel: game.market.priceLevel, nightValue: getEventNightValue(game) };

  return (
    <Dialog
      title={event.title}
      eyebrow={
        <>
          {capitalize(formatGameDate(game.month))}
          <EventBadges event={event} />
        </>
      }
      accent={ACCENTS[event.tone]}
      onClose={onPostpone}
    >
      <p className="mt-2 text-pretty">{nameHotel(event.description, hotels)}</p>
      <p className="mt-3 text-sm text-ink-soft">
        {isGroupEvent ? 'Trésorerie du groupe' : 'Sur ton compte courant'}&nbsp;:{' '}
        <span className="font-medium text-ink tabular-nums">
          {isGroupEvent ? formatShortEuros(game.hotelGroup?.cash ?? 0) : formatEuros(game.cash)}
        </span>
      </p>

      <ul className="mt-5 space-y-2.5">
        {event.choices.map((choice) => (
          <li key={choice.id}>
            <ChoiceButton
              choice={choice}
              prices={prices}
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
  prices: EventPrices;
  isAvailable: boolean;
  /** Pourquoi le choix est grisé. */
  refusal: string;
  onChoose: () => void;
}

function ChoiceButton({ choice, prices, isAvailable, refusal, onChoose }: ChoiceButtonProps) {
  const { lines, isUncertain } = previewChoice(choice, prices);
  return (
    <button
      type="button"
      disabled={!isAvailable}
      onClick={onChoose}
      className="w-full rounded-2xl border border-transparent bg-raised p-4 text-left transition duration-200 ease-soft not-disabled:hover:border-ink-soft not-disabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:border-line disabled:bg-transparent disabled:text-ink-soft"
    >
      <span className="block font-medium">{choice.label}</span>
      <span className="mt-2 flex flex-wrap gap-1.5 text-sm">
        {lines.map((line) => (
          <EffectTag key={line.text} line={line} isMuted={!isAvailable} />
        ))}
        {isUncertain && (
          <span className="rounded-full bg-line px-2.5 py-0.5">Suite incertaine</span>
        )}
      </span>
      {!isAvailable && (
        <span className="mt-2 block text-sm font-medium text-loss">{refusal}</span>
      )}
    </button>
  );
}

function EffectTag({ line, isMuted = false }: { line: EffectLine; isMuted?: boolean }) {
  const tones = { good: 'bg-gain-soft text-gain', bad: 'bg-loss-soft text-loss' };
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 tabular-nums ${isMuted ? 'bg-line text-ink-soft' : tones[line.tone]}`}
    >
      {line.text}
    </span>
  );
}

/** Raconte l'issue du choix. Les effets différés restent une surprise. */
export function OutcomeModal({ resolved }: { resolved: ResolvedEvent }) {
  const dismiss = useGameStore((store) => store.dismissResolvedEvent);
  const lines = resolved.outcome.effects
    .filter(({ delayMonths }) => !delayMonths)
    .flatMap((effect) => describeEffect(effect, resolved));

  return (
    <Dialog title={resolved.title} onClose={dismiss}>
      <p className="mt-2 text-lg text-pretty">{resolved.outcome.text}</p>
      {lines.length > 0 && (
        <p className="mt-4 flex flex-wrap gap-1.5">
          {lines.map((line) => (
            <EffectTag key={line.text} line={line} />
          ))}
        </p>
      )}
      <Button variant="primary" className="mt-6 w-full" onClick={dismiss}>
        Continuer
      </Button>
    </Dialog>
  );
}
