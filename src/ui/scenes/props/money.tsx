import type { CSSProperties } from 'react';
import { ACCENT, BASE, DARK, LIGHT, Line, SHADE, Shadow, Sparkle, type Drawing } from '../kit';

// Argent : pièces, cartes, courbes, compteurs.

const Coin = ({ x, y, className = BASE }: { x: number; y: number; className?: string }) => (
  <>
    <path d={`M${x - 15} ${y}v7a15 5 0 0 0 30 0v-7Z`} className={SHADE} />
    <ellipse cx={x} cy={y} rx="15" ry="5" className={className} />
    <ellipse cx={x} cy={y} rx="8.5" ry="2.6" className="fill-canvas/20" />
  </>
);

const CURVES = {
  up: { line: 'M14 74C28 72 32 56 45 59S62 40 86 24', end: [86, 24] },
  down: { line: 'M14 26C28 28 34 44 46 40S64 66 86 74', end: [86, 74] },
} as const;

/** Courbe qui se trace sous les yeux du joueur. */
export const Curve = ({ trend }: { trend: keyof typeof CURVES }) => {
  const { line, end } = CURVES[trend];
  return (
    <>
      <path d={`${line}V84H14Z`} className={`${ACCENT} animate-fade opacity-15`} />
      <Line d={line} tone="accent" width={3.4} isDrawn />
      <circle cx={end[0]} cy={end[1]} r="8" className={`${ACCENT} opacity-30 motion-safe:animate-glow`} />
      <circle cx={end[0]} cy={end[1]} r="4" className={ACCENT} />
    </>
  );
};

const Chart = ({ trend }: { trend: keyof typeof CURVES }) => (
  <>
    <Shadow radius={42} />
    <rect x="3" y="8" width="94" height="86" rx="9" className={DARK} />
    <rect x="3.7" y="8.7" width="92.6" height="84.6" rx="8.5" fill="none" strokeWidth="1.4" className="stroke-prop-shade" />
    <Curve trend={trend} />
  </>
);

/** Étiquette au bout de son fil. */
const Tag = ({ symbol }: { symbol: string }) => (
  <g className="motion-safe:animate-swing" style={{ transformOrigin: '50px 2px' }}>
    <Line d="M50 2V26" tone="light" width={1.8} />
    <path d="M28 40L46 22Q50 18 54 22L72 40V88Q72 94 66 94H34Q28 94 28 88Z" className={LIGHT} />
    <circle cx="50" cy="32" r="4.5" className={DARK} />
    <text x="50" y="76" textAnchor="middle" fontSize="32" fontWeight="600" className={DARK}>
      {symbol}
    </text>
    <rect x="38" y="83" width="24" height="4" rx="2" className={ACCENT} />
  </g>
);

const Card = ({ isBlack = false }: { isBlack?: boolean }) => (
  <>
    <Shadow radius={38} />
    <g transform="rotate(-9 50 52)">
      <g className="motion-safe:animate-hover">
        <rect x="8" y="24" width="84" height="54" rx="7" className={isBlack ? 'fill-canvas' : LIGHT} />
        {isBlack && <rect x="8.7" y="24.7" width="82.6" height="52.6" rx="6.5" fill="none" strokeWidth="1.4" className="stroke-prop-shade" />}
        <rect x="16" y="36" width="14" height="11" rx="2.5" className={isBlack ? BASE : ACCENT} />
        <Line d="M34 37q4 4.5 0 9M39 35q6 6.5 0 13" tone={isBlack ? 'shade' : 'base'} width={1.8} />
        <rect x="16" y="56" width="44" height="4" rx="2" className={isBlack ? SHADE : BASE} />
        <rect x="16" y="65" width="26" height="4" rx="2" className={isBlack ? SHADE : BASE} />
        <circle cx="74" cy="66" r="7" className={isBlack ? SHADE : BASE} />
        <circle cx="82" cy="66" r="7" className={`${isBlack ? LIGHT : SHADE} opacity-80`} />
      </g>
    </g>
    {isBlack && <Sparkle x={86} y={22} size={7} />}
  </>
);

export const MONEY: Record<string, Drawing> = {
  coins: () => (
    <>
      <Shadow y={95} radius={42} />
      {[0, 1].map((index) => (
        <Coin key={index} x={24} y={86 - index * 8} />
      ))}
      {[0, 1, 2, 3].map((index) => (
        <Coin key={index} x={76} y={86 - index * 8} className={index === 3 ? LIGHT : BASE} />
      ))}
      {[0, 1, 2, 3, 4, 5].map((index) => (
        <Coin key={index} x={50} y={88 - index * 8} />
      ))}
      <g className="motion-safe:animate-hover">
        <Coin x={50} y={36} className={ACCENT} />
      </g>
    </>
  ),
  'piggy-bank': () => (
    <>
      <Shadow radius={34} />
      <circle cx="52" cy="14" r="8" className={`${ACCENT} motion-safe:animate-drip`} style={{ '--fall': '22px' } as CSSProperties} />
      <path d="M26 80h11v14H26ZM60 80h11v14H60Z" className={SHADE} />
      <path d="M14 62Q14 38 46 38H58q8 0 13 5l9-5v12q6 6 7 12h5q3 0 3 3v10q0 3-3 3h-6Q80 88 60 88H38Q14 88 14 62Z" className={BASE} />
      <path d="M14 62Q14 38 46 38H58q8 0 13 5Q50 40 40 50T30 86Q14 82 14 62Z" className={LIGHT} />
      <rect x="42" y="38" width="20" height="4" rx="2" className={DARK} />
      <circle cx="76" cy="59" r="2.8" className={DARK} />
      <Line d="M14 60q-8-2-6-9" tone="base" width={3} />
    </>
  ),
  card: () => <Card />,
  'black-card': () => <Card isBlack />,
  'chart-up': () => <Chart trend="up" />,
  'chart-down': () => <Chart trend="down" />,
  'price-tag': () => <Tag symbol="€" />,
  percent: () => <Tag symbol="%" />,
  scales: () => (
    <>
      <Shadow radius={26} />
      <path d="M47 20h6V88H47ZM34 88H66L70 95H30Z" className={BASE} />
      <circle cx="50" cy="18" r="6" className={LIGHT} />
      <g className="motion-safe:animate-swing" style={{ transformOrigin: '50px 22px' }}>
        <rect x="10" y="20" width="80" height="5" rx="2.5" className={LIGHT} />
        <Line d="M14 25L4 56H24ZM86 25L76 56H96Z" tone="base" width={1.6} />
        <path d="M2 56H26a12 10 0 0 1-24 0Z" className={ACCENT} />
        <path d="M74 56H98a12 10 0 0 1-24 0Z" className={LIGHT} />
      </g>
    </>
  ),
  meter: () => (
    <>
      <Shadow radius={34} />
      <Line d="M10 84H90" tone="shade" width={9} />
      <circle cx="50" cy="48" r="40" className={LIGHT} />
      <circle cx="50" cy="48" r="32" className={DARK} />
      <Line d="M28 62A26 26 0 0 1 60 24" tone="shade" width={5} />
      <Line d="M64 26A26 26 0 0 1 72 62" tone="accent" width={5} className="motion-safe:animate-glow" />
      <g style={{ transformOrigin: '50px 50px', rotate: '42deg' }}>
        <g className="motion-safe:animate-swing" style={{ transformOrigin: '50px 50px' }}>
          <path d="M47.5 50L50 24L52.5 50Z" className={LIGHT} />
        </g>
      </g>
      <circle cx="50" cy="50" r="5" className={LIGHT} />
      <rect x="38" y="62" width="24" height="9" rx="2" className={SHADE} />
    </>
  ),
  'fuel-pump': () => (
    <>
      <Shadow x={46} radius={34} />
      <path d="M20 14Q20 8 26 8H58Q64 8 64 14V94H20Z" className={LIGHT} />
      <path d="M56 8H58Q64 8 64 14V94H56Z" className={BASE} />
      <rect x="26" y="16" width="30" height="24" rx="3" className={DARK} />
      {[0, 1, 2].map((index) => (
        <rect key={index} x={30 + index * 8} y="21" width="5.5" height="14" rx="1.5" className={`${ACCENT} motion-safe:animate-glow`} style={{ animationDuration: `${0.4 + (2 - index) * 0.7}s` }} />
      ))}
      <rect x="26" y="48" width="30" height="5" rx="2" className={BASE} />
      <Line d="M64 50h6q6 0 6 7V76q0 7 6 7t6-7V40L78 28" tone="shade" width={4} />
      <path d="M74 24l8-5 10 10v12H82Z" className={SHADE} />
      <rect x="14" y="90" width="56" height="6" rx="2" className={SHADE} />
    </>
  ),
  jar: () => (
    <>
      <Shadow radius={38} />
      <path d="M16 36H50V88Q50 94 44 94H22Q16 94 16 88Z" className="fill-ink/22" />
      <path d="M16 58H50V88Q50 94 44 94H22Q16 94 16 88Z" className={BASE} />
      <rect x="14" y="28" width="38" height="9" rx="3" className={SHADE} />
      <path d="M56 22H90V88Q90 94 84 94H62Q56 94 56 88Z" className="fill-ink/22" />
      <path d="M56 78H90V88Q90 94 84 94H62Q56 94 56 88Z" className={`${ACCENT} pivot-bottom animate-grow`} />
      <rect x="54" y="14" width="38" height="9" rx="3" className={SHADE} />
      <rect x="22" y="64" width="22" height="14" rx="2" className={LIGHT} />
      <Line d="M61 30V70" tone="light" width={2} className="opacity-50" />
    </>
  ),
  padlock: () => (
    <>
      <Shadow radius={32} />
      <Line d="M31 50V32a19 19 0 0 1 38 0V50" tone="base" width={9} />
      <rect x="18" y="44" width="64" height="50" rx="9" className={LIGHT} />
      <path d="M70 44H73Q82 44 82 53V85Q82 94 73 94H70Z" className={BASE} />
      <circle cx="49" cy="64" r="7" className={ACCENT} />
      <path d="M46 66H52L54 82H44Z" className={ACCENT} />
    </>
  ),
};
