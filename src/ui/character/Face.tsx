import type { ReactNode } from 'react';
import { clamp } from '../../core/common';
import type { Mood } from '../../types';
import { AXIS, type Build, type Palette } from './anatomy';

// Visage : la forme ne change jamais, les traits suivent l'humeur et l'âge.

interface Expression {
  /** Sourcils, du nez vers la tempe : début, milieu, fin. */
  brows: { right: [number, number, number]; left: [number, number, number] };
  eye: { height: number; iris: number; look: [x: number, y: number] };
  mouth: ReactNode;
}

const LINE = { fill: 'none', strokeWidth: 2.4, strokeLinecap: 'round' } as const;

const EXPRESSIONS: Record<Mood, (lip: string) => Expression> = {
  serene: (lip) => ({
    brows: { right: [72.6, 69.6, 74], left: [72.6, 69.6, 74] },
    eye: { height: 4.9, iris: 3.4, look: [0, 0] },
    mouth: <path d="M111 110Q120 116.5 129 110" stroke={lip} {...LINE} />,
  }),
  joyful: (lip) => ({
    brows: { right: [70.8, 67, 71.8], left: [70.8, 67, 71.8] },
    eye: { height: 4.1, iris: 3.3, look: [0, -0.3] },
    mouth: (
      <>
        <path d="M108.5 107.5Q120 111 131.5 107.5Q130 119.5 120 119.5Q110 119.5 108.5 107.5Z" fill={lip} />
        <path d="M110.8 109Q120 111.7 129.2 109Q128.6 112.6 127 113.6Q120 115 113 113.6Q111.4 112.6 110.8 109Z" className="fill-ink" />
      </>
    ),
  }),
  thoughtful: (lip) => ({
    brows: { right: [70.5, 66, 69.5], left: [75, 72.5, 74.5] },
    eye: { height: 4.6, iris: 3.2, look: [1.7, -1.5] },
    mouth: <path d="M114 112.5Q120.5 110 126.5 111.5" stroke={lip} {...LINE} />,
  }),
  stressed: (lip) => ({
    brows: { right: [70.5, 71, 75.5], left: [70.5, 71, 75.5] },
    eye: { height: 4.5, iris: 2.9, look: [0, 0.4] },
    mouth: <path d="M111.5 113.5q2.8-3.4 5.7-.8t5.7-.4t5.6-.8" stroke={lip} {...LINE} />,
  }),
  shocked: (lip) => ({
    brows: { right: [67.5, 63.5, 67], left: [67.5, 63.5, 67] },
    eye: { height: 6.3, iris: 2.7, look: [0, 0] },
    mouth: (
      <>
        <ellipse cx="120" cy="114" rx="5.2" ry="6.4" fill={lip} />
        <ellipse cx="120" cy="114.6" rx="3.1" ry="4.2" className="fill-canvas/70" />
      </>
    ),
  }),
};

interface FaceProps {
  build: Build;
  palette: Palette;
  mood: Mood;
  age: number;
  isAnimated: boolean;
}

export function Face({ build, palette, mood, age, isAnimated }: FaceProps) {
  const { skin, shade, lip, hair, eye: eyeColor } = palette;
  const { brows, eye, mouth } = EXPRESSIONS[mood](lip);
  const { y: eyeY, scale } = build.eyes;
  const lowered = eyeY - 85;
  return (
    <>
      <ellipse cx="87" cy="89" rx="5.5" ry="8.5" fill={skin} />
      <ellipse cx="153" cy="89" rx="5.5" ry="8.5" fill={skin} />
      <path d="M85.5 86q3 3 .6 7M154.5 86q-3 3-.6 7" fill="none" stroke={shade} strokeWidth="1.5" strokeLinecap="round" />
      <path d={build.face} fill={skin} />
      {/* Une ombre légère d'un seul côté suffit à donner du volume. */}
      <path d="M136 44C150 52 156 72 153 92C150 108 142 119 128 127.5C138 112 144 96 143.5 78C143 64 141 53 136 44Z" fill={shade} opacity=".22" />
      <Wrinkles age={age} color={shade} />
      {mood === 'joyful' && (
        <g fill={lip} opacity=".2">
          <ellipse cx="101" cy={99 + lowered / 2} rx="7" ry="4.2" />
          <ellipse cx="139" cy={99 + lowered / 2} rx="7" ry="4.2" />
        </g>
      )}
      <g transform={`translate(0 ${lowered})`}>
        <g fill="none" stroke={hair} strokeWidth="3.4" strokeLinecap="round">
          <path className="character-part" d={getBrow(brows.right, 1)} />
          <path className="character-part" d={getBrow(brows.left, -1)} />
        </g>
        <g className={isAnimated ? 'motion-safe:animate-blink' : undefined} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
          <Eye side={-1} eye={eye} scale={scale} color={eyeColor} lid={shade} />
          <Eye side={1} eye={eye} scale={scale} color={eyeColor} lid={shade} />
        </g>
      </g>
      <path d={`M121 ${91 + lowered / 2}q2.6 6 1.4 8.6q-2 1.6-5 .9`} fill="none" stroke={shade} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <g transform={lowered ? `translate(0 ${lowered * 0.2})` : undefined}>{mouth}</g>
      {mood === 'stressed' && (
        <path d="M149.5 92c2.4 3.2 3.6 5.2 3.6 7a3.6 3.6 0 0 1-7.2 0c0-1.8 1.2-3.8 3.6-7z" className="fill-ink/80" />
      )}
    </>
  );
}

const getBrow = ([inner, middle, outer]: [number, number, number], side: 1 | -1): string =>
  `M${AXIS + side * 7.5} ${inner}Q${AXIS + side * 15} ${middle - 1.5} ${AXIS + side * 22} ${outer}`;

interface EyeProps {
  side: 1 | -1;
  eye: Expression['eye'];
  scale: number;
  color: string;
  lid: string;
}

function Eye({ side, eye: { height, iris, look }, scale, color, lid }: EyeProps) {
  const x = AXIS + side * 14.5;
  const width = 6 * scale;
  const ry = height * scale;
  return (
    <g>
      <ellipse cx={x} cy="85" rx={width} ry={ry} className="fill-ink" />
      <circle cx={x + look[0]} cy={85 + look[1]} r={iris * scale} fill={color} />
      <circle cx={x + look[0]} cy={85 + look[1]} r={iris * scale * 0.52} className="fill-canvas" />
      <circle cx={x + look[0] + 1.1} cy={85 + look[1] - 1.2} r={0.9 * scale} className="fill-ink" />
      <path d={`M${x - width - 0.6} ${85.4 - ry * 0.2}Q${x} ${85 - ry * 1.55} ${x + width + 0.6} ${85.4 - ry * 0.2}`} fill="none" stroke={lid} strokeWidth="2.2" strokeLinecap="round" />
    </g>
  );
}

/** Le visage se marque peu à peu : le coin des yeux, puis les joues, puis le front. */
function Wrinkles({ age, color }: { age: number; color: string }) {
  const fade = (from: number) => clamp((age - from) / 20, 0, 1) * 0.75;
  if (age <= 38) {
    return null;
  }
  return (
    <g fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round">
      <path d="M145 82l3.5-1.6M145.3 86l3.7 .2M95 82l-3.5-1.6M94.7 86l-3.7 .2" opacity={fade(38)} />
      <path d="M107.5 98.5q-3.5 4.5-3 10M132.5 98.5q3.5 4.5 3 10M100 93.5q5 2.2 10 .6M140 93.5q-5 2.2-10 .6" opacity={fade(48)} />
      <path d="M107 63.5q13-2.8 26 0M110.5 58.5q9.5-2 19 0" opacity={fade(58)} />
    </g>
  );
}

const BEARD =
  'M87 87C87.5 103 92.5 114 101 121.5C107.5 128 114 130.8 120 130.8C126 130.8 132.5 128 139 121.5C147.5 114 152.5 103 153 87C150.5 97 145.5 103 138 104.2C131 105 126 102.8 120 104.4C114 102.8 109 105 102 104.2C94.5 103 89.5 97 87 87Z';
const FULL_BEARD =
  'M86.5 84C86 104 89 119 99 130C106 138 114 141 120 141C126 141 134 138 141 130C151 119 154 104 153.5 84C151 95 146 101.5 138 103C131 104 126 101.8 120 103.4C114 101.8 109 104 102 103C94 101.5 89 95 86.5 84Z';
const MOUTH_HOLE = 'M109 111.8a11 6 0 1 0 22 0a11 6 0 1 0-22 0Z';

export function Beard({ beardId, palette }: { beardId: string; palette: Palette }) {
  const { hair, hairLight } = palette;
  switch (beardId) {
    case 'stubble':
      return <path d={BEARD + MOUTH_HOLE} fillRule="evenodd" fill={hair} opacity=".3" />;
    case 'short':
      return <path d={BEARD + MOUTH_HOLE} fillRule="evenodd" fill={hair} />;
    case 'full':
      return (
        <>
          <path d={FULL_BEARD + MOUTH_HOLE} fillRule="evenodd" fill={hair} />
          <path d="M105 124q4 6 9 8.5M135 124q-4 6-9 8.5M120 124v10" fill="none" stroke={hairLight} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case 'moustache':
      return <path d="M105.5 108.5C109 101.5 116 101 120 104C124 101 131 101.5 134.5 108.5C129 109.5 123.5 108.5 120 106.8C116.5 108.5 111 109.5 105.5 108.5Z" fill={hair} />;
    default:
      return null;
  }
}

const FRAMES: Record<string, ReactNode> = {
  round: (
    <>
      <circle cx="105.5" cy="86" r="11" />
      <circle cx="134.5" cy="86" r="11" />
      <path d="M116.5 84q3.5-2 7 0M94.5 84l-7-1.5M145.5 84l7-1.5" />
    </>
  ),
  square: (
    <>
      <rect x="94" y="77" width="22.5" height="17.5" rx="4.5" />
      <rect x="123.5" y="77" width="22.5" height="17.5" rx="4.5" />
      <path d="M116.5 83q3.5-2 7 0M94 82.5l-7-1M146 82.5l7-1" />
    </>
  ),
  thin: (
    <>
      <rect x="95" y="79.5" width="21" height="13" rx="6.5" />
      <rect x="124" y="79.5" width="21" height="13" rx="6.5" />
      <path d="M116 84.5q4-2 8 0M95 84l-8-1.5M145 84l8-1.5" />
    </>
  ),
};

/** Lunettes de vue : une monture claire, lisible sur toutes les peaux. */
export function Glasses({ glassesId, eyeY }: { glassesId: string; eyeY: number }) {
  const frame = FRAMES[glassesId];
  return frame ? (
    <g
      transform={`translate(0 ${eyeY - 85})`}
      className="fill-ink/10 stroke-canvas"
      strokeWidth={glassesId === 'thin' ? 1.6 : 2.6}
      strokeLinecap="round"
    >
      {frame}
    </g>
  ) : null;
}
