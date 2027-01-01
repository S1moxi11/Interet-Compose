import { useId, useState } from 'react';
import { getItem, getTraitOptions } from '../../core/character';
import type { Appearance, TraitOption } from '../../types';
import type { Framing } from './Character';
import { BACKDROP, Portrait } from './Portrait';
import { pickAppearance, type Look } from './relatives';

interface TraitTab {
  trait: keyof Appearance;
  label: string;
  /** Une couleur se choisit dans un nuancier ; une forme, sur le visage du personnage. */
  framing?: Framing;
}

const TRAIT_TABS: TraitTab[] = [
  { trait: 'silhouetteId', label: 'Silhouette', framing: 'bust' },
  { trait: 'skinId', label: 'Peau' },
  { trait: 'hairStyleId', label: 'Coiffure', framing: 'bust' },
  { trait: 'hairColorId', label: 'Couleur' },
  { trait: 'eyeColorId', label: 'Yeux' },
  { trait: 'beardId', label: 'Barbe', framing: 'face' },
  { trait: 'glassesId', label: 'Lunettes', framing: 'face' },
];

/** Visage tiré au sort. Ce hasard-là ne touche pas au moteur : il ne fait que proposer. */
export const drawAppearance = (): Appearance =>
  pickAppearance((options) => options[Math.floor(Math.random() * options.length)]);

interface CharacterEditorProps {
  appearance: Appearance;
  onChange: (appearance: Appearance) => void;
  outfitId: string;
  age: number;
}

const createLook = ({ appearance, outfitId, age }: CharacterEditorProps): Look => ({
  appearance,
  items: [getItem(outfitId)],
  age,
});

type CharacterPreviewProps = CharacterEditorProps & {
  /** Hauteur du portrait (classes Tailwind). */
  className?: string;
};

/** Le personnage en grand, qui se met à jour à chaque choix, et de quoi s'en remettre au hasard. */
export function CharacterPreview({ className = '', ...props }: CharacterPreviewProps) {
  return (
    <div className="relative">
      <Portrait
        look={createLook(props)}
        isAnimated
        label="Ton personnage"
        className={`h-60 w-full rounded-3xl sm:h-72 ${className}`}
      />
      <button
        type="button"
        onClick={() => props.onChange(drawAppearance())}
        className="absolute top-3 right-3 flex min-h-11 items-center gap-2 rounded-full bg-canvas/60 px-4 text-sm font-medium backdrop-blur-md transition duration-200 ease-soft hover:bg-canvas/80 active:scale-[0.97]"
      >
        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 fill-ink">
          <path
            d="M5.5 2.5h9a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3v-9a3 3 0 0 1 3-3z"
            className="fill-none stroke-ink"
            strokeWidth="1.5"
          />
          <circle cx="7" cy="7" r="1.3" />
          <circle cx="13" cy="7" r="1.3" />
          <circle cx="10" cy="10" r="1.3" />
          <circle cx="7" cy="13" r="1.3" />
          <circle cx="13" cy="13" r="1.3" />
        </svg>
        Au hasard
      </button>
    </div>
  );
}

/** Choix des traits, un à la fois. */
export function TraitEditor(props: CharacterEditorProps) {
  const { appearance, onChange } = props;
  const [active, setActive] = useState(TRAIT_TABS[0]);
  return (
    <div>
      <div
        role="group"
        aria-label="Trait à choisir"
        className="scrollbar-none -mx-5 flex gap-1 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {TRAIT_TABS.map((tab) => (
          <button
            key={tab.trait}
            type="button"
            aria-pressed={tab === active}
            onClick={() => setActive(tab)}
            className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-medium transition-colors ${tab === active ? 'bg-raised text-ink' : 'text-ink-soft hover:text-ink'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <TraitPicker
        key={active.trait}
        tab={active}
        options={getTraitOptions(active.trait)}
        look={createLook(props)}
        onSelect={(id) => onChange({ ...appearance, [active.trait]: id })}
      />
    </div>
  );
}

interface TraitPickerProps {
  tab: TraitTab;
  options: TraitOption[];
  look: Look;
  onSelect: (id: string) => void;
}

function TraitPicker({ tab: { trait, label, framing }, options, look, onSelect }: TraitPickerProps) {
  const groupName = useId();
  return (
    <fieldset className="mt-4 animate-fade">
      <legend className="sr-only">{label}</legend>
      <div className={framing ? 'grid grid-cols-4 gap-2 sm:grid-cols-5' : 'flex flex-wrap gap-3 py-1'}>
        {options.map(({ id, name, colors }) => (
          <label key={id} className="group cursor-pointer text-center">
            <input
              type="radio"
              name={groupName}
              aria-label={name}
              checked={look.appearance[trait] === id}
              onChange={() => onSelect(id)}
              className="peer sr-only"
            />
            {framing ? (
              <>
                <Portrait
                  look={{ ...look, appearance: { ...look.appearance, [trait]: id } }}
                  framing={framing}
                  className={`aspect-square w-full rounded-2xl ${SELECTED}`}
                />
                <span className="mt-1.5 block truncate text-xs text-ink-soft group-has-checked:text-ink">
                  {name}
                </span>
              </>
            ) : (
              <span
                title={name}
                className={`block size-11 rounded-full ${BACKDROP} ${SELECTED}`}
                style={{ backgroundImage: 'none', backgroundColor: colors?.[0] }}
              />
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const SELECTED =
  'ring-ink ring-offset-2 ring-offset-canvas transition duration-200 ease-soft peer-checked:ring-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-5 peer-focus-visible:outline-ink-soft';
