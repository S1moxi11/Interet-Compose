import type { ReactNode } from 'react';
import { AXIS, getWrist, lighten, mixColors, type Build } from './anatomy';

// Montres et accessoires. Un accessoire se porte sur la tête, sur les yeux ou autour du cou.

interface AccessoryProps {
  build: Build;
  colors: string[];
}

interface Accessory {
  /** Où il se porte : ce qu'il cache, et comment le montrer de près. */
  place: 'head' | 'eyes' | 'neck' | 'lapel';
  Drawing: (props: AccessoryProps) => ReactNode;
}

export const ACCESSORIES: Record<string, Accessory> = {
  beanie: {
    place: 'head',
    Drawing: ({ colors: [color, shade] }) => (
      <>
        <path d="M83 66C80 36 97 21 120 21C143 21 160 36 157 66Z" fill={color} />
        <path d="M104 26q-6 14-6 32M120 22v36M136 26q6 14 6 32" fill="none" stroke={shade} strokeWidth="1.8" />
        <rect x="80" y="54" width="80" height="17" rx="7" fill={lighten(color, 0.08)} />
        <path d="M90 56v13M100 56v13M110 56v13M120 56v13M130 56v13M140 56v13M150 56v13" stroke={shade} strokeWidth="1.6" />
      </>
    ),
  },
  sunglasses: {
    place: 'eyes',
    Drawing: ({ colors: [lens, frame], build }) => (
      <g transform={`translate(0 ${build.eyes.y - 85})`}>
        <path d="M94 77.5h23c1 9-3 18-11.5 18S93 87 94 77.5zM146 77.5h-23c-1 9 3 18 11.5 18S147 87 146 77.5z" fill={lens} stroke={frame} strokeWidth="2" strokeLinejoin="round" />
        <path d="M117 80q3-1.5 6 0M94 79l-7-1.5M146 79l7-1.5" fill="none" stroke={lens} strokeWidth="3" strokeLinecap="round" />
        <path d="M99 91l9-11M128 91l9-11" className="stroke-ink" strokeWidth="2" strokeLinecap="round" opacity=".22" />
      </g>
    ),
  },
  scarf: {
    place: 'neck',
    Drawing: ({ build: { neck }, colors: [color, shade] }) => (
      <>
        <path d={`M${AXIS + 2} 158h19l4 66h-19z`} fill={shade} />
        <path d={`M${AXIS + 8} 224v7M${AXIS + 13} 224v7M${AXIS + 18} 224v7M${AXIS + 23} 224v7`} stroke={shade} strokeWidth="2" strokeLinecap="round" />
        <path d={`M${AXIS - neck - 13} 140Q120 134 ${AXIS + neck + 13} 140Q${AXIS + neck + 17} 156 ${AXIS + 12} 167Q120 172 ${AXIS - 12} 167Q${AXIS - neck - 17} 156 ${AXIS - neck - 13} 140Z`} fill={color} />
        <path d={`M${AXIS - neck - 9} 151Q120 160 ${AXIS + neck + 11} 147`} fill="none" stroke={shade} strokeWidth="2.2" strokeLinecap="round" />
      </>
    ),
  },
  silk: {
    place: 'neck',
    Drawing: ({ build: { neck }, colors: [color, accent] }) => (
      <>
        <path d={`M${AXIS - neck - 5} 137Q120 156 ${AXIS + neck + 5} 137L${AXIS + neck + 4} 146Q120 166 ${AXIS - neck - 4} 146Z`} fill={color} />
        <path d="M120 157l-17 14 5 6zM120 157l14 19 6-5z" fill={color} stroke={accent} strokeWidth="1.5" strokeLinejoin="round" />
        <circle cx="120" cy="156.5" r="5" fill={accent} />
      </>
    ),
  },
  pin: {
    place: 'lapel',
    Drawing: ({ colors: [color, shade] }) => (
      <g transform="translate(99 171)">
        <path d="M0 8C-7 5-8-3-4-8C-4-3-3 3 0 8ZM0 8C7 5 8-3 4-8C4-3 3 3 0 8Z" fill={color} stroke={shade} strokeWidth=".8" strokeLinejoin="round" />
      </g>
    ),
  },
};

/** Montre : un bracelet, un boîtier, un cadran. Les plus belles ont aussi des index. */
const WATCHES: Record<string, { size: number; hasMarks: boolean }> = {
  quartz: { size: 6, hasMarks: false },
  steel: { size: 6.4, hasMarks: false },
  automatic: { size: 7, hasMarks: true },
  gold: { size: 7, hasMarks: true },
};

export const DRAWN_WATCHES = Object.keys(WATCHES);

export function Watch({ look, colors: [band, dial], build }: AccessoryProps & { look: string }) {
  const { x, y } = getWrist(build);
  const { size, hasMarks } = WATCHES[look];
  const width = build.arm * 0.8 + 3;
  const hand = mixColors(dial, band, 0.9);
  return (
    <g>
      <rect x={x - width / 2} y={y - 4} width={width} height="8" rx="3" fill={band} />
      <circle cx={x} cy={y} r={size + 1.6} fill={lighten(band, 0.18)} />
      <circle cx={x} cy={y} r={size} fill={dial} />
      {hasMarks && (
        <path d={`M${x} ${y - size + 1.5}v1.4M${x} ${y + size - 1.5}v-1.4M${x - size + 1.5} ${y}h1.4M${x + size - 1.5} ${y}h-1.4`} stroke={hand} strokeWidth=".9" />
      )}
      <path d={`M${x} ${y}V${y - size * 0.62}M${x} ${y}l${size * 0.42} ${size * 0.28}`} stroke={hand} strokeWidth="1.1" strokeLinecap="round" />
    </g>
  );
}
