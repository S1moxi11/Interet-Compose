import { useId, type SVGProps } from 'react';
import type { Appearance, Garment, Mood } from '../../types';
import { ACCESSORIES, Watch } from './Accessories';
import { AXIS, getBuild, getPalette, getWrist } from './anatomy';
import { Beard, Face, Glasses } from './Face';
import { getHairLayers } from './Hair';
import { Hands, LOOKS } from './Outfit';

/** Cadrages fixes du dessin, du plus serré au plus large. */
const FRAMINGS = {
  face: '64 20 112 112',
  bust: '34 12 172 172',
  figure: '20 6 200 346',
  head: '68 10 104 104',
  neck: '74 92 92 92',
  torso: '48 128 144 144',
  lapel: '66 148 68 68',
  hips: '35 140 170 170',
  /** Debout au premier plan d'une scène, jusqu'aux cuisses. */
  stage: '30 2 180 252',
} as const;

export type Framing = keyof typeof FRAMINGS | 'wrist';

interface CharacterProps extends Pick<SVGProps<SVGSVGElement>, 'x' | 'y' | 'width' | 'height'> {
  appearance: Appearance;
  /** Vêtements portés. */
  items: Garment[];
  age: number;
  mood?: Mood;
  framing?: Framing;
  /** Respire et cligne des yeux, si l'appareil accepte les animations. */
  isAnimated?: boolean;
  /** Nom lu par les lecteurs d'écran ; sans lui, le dessin est décoratif. */
  label?: string;
  className?: string;
}

/** Personnage du jeu, dessiné couche par couche : le même partout, seul le cadrage change. */
export function Character({
  appearance,
  items,
  age,
  mood = 'serene',
  framing = 'bust',
  isAnimated = false,
  label,
  ...props
}: CharacterProps) {
  const clipId = useId();
  const build = getBuild(appearance.silhouetteId, age);
  const palette = getPalette(appearance, age);
  const { back, front } = getHairLayers(appearance.hairStyleId, palette);

  const find = (slot: Garment['slot']) => items.find((item) => item.slot === slot);
  const outfit = find('outfit');
  const coat = find('coat');
  const watch = find('watch');
  const accessoryItem = find('accessory');
  const accessory = accessoryItem && ACCESSORIES[accessoryItem.look];
  const Outfit = LOOKS[outfit?.look ?? 'tee'];
  const Coat = coat && LOOKS[coat.look];
  const drawAccessory = (...places: string[]) =>
    accessory && places.includes(accessory.place) ? (
      <accessory.Drawing build={build} colors={accessoryItem.colors} />
    ) : null;

  const wrist = getWrist(build);
  const viewBox =
    framing === 'wrist' ? `${wrist.x - 26} ${wrist.y - 26} 52 52` : FRAMINGS[framing];
  const { neck } = build;
  const hasHat = accessory?.place === 'head';

  return (
    <svg
      viewBox={viewBox}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      {...props}
    >
      <g className={isAnimated ? 'motion-safe:animate-sway' : undefined}>
        {/* Un bonnet écrase les cheveux du dessus. */}
        {hasHat && (
          <clipPath id={clipId}>
            <rect x="62" y="58" width="116" height="342" rx="24" />
          </clipPath>
        )}
        <g clipPath={hasHat ? `url(#${clipId})` : undefined}>{back}</g>
      </g>
      <g className={isAnimated ? 'motion-safe:animate-breathe' : undefined}>
        <path d={`M${AXIS - neck} 108V134Q${AXIS - neck} 146 ${AXIS - neck - 8} 152Q120 176 ${AXIS + neck + 8} 152Q${AXIS + neck} 146 ${AXIS + neck} 134V108Z`} fill={palette.skin} />
        <path d={`M${AXIS - neck} 116Q120 150 ${AXIS + neck} 116V130Q120 157 ${AXIS - neck} 130Z`} fill={palette.shade} opacity=".55" />
        <Hands build={build} palette={palette} />
        <Outfit build={build} palette={palette} colors={outfit?.colors ?? []} />
        {Coat && <Coat build={build} palette={palette} colors={coat.colors} />}
        {watch && <Watch look={watch.look} build={build} colors={watch.colors} />}
        {drawAccessory('neck', 'lapel')}
      </g>
      <g className={isAnimated ? 'motion-safe:animate-sway' : undefined}>
        <Face build={build} palette={palette} mood={mood} age={age} isAnimated={isAnimated} />
        <Beard beardId={appearance.beardId} palette={palette} />
        <g clipPath={hasHat ? `url(#${clipId})` : undefined}>{front}</g>
        {accessory?.place !== 'eyes' && (
          <Glasses glassesId={appearance.glassesId} eyeY={build.eyes.y} />
        )}
        {drawAccessory('head', 'eyes')}
      </g>
    </svg>
  );
}
