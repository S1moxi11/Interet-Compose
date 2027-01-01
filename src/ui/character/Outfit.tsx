import { useId, type ReactNode } from 'react';
import {
  AXIS,
  getArm,
  getNeckline,
  getPanel,
  getTorso,
  lighten,
  mixColors,
  type Build,
  type Palette,
} from './anatomy';

// Vêtements : chaque `look` de wardrobe.json a son dessin, taillé sur la silhouette.

interface LookProps {
  build: Build;
  palette: Palette;
  /** Couleurs du vêtement, dans l'ordre de wardrobe.json : tissu, ombre, puis détails. */
  colors: string[];
}

const SIDES = [1, -1] as const;
const LONG = 313;
const SHORT = 212;

const line = (color: string, width = 1.8) =>
  ({ fill: 'none', stroke: color, strokeWidth: width, strokeLinecap: 'round', strokeLinejoin: 'round' }) as const;

/** Points symétriques, écrits pour le côté droit : `x` se compte depuis l'axe du corps. */
const polygon = (side: 1 | -1, points: [x: number, y: number][]): string =>
  points.map(([x, y]) => `${AXIS + side * x},${y}`).join(' ');

function Trousers({ build, color }: { build: Build; color?: string }) {
  const left = AXIS - build.hip - 1;
  const right = AXIS + build.hip + 1;
  return (
    <>
      <path d={`M${left} 300H${right}L${right - 1} 400H${left + 1}Z`} fill={color} className={color ? undefined : 'fill-line'} />
      <path d="M120 326V400" className="stroke-canvas/50" strokeWidth="2" />
    </>
  );
}

/** Bras nus, visibles sous des manches courtes. */
function BareArms({ build, palette }: { build: Build; palette: Palette }) {
  return SIDES.map((side) => (
    <g key={side} fill="none" strokeLinecap="round">
      <path d={getArm(build, side, LONG)} stroke={palette.shade} strokeWidth={build.arm - 3} transform={`translate(${-side * 1.4} 0)`} />
      <path d={getArm(build, side, LONG)} stroke={palette.skin} strokeWidth={build.arm - 3} />
    </g>
  ));
}

export function Hands({ build, palette }: { build: Build; palette: Palette }) {
  const offset = build.shoulder - build.arm / 2 + 8;
  const width = build.arm * 0.4;
  return SIDES.map((side) => (
    <g key={side} transform={`translate(${AXIS + side * offset} 0) scale(${side} 1)`}>
      <path d={`M${-width} 306H${width}L${width + 0.6} 326C${width + 1.5} 338 ${width - 1} 347 0 347C${-width - 1} 347 ${-width - 2} 338 ${-width - 0.6} 326Z`} fill={palette.skin} />
      <path d={`M${-width - 0.6} 324q-4 5-2.5 12`} {...line(palette.skin, 4.5)} />
      <path d="M-1.5 338v6M2 338v5.5" {...line(palette.shade, 1.2)} />
    </g>
  ));
}

interface SleevesProps {
  build: Build;
  color: string;
  shade: string;
  endY?: number;
  ease?: number;
  /** Rayures de la manche. */
  stripe?: string;
}

function Sleeves({ build, color, shade, endY = LONG, ease = 1, stripe }: SleevesProps) {
  const width = build.arm + ease;
  return SIDES.map((side) => {
    const arm = getArm(build, side, endY, ease);
    return (
      <g key={side} fill="none">
        <path d={arm} stroke={shade} strokeWidth={width} transform={`translate(${-side * 1.8} 0)`} />
        <path d={arm} stroke={color} strokeWidth={width} />
        <circle cx={AXIS + side * (build.shoulder - build.arm / 2 + ease / 2)} cy={162 + build.arm / 2} r={width / 2} fill={color} />
        {stripe && <path d={arm} stroke={stripe} strokeWidth={width} strokeDasharray="5 8" strokeDashoffset="-6" />}
      </g>
    );
  });
}

/** Col de chemise, ouvert ou fermé. */
function Collar({ build: { neck }, color, shade, tip = 168 }: { build: Build; color: string; shade: string; tip?: number }) {
  return SIDES.map((side) => (
    <polygon
      key={side}
      points={polygon(side, [[1, tip - 8], [neck + 2, 137], [neck + 8, 147], [neck + 1, tip], [6, tip - 1]])}
      fill={color}
      stroke={shade}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  ));
}

function Buttons({ x = 0, ys, color }: { x?: number; ys: number[]; color: string }) {
  return ys.map((y) => <circle key={y} cx={AXIS + x} cy={y} r="2.2" fill={color} />);
}

const Folds = ({ build: { waist }, color }: { build: Build; color: string }) => (
  <path d={`M${AXIS - waist + 5} 262q9 7 17 5M${AXIS + waist - 4} 272q-9 6-15 4`} {...line(color, 1.6)} />
);

// ---------------------------------------------------------------------------
// Tenues
// ---------------------------------------------------------------------------

/** Encolure ronde, juste sous le cou. */
const CREW = 156;

function Tee({ build, palette, colors: [color, shade] }: LookProps) {
  return (
    <>
      <Trousers build={build} />
      <BareArms build={build} palette={palette} />
      <path d={getTorso(build, 2, 322, CREW)} fill={color} />
      <path d={getNeckline(build, CREW)} {...line(shade, 3)} />
      <Folds build={build} color={shade} />
      <Sleeves build={build} color={color} shade={shade} endY={SHORT} ease={5} />
    </>
  );
}

function Hoodie({ build, palette, colors: [color, shade] }: LookProps) {
  const { neck } = build;
  return (
    <>
      <Trousers build={build} />
      <path d={getTorso(build, 5, 326)} fill={color} />
      <path d={`M${AXIS - build.hip - 5} 319h${build.hip * 2 + 10}`} {...line(shade, 6)} strokeLinecap="butt" />
      <path d={`M${AXIS - 25} 304l6-32h38l6 32z`} fill={shade} opacity=".7" />
      <Sleeves build={build} color={color} shade={shade} ease={5} />
      <path d={`M${AXIS - neck - 13} 146C${AXIS - neck - 8} 131 ${AXIS + neck + 8} 131 ${AXIS + neck + 13} 146C${AXIS + neck + 8} 164 ${AXIS + 9} 172 120 173C${AXIS - 9} 172 ${AXIS - neck - 8} 164 ${AXIS - neck - 13} 146Z`} fill={shade} />
      <path d={`M${AXIS - neck} 138V147Q120 164 ${AXIS + neck} 147V138Z`} fill={palette.skin} />
      <path d={`M${AXIS - neck - 4} 141C${AXIS - neck - 8} 156 ${AXIS - 10} 169 120 171C${AXIS + 10} 169 ${AXIS + neck + 8} 156 ${AXIS + neck + 4} 141`} {...line(color, 6)} />
      <path d="M112 170v22M128 170v26" className="stroke-ink" fill="none" strokeWidth="2" strokeLinecap="round" opacity=".8" />
    </>
  );
}

function Striped({ build, colors: [color, stripe] }: LookProps) {
  const clipId = useId();
  const shade = mixColors(color, stripe, 0.18);
  const torso = getTorso(build, 2, 320, 152);
  return (
    <>
      <Trousers build={build} color={stripe} />
      <clipPath id={clipId}>
        <path d={torso} />
      </clipPath>
      <path d={torso} fill={color} />
      <g clipPath={`url(#${clipId})`}>
        <path d={[182, 195, 208, 221, 234, 247, 260, 273, 286, 299].map((y) => `M40 ${y}q80 7 160 0`).join('')} {...line(stripe, 4.5)} />
      </g>
      <path d={getNeckline(build, 152)} {...line(shade, 3)} />
      <Sleeves build={build} color={color} shade={shade} stripe={stripe} endY={300} ease={1} />
    </>
  );
}

function Shirt({ build, palette, colors: [color, shade] }: LookProps) {
  return (
    <>
      <Trousers build={build} />
      <path d={getTorso(build, 2, 322)} fill={color} />
      <polygon points={polygon(1, [[-build.neck - 2, 139], [0, 176], [build.neck + 2, 139]])} fill={palette.skin} />
      <path d="M120 176V322" {...line(shade, 1.6)} />
      <Buttons x={3.5} ys={[196, 222, 248, 274, 300]} color={shade} />
      <path d={`M${AXIS + 14} 198h16v13q-8 5-16 0z`} {...line(shade, 1.5)} />
      <Folds build={build} color={shade} />
      <Sleeves build={build} color={color} shade={shade} ease={2} />
      <Collar build={build} color={color} shade={shade} />
    </>
  );
}

function RollNeck({ build, colors: [color, shade] }: LookProps) {
  const { neck } = build;
  const light = lighten(color, 0.12);
  return (
    <>
      <Trousers build={build} />
      <path d={getTorso(build, 1, 322)} fill={color} />
      <Folds build={build} color={shade} />
      <Sleeves build={build} color={color} shade={shade} ease={0} />
      <path d={`M${AXIS - neck - 3} 129Q120 137 ${AXIS + neck + 3} 129L${AXIS + neck + 6} 150Q120 162 ${AXIS - neck - 6} 150Z`} fill={light} />
      <path d={`M${AXIS - neck - 4} 141Q120 151 ${AXIS + neck + 4} 141`} {...line(shade, 2)} />
    </>
  );
}

function Knit({ build, colors: [color, shade] }: LookProps) {
  const cable = [-16, 0, 16].map((x) => `M${AXIS + x} 180q5 8 0 16t0 16t0 16t0 16t0 16t0 16t0 16`).join('');
  return (
    <>
      <Trousers build={build} />
      <path d={getTorso(build, 4, 324, CREW)} fill={color} />
      <path d={cable} {...line(shade, 2.2)} opacity=".8" />
      <path d={`M${AXIS - build.hip - 4} 317h${build.hip * 2 + 8}`} {...line(shade, 7)} strokeLinecap="butt" />
      <Sleeves build={build} color={color} shade={shade} ease={4} />
      <path d={getNeckline(build, CREW)} {...line(shade, 6)} />
    </>
  );
}

interface JacketProps extends LookProps {
  /** Bas du décolleté de la veste. */
  opening: number;
  /** Revers : cranté, en pointe ou en châle. */
  lapel: 'notch' | 'peak' | 'shawl';
  lapelColor?: string;
  shirt: string;
  children?: ReactNode;
}

const LAPELS: Record<JacketProps['lapel'], [x: number, y: number][]> = {
  notch: [[11, 148], [31, 183], [24, 187], [30, 194]],
  peak: [[11, 148], [27, 180], [36, 176], [32, 194]],
  shawl: [[10, 149], [24, 172], [27, 188], [24, 202]],
};

function Jacket({ build, colors: [color, shade], opening, lapel, lapelColor, shirt, children }: JacketProps) {
  const { neck } = build;
  const [near, ...far] = LAPELS[lapel];
  return (
    <>
      <Trousers build={build} color={mixColors(color, shade, 0.5)} />
      <path d={getTorso(build, 4, 330, 160)} fill={color} />
      <polygon points={polygon(1, [[-neck - 3, 140], [0, 158], [neck + 3, 140], [0, opening]])} fill={shirt} />
      {children}
      {SIDES.map((side) => (
        <polygon
          key={side}
          points={polygon(side, [[neck + 2, 140], [neck + near[0], near[1]], ...far, [0, opening + 2]])}
          fill={lapelColor ?? lighten(color, 0.05)}
          stroke={shade}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      ))}
      <path d={`M120 ${opening}V330M${AXIS - 22} 284h-14M${AXIS + 22} 284h14`} {...line(shade, 1.8)} />
      <Sleeves build={build} color={color} shade={shade} ease={3} endY={310} />
    </>
  );
}

const PocketSquare = ({ color }: { color: string }) => (
  <path d="M143 206l3-8 4 4 4-6 4 10z" fill={color} />
);

function Suit(props: LookProps) {
  const { build, palette, colors } = props;
  const [, shade, shirt] = colors;
  return (
    <>
      <Jacket {...props} opening={236} lapel="notch" shirt={shirt}>
        <polygon points={polygon(1, [[-build.neck - 3, 139], [0, 174], [build.neck + 3, 139]])} fill={palette.skin} />
        <path d="M120 174V234" {...line(shade, 1)} opacity=".4" />
        <Collar build={build} color={shirt} shade={mixColors(shirt, shade, 0.35)} />
      </Jacket>
      <Buttons x={4} ys={[246, 268]} color={shade} />
    </>
  );
}

const Tie = ({ color, bottom }: { color: string; bottom: number }) => (
  <path d={`M114.5 158h11l-2.5 9 5 ${bottom - 176}-8 9-8-9 5-${bottom - 176}z`} fill={color} />
);

function SuitAndTie(props: LookProps) {
  const { build, colors } = props;
  const [, shade, shirt, tie] = colors;
  return (
    <>
      <Jacket {...props} opening={236} lapel="notch" shirt={shirt}>
        <Tie color={tie} bottom={234} />
        <Collar build={build} color={shirt} shade={mixColors(shirt, shade, 0.35)} tip={164} />
      </Jacket>
      <PocketSquare color={shirt} />
      <Buttons x={4} ys={[246, 268]} color={shade} />
    </>
  );
}

function Blazer(props: LookProps) {
  const { build, palette, colors } = props;
  const [, shade, silk] = colors;
  return (
    <>
      <Jacket {...props} opening={250} lapel="shawl" shirt={silk}>
        <path d={`M${AXIS - build.neck - 3} 139Q120 186 ${AXIS + build.neck + 3} 139Z`} fill={palette.skin} />
        <path d="M108 172q12 16 24 0M111 186q9 12 18 0" {...line(mixColors(silk, shade, 0.25), 1.6)} />
      </Jacket>
      <Buttons x={4} ys={[258]} color={shade} />
    </>
  );
}

function DoubleBreasted(props: LookProps) {
  const { build, colors } = props;
  const [, shade, shirt, tie] = colors;
  return (
    <>
      <Jacket {...props} opening={228} lapel="peak" shirt={shirt}>
        <Tie color={tie} bottom={226} />
        <Collar build={build} color={shirt} shade={mixColors(shirt, shade, 0.35)} tip={164} />
      </Jacket>
      <PocketSquare color={tie} />
      <Buttons x={-15} ys={[238, 258, 278]} color={mixColors(shade, shirt, 0.35)} />
      <Buttons x={15} ys={[238, 258, 278]} color={mixColors(shade, shirt, 0.35)} />
    </>
  );
}

function Tuxedo(props: LookProps) {
  const { build, colors } = props;
  const [color, shade, shirt] = colors;
  return (
    <>
      <Jacket {...props} opening={248} lapel="shawl" lapelColor={mixColors(color, shirt, 0.16)} shirt={shirt}>
        <Buttons ys={[186, 204, 222]} color={shade} />
        <Collar build={build} color={shirt} shade={mixColors(shirt, shade, 0.3)} tip={160} />
        <path d="M120 156l-15-7v15zM120 156l15-7v15z" fill={color} stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx="120" cy="156" r="3.6" fill={mixColors(color, shirt, 0.2)} />
      </Jacket>
      <PocketSquare color={shirt} />
      <Buttons x={4} ys={[258]} color={mixColors(color, shirt, 0.3)} />
    </>
  );
}

function Gown({ build, palette, colors: [color, shade] }: LookProps) {
  const { neck, shoulder, chest, waist, hip } = build;
  const at = (x: number, y: number) => `${AXIS + x} ${y}`;
  return (
    <>
      <path d={getTorso(build, -1, 300)} fill={palette.skin} />
      <BareArms build={build} palette={palette} />
      <path d="M106 158q8 3 12 7M134 158q-8 3-12 7" {...line(palette.shade, 1.6)} opacity=".7" />
      <path
        d={`M${at(-neck - 10, 151)}C${at(-12, 176)} ${at(10, 182)} ${at(chest + 1, 190)}C${at(chest, 226)} ${at(waist, 236)} ${at(waist, 260)}C${at(waist, 282)} ${at(hip + 2, 292)} ${at(hip + 5, 322)}L${at(hip + 14, 400)}H${AXIS - hip - 14}L${at(-hip - 5, 322)}C${at(-hip - 2, 292)} ${at(-waist, 282)} ${at(-waist, 260)}C${at(-waist, 236)} ${at(-chest, 226)} ${at(-chest - 2, 200)}C${at(-chest - 5, 184)} ${at(-shoulder + 2, 176)} ${at(-shoulder + 8, 158)}Z`}
        fill={color}
      />
      <path
        d={`M${at(-neck - 16, 160)}C${at(-14, 196)} ${at(8, 220)} ${at(waist - 6, 254)}M${at(-neck - 20, 172)}C${at(-18, 214)} ${at(0, 236)} ${at(waist - 12, 262)}M${at(-waist + 6, 270)}C${at(-6, 300)} ${at(-14, 350)} ${at(-20, 400)}M${at(waist - 8, 276)}C${at(14, 310)} ${at(18, 350)} ${at(16, 400)}`}
        {...line(shade, 2.2)}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Vestes et manteaux : ouverts, par-dessus la tenue
// ---------------------------------------------------------------------------

interface OpenCoatProps extends LookProps {
  ease: number;
  bottom: number;
  gaps: [top: number, bottom: number];
  /** Revers, du cou vers la poitrine. */
  collar: [x: number, y: number][];
  children?: ReactNode;
}

function OpenCoat({ build, colors: [color, shade], ease, bottom, gaps, collar, children }: OpenCoatProps) {
  return (
    <>
      {SIDES.map((side) => (
        <path key={side} d={getPanel(build, side, ease, bottom, gaps)} fill={color} stroke={shade} strokeWidth="1.5" />
      ))}
      <Sleeves build={build} color={color} shade={shade} ease={ease} endY={308} />
      {children}
      {SIDES.map((side) => (
        <polygon
          key={side}
          points={polygon(side, [[build.neck + 1, 138], ...collar.map(([x, y]): [number, number] => [build.neck + x, y])])}
          fill={lighten(color, 0.07)}
          stroke={shade}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      ))}
    </>
  );
}

function Overshirt(props: LookProps) {
  const { build, colors } = props;
  const [, shade] = colors;
  return (
    <>
      <Trousers build={build} />
      <path d={getTorso(build, 0, 316, CREW)} className="fill-ink" />
      <OpenCoat {...props} ease={4} bottom={324} gaps={[13, 15]} collar={[[11, 147], [14, 160], [3, 172], [-1, 160]]}>
        <path d={`M${AXIS + 20} 200h18v17q-9 5-18 0zM${AXIS - 20} 200h-18v17q9 5 18 0z`} {...line(shade, 1.7)} />
        <Buttons x={-16} ys={[232, 258, 284]} color={shade} />
      </OpenCoat>
    </>
  );
}

function DenimJacket(props: LookProps) {
  const { build, colors } = props;
  const [color, shade] = colors;
  const seam = lighten(color, 0.35);
  return (
    <OpenCoat {...props} ease={6} bottom={300} gaps={[12, 13]} collar={[[12, 147], [16, 162], [4, 176], [-1, 160]]}>
      <path d={`M${AXIS + 19} 196h20l-2 8-8 4-8-4zM${AXIS - 19} 196h-20l2 8 8 4 8-4z`} fill={shade} />
      <path d={`M${AXIS + 24} 212l-3 78M${AXIS - 24} 212l3 78M${AXIS + 16} 290H${AXIS + build.hip + 3}M${AXIS - 16} 290H${AXIS - build.hip - 3}`} {...line(seam, 1.2)} strokeDasharray="4 3" />
      <Buttons x={17} ys={[190, 216, 242, 268]} color={seam} />
    </OpenCoat>
  );
}

function Trench(props: LookProps) {
  const { build, colors } = props;
  const [, shade] = colors;
  return (
    <OpenCoat {...props} ease={8} bottom={400} gaps={[9, 12]} collar={[[14, 146], [27, 178], [16, 178], [19, 188], [-3, 214]]}>
      <path d={`M${AXIS + 10} 262H${AXIS + build.waist + 8}M${AXIS - 10} 262H${AXIS - build.waist - 8}`} {...line(shade, 11)} strokeLinecap="butt" />
      <rect x={AXIS + 13} y="255" width="12" height="14" rx="2.5" {...line(lighten(shade, 0.35), 2)} />
      <Buttons x={22} ys={[228, 246, 286, 308]} color={shade} />
      <Buttons x={-22} ys={[228, 246, 286, 308]} color={shade} />
    </OpenCoat>
  );
}

function WoolCoat(props: LookProps) {
  const [color, shade] = props.colors;
  return (
    <OpenCoat {...props} ease={8} bottom={400} gaps={[12, 15]} collar={[[14, 146], [24, 182], [15, 185], [20, 194], [0, 232]]}>
      <path d={`M${AXIS + 26} 292l14-4M${AXIS - 26} 292l-14-4`} {...line(shade, 3)} />
      <Buttons x={20} ys={[244, 270]} color={lighten(color, 0.25)} />
    </OpenCoat>
  );
}

function CashmereCoat(props: LookProps) {
  const [, shade] = props.colors;
  return (
    <OpenCoat {...props} ease={9} bottom={400} gaps={[12, 14]} collar={[[13, 145], [23, 170], [23, 200], [2, 262]]}>
      <path d={`M${AXIS + 24} 288h18v30h-18zM${AXIS - 24} 288h-18v30h18z`} {...line(shade, 1.7)} />
    </OpenCoat>
  );
}

/** Dessin de chaque `look`, tenue ou manteau. */
export const LOOKS: Record<string, (props: LookProps) => ReactNode> = {
  tee: Tee,
  hoodie: Hoodie,
  striped: Striped,
  overshirt: Overshirt,
  shirt: Shirt,
  'roll-neck': RollNeck,
  knit: Knit,
  suit: Suit,
  'suit-tie': SuitAndTie,
  blazer: Blazer,
  'double-breasted': DoubleBreasted,
  tuxedo: Tuxedo,
  gown: Gown,
  denim: DenimJacket,
  trench: Trench,
  wool: WoolCoat,
  cashmere: CashmereCoat,
};
