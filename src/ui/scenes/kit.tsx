import type { ReactNode, SVGProps } from 'react';

// Briques communes aux dessins des scènes. Les objets tiennent dans un carré de 100, posés sur une
// ligne à 96, éclairés par la gauche. Ils sont gris ; seul ce qui compte prend la couleur du moment.

export const LIGHT = 'fill-prop-light';
export const BASE = 'fill-prop';
export const SHADE = 'fill-prop-shade';
export const DARK = 'fill-prop-dark';
/** Émeraude pour une occasion, corail pour un coup dur, blanc le reste du temps. */
export const ACCENT = 'fill-(--accent)';

/** Formes du décor, à peine plus claires que le fond. */
export const FAR = 'fill-ink/5';
export const NEAR = 'fill-ink/9';

/** Biens du joueur que certains dessins montrent tels qu'ils sont. */
export interface Belongings {
  carId?: string;
  homeId?: string;
}

export type Drawing = (belongings: Belongings) => ReactNode;

const STROKES = {
  light: 'stroke-prop-light',
  base: 'stroke-prop',
  shade: 'stroke-prop-shade',
  dark: 'stroke-prop-dark',
  accent: 'stroke-(--accent)',
  far: 'stroke-ink/10',
} as const;

type LineProps = Omit<SVGProps<SVGPathElement>, 'd'> & {
  d: string;
  tone?: keyof typeof STROKES;
  width?: number;
  /** Se trace sous les yeux du joueur. */
  isDrawn?: boolean;
};

/** Trait arrondi. */
export function Line({ d, tone = 'shade', width = 3, isDrawn, className = '', ...props }: LineProps) {
  return (
    <path
      d={d}
      fill="none"
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      pathLength={isDrawn ? 1 : undefined}
      strokeDasharray={isDrawn ? 1 : undefined}
      className={`${STROKES[tone]} ${isDrawn ? 'animate-draw' : ''} ${className}`}
      {...props}
    />
  );
}

interface TextLinesProps {
  x: number;
  y: number;
  widths: number[];
  gap?: number;
  className?: string;
}

/** Lignes d'un texte trop petit pour être lu. */
export const TextLines = ({ x, y, widths, gap = 8, className = SHADE }: TextLinesProps) =>
  widths.map((width, index) => (
    <rect key={index} x={x} y={y + index * gap} width={width} height="3" rx="1.5" className={className} />
  ));

interface SheetProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  children?: ReactNode;
}

/** Feuille au coin plié. */
export function Sheet({ x = 24, y = 10, width = 52, height = 72, children }: SheetProps) {
  const right = x + width;
  const bottom = y + height;
  return (
    <>
      <path
        d={`M${x + 4} ${y}H${right - 12}L${right} ${y + 12}V${bottom - 4}Q${right} ${bottom} ${right - 4} ${bottom}H${x + 4}Q${x} ${bottom} ${x} ${bottom - 4}V${y + 4}Q${x} ${y} ${x + 4} ${y}Z`}
        className={LIGHT}
      />
      <path d={`M${right - 12} ${y}V${y + 9}Q${right - 12} ${y + 12} ${right - 9} ${y + 12}H${right}Z`} className={BASE} />
      {children}
    </>
  );
}

/** Petite étoile à quatre branches : quelque chose brille. */
export const Sparkle = ({ x, y, size = 6 }: { x: number; y: number; size?: number }) => (
  <path
    d={`M${x} ${y - size}Q${x} ${y} ${x + size} ${y}Q${x} ${y} ${x} ${y + size}Q${x} ${y} ${x - size} ${y}Q${x} ${y} ${x} ${y - size}Z`}
    className={`${ACCENT} pivot motion-safe:animate-glow`}
  />
);

/** Trois volutes de vapeur. */
export const Steam = ({ x, y }: { x: number; y: number }) =>
  [0, 1, 2].map((index) => (
    <Line
      key={index}
      d={`M${x + index * 8} ${y}q-4 -5 0 -9t0 -9`}
      tone="light"
      width={2}
      className="opacity-0 motion-safe:animate-steam"
      style={{ animationDelay: `${index * 0.7}s` }}
    />
  ));

/** Ombre au sol, sous un objet posé. */
export const Shadow = ({ x = 50, y = 96, radius = 34 }: { x?: number; y?: number; radius?: number }) => (
  <ellipse cx={x} cy={y} rx={radius} ry={radius * 0.09} className="fill-canvas/45" />
);
