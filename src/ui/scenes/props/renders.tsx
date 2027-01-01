import type { ReactNode } from 'react';
import { Dog } from '../../character/Dog';
import { getRenderUrl } from '../../renders';
import { ACCENT, BASE, LIGHT, Line, SHADE, Sparkle, Steam, TextLines, type Belongings, type Drawing } from '../kit';

// Objets en trois dimensions, rendus avec Blender : la voiture et le logement du joueur, les hôtels,
// le trophée. Ce qui leur arrive reste dessiné et animé par-dessus.

const DEFAULT_CAR = 'city';
const DEFAULT_HOME = 'studio';

/** Points de repère de chaque voiture, dans le carré de 100. */
const CAR_SPOTS: Record<string, { roof: number; hood: [number, number]; door: [number, number] }> = {
  city: { roof: 27, hood: [8, 50], door: [66, 61] },
  sedan: { roof: 44, hood: [17, 66], door: [68, 66] },
  premium: { roof: 49, hood: [15, 69], door: [66, 71] },
};

/** Voiture vue de trois quarts, l'avant à gauche. */
const Car = ({ carId = DEFAULT_CAR, className }: { carId?: string; className?: string }) => (
  <image href={getRenderUrl(`car-${carId}`)} x="-14" y="20" width="128" height="80" className={className} />
);

const getSpots = (carId = DEFAULT_CAR) => CAR_SPOTS[carId] ?? CAR_SPOTS[DEFAULT_CAR];

const SleepingCar = ({ carId }: Belongings) => {
  const { roof } = getSpots(carId);
  return (
    <>
      <Car carId={carId} />
      {[0, 1, 2].map((index) => (
        <g key={index} transform={`translate(${66 + index * 11} ${roof - 6 - index * 10}) scale(${0.7 + index * 0.25})`}>
          <Line
            d="M0 0h8l-8 9h8"
            tone="accent"
            width={2.6}
            className="motion-safe:animate-glow"
            style={{ animationDelay: `${index * -0.8}s` }}
          />
        </g>
      ))}
    </>
  );
};

const Place = ({ name }: { name: string }) => (
  <image href={getRenderUrl(name)} x="-14" y="2" width="128" height="96" />
);

/** Panneau planté devant un bâtiment. */
const ForSale = ({ children }: { children: ReactNode }) => (
  <>
    {children}
    <g className="pivot-bottom animate-place" style={{ animationDelay: '520ms' }}>
      <rect x="78" y="58" width="4" height="38" rx="1.5" className={SHADE} />
      <rect x="54" y="50" width="52" height="27" rx="3" className={LIGHT} />
      <text x="80" y="65" textAnchor="middle" fontSize="9.5" fontWeight="600" className="fill-prop-dark">
        À vendre
      </text>
      <rect x="58" y="70" width="44" height="3" rx="1.5" className={ACCENT} />
    </g>
  </>
);

export const RENDERS: Record<string, Drawing> = {
  car: ({ carId }) => <Car carId={carId} className="motion-safe:animate-rumble" />,
  'car-smoke': ({ carId }) => {
    const [x, y] = getSpots(carId).hood;
    return (
      <>
        <Car carId={carId} />
        <circle cx={x + 6} cy={y} r="17" className={`${ACCENT} opacity-35 blur-[6px] motion-safe:animate-glow`} />
        <g transform={`translate(${x - 8} ${y - 4}) scale(1.7)`}>
          <Steam x={0} y={0} />
        </g>
      </>
    );
  },
  'car-bump': ({ carId }) => {
    const [x, y] = getSpots(carId).hood;
    return (
      <>
        <Car carId={carId} />
        <g className="pivot animate-place" style={{ animationDelay: '420ms' }}>
          <path
            d="M0 -20l5 11 11-6-4 12 12 4-12 5 5 11-12-5-5 12-5-12-12 5 5-11-12-5 12-4-4-12 11 6Z"
            transform={`translate(${x - 12} ${y + 12}) scale(.95)`}
            className={ACCENT}
          />
        </g>
        <Line d={`M${x - 20} ${y - 14}l-6-7M${x - 4} ${y - 18}l1-9`} tone="light" width={2.4} className="motion-safe:animate-glow" />
      </>
    );
  },
  'car-scratch': ({ carId }) => {
    const [x, y] = getSpots(carId).door;
    return (
      <>
        <Car carId={carId} />
        <Line d={`M${x - 26} ${y + 6}l13-5 5 4 14-7 6 4 16-8`} tone="accent" width={2.8} isDrawn />
      </>
    );
  },
  'car-asleep': SleepingCar,
  // Une citadine quelconque, qui n'est pas celle du joueur.
  'city-car-asleep': () => <SleepingCar carId={DEFAULT_CAR} />,
  'car-fine': ({ carId }) => {
    const { roof } = getSpots(carId);
    return (
      <>
        <Car carId={carId} />
        <g className="pivot-bottom motion-safe:animate-swing">
          <g transform={`rotate(-14 34 ${roof + 24})`}>
            <rect x="24" y={roof - 6} width="20" height="28" rx="2" className={LIGHT} />
            <rect x="24" y={roof - 6} width="20" height="7" rx="2" className={ACCENT} />
            <TextLines x={28} y={roof + 5} widths={[12, 9, 11]} gap={5} />
          </g>
        </g>
      </>
    );
  },
  'car-loaded': ({ carId }) => {
    const { roof } = getSpots(carId);
    return (
      <g className="motion-safe:animate-rumble">
        <Car carId={carId} />
        <rect x="40" y={roof - 12} width="38" height="13" rx="3" className={BASE} />
        <path d={`M48 ${roof - 12}h4v13h-4ZM66 ${roof - 12}h4v13h-4Z`} className="fill-canvas/25" />
        <rect x="46" y={roof - 24} width="24" height="12" rx="3" className={ACCENT} />
        <circle cx="76" cy={roof - 17} r="5" className={LIGHT} />
      </g>
    );
  },
  house: () => (
    <>
      <Place name="home-parents" />
      <Steam x={46} y={4} />
    </>
  ),
  'home-for-sale': ({ homeId = DEFAULT_HOME }) => (
    <ForSale>
      <Place name={`home-${homeId}`} />
    </ForSale>
  ),
  'hotel-for-sale': () => (
    <ForSale>
      <Place name="hotel-grand" />
    </ForSale>
  ),
  laurels: () => (
    <>
      <image href={getRenderUrl('laurels')} x="-8" y="-16" width="116" height="116" />
      <Sparkle x={8} y={14} />
      <Sparkle x={94} y={30} size={8} />
    </>
  ),
  dog: () => <Dog x="4" y="4" width="92" height="92" />,
};
