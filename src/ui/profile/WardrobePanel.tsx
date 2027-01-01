import { useState } from 'react';
import {
  canBeEmpty,
  getItem,
  getStyleBonus,
  getStyleTier,
  MAX_STYLE,
} from '../../core/character';
import { GAME_DATA } from '../../core/gameData';
import { buyItem, getItemPrice, wearItem } from '../../core/lifeActions';
import { useGameStore } from '../../store/gameStore';
import type { Character, GameState, WardrobeItem, WardrobeSlot } from '../../types';
import { ACCESSORIES } from '../character/Accessories';
import type { Framing } from '../character/Character';
import { getPlayerLook, Portrait } from '../character/Portrait';
import type { Look } from '../character/relatives';
import { Button } from '../components/Button';
import { PillTabs } from '../components/PillTabs';
import { Refusal } from '../components/Refusal';
import { formatEuros, formatSignedPoints, formatWholePercent } from '../format';
import { ERROR_MESSAGES } from '../messages';

/** Du plus près du corps au plus visible. */
const SLOTS: { value: WardrobeSlot; label: string }[] = [
  { value: 'outfit', label: 'Tenues' },
  { value: 'coat', label: 'Vestes' },
  { value: 'watch', label: 'Montres' },
  { value: 'accessory', label: 'Accessoires' },
];

/** Cadrage qui montre le mieux un vêtement. */
const ACCESSORY_FRAMINGS = { head: 'head', eyes: 'head', neck: 'neck', lapel: 'lapel' } as const;
const getFraming = ({ slot, look }: WardrobeItem): Framing => {
  if (slot === 'watch') return 'wrist';
  return slot === 'accessory' ? ACCESSORY_FRAMINGS[ACCESSORIES[look].place] : 'torso';
};

const wear = (character: Character, item: WardrobeItem): Character => ({
  ...character,
  worn: { ...character.worn, [item.slot]: item.id },
});

const getLayer = (slot: WardrobeSlot) => SLOTS.findIndex(({ value }) => value === slot);

/** Dans sa vignette, une pièce ne se cache pas sous la veste ou l'écharpe que porte le joueur. */
const uncover = (items: Look['items'], item: WardrobeItem): Look['items'] => [
  ...items.filter(({ slot }) => getLayer(slot) < getLayer(item.slot)),
  item,
];

/** Boutique et penderie en un seul écran : on essaie avant d'acheter. */
export function WardrobePanel({ game }: { game: GameState }) {
  const [slot, setSlot] = useState<WardrobeSlot>('outfit');
  const [triedId, setTriedId] = useState<string | null>(null);
  const { character } = game;
  const tried = triedId === null ? null : getItem(triedId);
  const shown = tried ? wear(character, tried) : character;
  const look = getPlayerLook({ ...game, character: shown });
  if (!look) {
    return null;
  }
  const items = GAME_DATA.wardrobe.items.filter((item) => item.slot === slot);

  return (
    <>
      <div className="flex gap-5">
        <Portrait
          look={look}
          framing="figure"
          mood={tried && !character.ownedItemIds.includes(tried.id) ? 'joyful' : undefined}
          isAnimated
          label="Ta tenue"
          className="h-72 w-40 rounded-3xl sm:h-80 sm:w-46"
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <StyleGauge character={shown} />
          <div className="mt-auto pt-4">
            {tried ? (
              <TriedItem
                key={tried.id}
                game={game}
                item={tried}
                onDone={() => setTriedId(null)}
              />
            ) : (
              <p className="text-sm text-pretty text-ink-soft">
                Appuie sur un vêtement pour l’essayer. Un achat ne se revend pas&nbsp;: c’est un
                plaisir, pas un placement.
              </p>
            )}
          </div>
        </div>
      </div>

      <PillTabs
        label="Rayons"
        options={SLOTS}
        selected={slot}
        onSelect={setSlot}
        className="scrollbar-none -mx-6 mt-6 overflow-x-auto px-6"
      />
      <ul className="mt-4 grid grid-cols-3 gap-x-3 gap-y-5">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              aria-pressed={item.id === shown.worn[slot]}
              onClick={() => setTriedId(item.id)}
              className="group block w-full text-left"
            >
              <Portrait
                look={{ ...look, items: uncover(look.items, item) }}
                framing={getFraming(item)}
                className="aspect-square w-full rounded-2xl ring-ink ring-offset-2 ring-offset-card transition duration-200 ease-soft group-hover:brightness-110 group-aria-pressed:ring-2"
              />
              <span className="mt-2 block text-sm leading-snug font-medium text-pretty">
                {item.name}
              </span>
              <span className="mt-0.5 block text-xs text-ink-soft tabular-nums">
                {describeItemState(game, item)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function describeItemState(game: GameState, item: WardrobeItem): string {
  const { ownedItemIds, worn } = game.character;
  if (worn[item.slot] === item.id) return 'Sur toi';
  if (ownedItemIds.includes(item.id)) return 'À toi';
  return item.unlockLevel > game.unlockedLevel
    ? `Niveau ${item.unlockLevel}`
    : formatEuros(getItemPrice(item.id, game));
}

/** L'allure aide un peu en amour et au travail : le joueur doit le savoir avant de payer. */
function StyleGauge({ character }: { character: Character }) {
  const tier = getStyleTier(character);
  const bonus = getStyleBonus(character);
  return (
    <div>
      <p className="text-sm text-ink-soft">Allure</p>
      <p className="mt-1 flex items-center gap-2.5 font-medium">
        {tier} sur {MAX_STYLE}
        <span aria-hidden="true" className="flex gap-1">
          {Array.from({ length: MAX_STYLE }, (_, index) => (
            <span
              key={index}
              className={`size-1.5 rounded-full transition-colors duration-500 ${index < tier ? 'bg-ink' : 'bg-line'}`}
            />
          ))}
        </span>
      </p>
      <p className="mt-1.5 text-sm text-pretty text-ink-soft">
        {bonus > 0
          ? `${formatWholePercent(bonus)} de chances en plus, au travail comme en amour.`
          : 'Aucun effet sur tes entretiens ni sur tes rendez-vous.'}
      </p>
    </div>
  );
}

interface TriedItemProps {
  game: GameState;
  item: WardrobeItem;
  onDone: () => void;
}

function TriedItem({ game, item, onDone }: TriedItemProps) {
  const act = useGameStore((store) => store.act);
  const { ownedItemIds, worn } = game.character;
  const isOwned = ownedItemIds.includes(item.id);
  const isWorn = worn[item.slot] === item.id;
  // Le moteur dit si l'achat passerait, sans rien acheter.
  const preview = buyItem(game, item.id);
  const isLocked = !isOwned && !preview.ok && preview.error === 'locked-asset';

  const run = (action: Parameters<typeof act>[0]) => {
    if (act(action) === null) {
      onDone();
    }
  };
  return (
    <div className="animate-rise">
      <p className="font-medium text-balance">{item.name}</p>
      <p className="mt-1 text-sm text-pretty text-ink-soft">{item.description}</p>
      {!isOwned && (
        <p className="mt-2 text-sm tabular-nums">
          {formatEuros(getItemPrice(item.id, game))} · moral {formatSignedPoints(item.morale)}
        </p>
      )}
      {!isOwned && !preview.ok && (
        <div className="mt-2">
          <Refusal>
            {isLocked ? `Réservé au niveau ${item.unlockLevel}.` : ERROR_MESSAGES[preview.error]}
          </Refusal>
        </div>
      )}
      <div className="mt-3">
        {!isOwned ? (
          <Button
            variant="primary"
            className="w-full"
            disabled={!preview.ok}
            onClick={() => run((state) => buyItem(state, item.id))}
          >
            Acheter
          </Button>
        ) : isWorn ? (
          canBeEmpty(item.slot) && (
            <Button
              className="w-full"
              onClick={() => run((state) => wearItem(state, item.slot, null))}
            >
              Retirer
            </Button>
          )
        ) : (
          <Button
            variant="primary"
            className="w-full"
            onClick={() => run((state) => wearItem(state, item.slot, item.id))}
          >
            Porter
          </Button>
        )}
      </div>
    </div>
  );
}
