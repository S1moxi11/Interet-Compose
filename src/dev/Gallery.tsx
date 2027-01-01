import type { CSSProperties, ReactNode } from 'react';
import { getDefaultAppearance } from '../core/character';
import { createInitialState } from '../core/engine';
import { getEventScene } from '../core/events';
import { GAME_DATA } from '../core/gameData';
import { getEventMood } from '../core/mood';
import type { Appearance, GameState, Mood, PrivateLife, WardrobeItem } from '../types';
import { Character, type Framing } from '../ui/character/Character';
import { getHotelRender, getRenderUrl } from '../ui/renders';
import { DECORS } from '../ui/scenes/decors';
import { EventScene } from '../ui/scenes/EventScene';
import { LifeScene } from '../ui/scenes/LifeScene';
import { PROPS } from '../ui/scenes/props';

// Planche de contrôle, réservée au développement : http://localhost:5173/?gallery montre d'un coup
// tous les visages, vêtements et scènes. Elle ne lit et n'écrit aucune partie.

const { silhouettes, skins, hairStyles, hairColors, beards, glasses } = GAME_DATA.character;
const { items } = GAME_DATA.wardrobe;
const MOODS: Mood[] = ['serene', 'joyful', 'thoughtful', 'stressed', 'shocked'];
const BASE = getDefaultAppearance();
/** Trois visages très différents, pour que chaque dessin se juge sur plusieurs. */
const VARIED = [
  { silhouetteId: 'feminine', skinId: 'light', hairColorId: 'chestnut', eyeColorId: 'green' },
  { silhouetteId: 'masculine', skinId: 'deep', hairColorId: 'black', eyeColorId: 'brown' },
  { silhouetteId: 'neutral', skinId: 'golden', hairColorId: 'blond', eyeColorId: 'blue' },
];
const SCENE_ACCENTS = { routine: 'neutral', opportunity: 'good', crisis: 'bad' } as const;
const ACCENT_COLORS = ['var(--color-ink)', 'var(--color-gain)', 'var(--color-loss)'];
const FRAME = 'overflow-hidden rounded-2xl bg-linear-to-b from-ink-soft/30 to-ink-soft/10';

const wear = (...ids: string[]): WardrobeItem[] => items.filter(({ id }) => ids.includes(id));
const ofSlot = (slot: WardrobeItem['slot']): WardrobeItem[] =>
  items.filter((item) => item.slot === slot);

// ---------------------------------------------------------------------------
// Vies de la planche, arrêtées au 150e mois
// ---------------------------------------------------------------------------

const MONTH = 150;
const CHILD_NAMES = ['Lou', 'Noa', 'Mia', 'Eden'];

const liveIn = (homeId: string) => ({ home: { homeId, sinceMonth: 0, purchase: null } });
const drive = (carId: string) => ({ car: { carId, sinceMonth: 0, price: 0, lease: null } });
/** Enfants nés à ces mois-là. */
const raise = (...births: number[]) => ({
  children: births.map((birthMonth, index) => ({ firstName: CHILD_NAMES[index], birthMonth })),
});
const SINGLE = { love: 'single', partner: null, dogSince: null, ...raise() } as const;

/** Vie bien remplie, pour que chaque scène trouve ses personnages. */
function createFamilyGame(): GameState {
  const game = createInitialState(7, {
    firstName: 'Alix',
    profileId: 'first-job',
    goalId: GAME_DATA.goals[0].id,
    appearance: { ...BASE, silhouetteId: 'feminine', hairStyleId: 'wavy', hairColorId: 'chestnut' },
  });
  return {
    ...game,
    month: MONTH,
    privateLife: {
      ...game.privateLife,
      love: 'married',
      partner: 'Camille',
      dogSince: 60,
      ...raise(42),
      ...liveIn('house'),
      ...drive('sedan'),
    },
  };
}
const FAMILY_GAME = createFamilyGame();

/** De la chambre d'étudiant au dernier étage, et du couple seul à quatre ados. */
const LIVES: Partial<PrivateLife>[] = [
  { ...SINGLE, car: null, ...liveIn('student-room') },
  { ...SINGLE, car: null, ...liveIn('studio'), dogSince: 1 },
  { ...raise(), dogSince: null, ...drive('city'), ...liveIn('apartment') },
  { ...raise(100), ...drive('city'), ...liveIn('cottage') },
  { ...raise(0, 60, 125), ...liveIn('house') },
  { ...SINGLE, ...drive('premium'), ...liveIn('penthouse') },
  { ...raise(0, 60, 125, 90), ...liveIn('house') },
  { ...SINGLE, car: null, ...liveIn('parents') },
  { ...SINGLE, car: null, ...liveIn('flatshare') },
  { ...SINGLE, abroadUntil: 200 },
  { ...raise(-60), ...liveIn('apartment') },
  { ...raise(-60, 100), ...liveIn('house') },
  { ...raise(-90, -40, -10), ...liveIn('cottage') },
  { ...raise(-90, -40, -10, 80), ...liveIn('house') },
  { ...raise(-90, -40, -10, -20), ...liveIn('house') },
  { ...SINGLE, ...raise(-60, 100), ...liveIn('house') },
  { ...raise(95, 145), ...liveIn('cottage') },
];

/** Toutes les images 3D que le jeu peut montrer. */
const RENDERS = [
  ...GAME_DATA.privateLife.cars.map(({ id }) => `car-${id}`),
  ...GAME_DATA.privateLife.homes.map(({ id }) => `home-${id}`),
  ...new Set(GAME_DATA.hotels.categories.map(({ stars }) => getHotelRender(stars))),
  'laurels',
];

// ---------------------------------------------------------------------------
// Vignettes
// ---------------------------------------------------------------------------

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section id={title} className="mt-8">
    <h2 className="mb-3 font-medium">{title}</h2>
    <div className="flex flex-wrap gap-3">{children}</div>
  </section>
);

const Figure = ({
  title,
  className = '',
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) => (
  <figure className={`text-center text-xs text-ink-soft ${className}`}>
    {children}
    <figcaption className="mt-1">{title}</figcaption>
  </figure>
);

interface TileProps {
  title: string;
  look?: Partial<Appearance>;
  worn?: WardrobeItem[];
  age?: number;
  mood?: Mood;
  framing?: Framing;
  className?: string;
}

/** Un personnage. */
const Tile = ({
  title,
  look,
  worn = wear('linen-shirt'),
  age = 28,
  mood,
  framing,
  className = 'size-28',
}: TileProps) => (
  <Figure title={title}>
    <div
      className={`overflow-hidden rounded-2xl bg-linear-to-b from-ink-soft/40 to-raised ${className}`}
    >
      <Character
        appearance={{ ...BASE, ...look }}
        items={worn}
        age={age}
        mood={mood}
        framing={framing}
        className="size-full"
      />
    </div>
  </Figure>
);

/** Un objet ou un décor seul, dans l'une des trois couleurs des scènes. */
const Sketch = ({
  title,
  viewBox,
  index,
  className,
  children,
}: {
  title: string;
  viewBox: string;
  index: number;
  className: string;
  children: ReactNode;
}) => (
  <Figure title={title}>
    <svg
      viewBox={viewBox}
      className={`${FRAME} ${className}`}
      style={{ '--accent': ACCENT_COLORS[index % ACCENT_COLORS.length] } as CSSProperties}
    >
      {children}
    </svg>
  </Figure>
);

const Scenes = ({ isHotel }: { isHotel: boolean }) =>
  GAME_DATA.events
    .filter(({ scope }) => (scope !== undefined) === isHotel)
    .map((event) => (
      <Figure key={event.id} title={`${event.id} · ${event.title}`} className="w-85">
        <div className={`aspect-30/13 ${FRAME}`}>
          <EventScene
            scene={getEventScene(event)}
            accent={SCENE_ACCENTS[event.tone]}
            mood={getEventMood(event.tone)}
            game={FAMILY_GAME}
          />
        </div>
      </Figure>
    ));

// ---------------------------------------------------------------------------
// Planche
// ---------------------------------------------------------------------------

export function Gallery() {
  return (
    <main className="mx-auto max-w-6xl p-6">
      <Section title="rendus 3D">
        {RENDERS.map((name) => (
          <Figure key={name} title={name}>
            <img src={getRenderUrl(name)} alt="" className={`w-88 ${FRAME}`} />
          </Figure>
        ))}
      </Section>
      <Section title="portraits de vie">
        {LIVES.map((life, index) => (
          <div key={index} className={`aspect-30/13 w-125 ${FRAME}`}>
            <LifeScene
              mood="serene"
              game={{ ...FAMILY_GAME, privateLife: { ...FAMILY_GAME.privateLife, ...life } }}
            />
          </div>
        ))}
      </Section>
      <Section title="scènes de vie">
        <Scenes isHotel={false} />
      </Section>
      <Section title="scènes d'hôtel">
        <Scenes isHotel />
      </Section>
      <Section title="objets">
        {Object.entries(PROPS).map(([id, Prop], index) => (
          <Sketch key={id} title={id} viewBox="-10 -10 120 116" index={index} className="size-30">
            <Prop />
          </Sketch>
        ))}
      </Section>
      <Section title="décors">
        {Object.entries(DECORS).map(([id, Decor], index) => (
          <Sketch key={id} title={id} viewBox="0 0 360 156" index={index} className="w-84">
            <Decor />
          </Sketch>
        ))}
      </Section>
      <Section title="humeurs">
        {MOODS.flatMap((mood) =>
          ['long', 'short', 'curly'].map((hairStyleId, index) => (
            <Tile
              key={`${mood}-${hairStyleId}`}
              title={mood}
              mood={mood}
              look={{ ...VARIED[index], hairStyleId }}
            />
          )),
        )}
      </Section>
      <Section title="coiffures">
        {hairStyles.map(({ id, name }, index) => (
          <Tile key={id} title={name} look={{ ...VARIED[index % VARIED.length], hairStyleId: id }} />
        ))}
      </Section>
      <Section title="barbes et lunettes">
        {beards.map(({ id, name }) => (
          <Tile
            key={id}
            title={name}
            look={{
              silhouetteId: 'masculine',
              skinId: 'golden',
              hairColorId: 'brown',
              beardId: id,
            }}
          />
        ))}
        {glasses.map(({ id, name }) => (
          <Tile
            key={id}
            title={name}
            look={{ glassesId: id, hairStyleId: 'side-part', skinId: 'tan' }}
          />
        ))}
      </Section>
      <Section title="peaux et cheveux">
        {skins.map(({ id, name }, index) => (
          <Tile
            key={id}
            title={name}
            look={{
              skinId: id,
              hairColorId: hairColors[index % hairColors.length].id,
              hairStyleId: 'bob',
              silhouetteId: 'feminine',
            }}
          />
        ))}
      </Section>
      <Section title="âges">
        {[4, 9, 16, 25, 45, 55, 65, 80].map((age) => (
          <Tile
            key={age}
            title={`${age} ans`}
            age={age}
            look={{
              hairStyleId: 'side-part',
              hairColorId: 'brown',
              beardId: age > 30 ? 'short' : 'none',
            }}
          />
        ))}
      </Section>
      <Section title="tenues">
        {ofSlot('outfit').map(({ id, name }, index) => (
          <Tile
            key={id}
            title={name}
            worn={wear(id)}
            framing="figure"
            className="h-72 w-42"
            look={{
              silhouetteId: silhouettes[index % silhouettes.length].id,
              hairStyleId: ['wavy', 'short', 'bun'][index % 3],
              skinId: skins[index % skins.length].id,
            }}
          />
        ))}
      </Section>
      <Section title="manteaux">
        {ofSlot('coat').flatMap(({ id, name }) =>
          ['roll-neck', 'white-tee', 'grey-suit'].map((outfitId, index) => (
            <Tile
              key={`${id}-${outfitId}`}
              title={name}
              worn={wear(id, outfitId)}
              framing="figure"
              className="h-72 w-42"
              look={{ silhouetteId: silhouettes[index % silhouettes.length].id }}
            />
          )),
        )}
      </Section>
      <Section title="accessoires">
        {ofSlot('accessory').flatMap(({ id, name }) => [
          <Tile
            key={id}
            title={name}
            worn={wear('navy-suit', id)}
            look={{ hairStyleId: 'long', silhouetteId: 'feminine' }}
          />,
          <Tile
            key={`${id}-afro`}
            title={name}
            worn={wear('roll-neck', id)}
            look={{ hairStyleId: 'afro', skinId: 'deep', hairColorId: 'black' }}
          />,
        ])}
        {ofSlot('watch').map(({ id, name }) => (
          <Tile key={id} title={name} worn={wear('linen-shirt', id)} framing="wrist" />
        ))}
      </Section>
      <Section title="petits formats">
        {['bun', 'buzz', 'swept'].map((hairStyleId, index) => (
          <Tile
            key={hairStyleId}
            title="36 px"
            framing="face"
            look={{ ...VARIED[index], hairStyleId }}
            className="size-9 rounded-full"
          />
        ))}
        {MOODS.map((mood) => (
          <Tile
            key={mood}
            title={mood}
            mood={mood}
            framing="face"
            look={{ hairStyleId: 'side-part' }}
            className="size-9 rounded-full"
          />
        ))}
      </Section>
    </main>
  );
}
