import type { ReactNode } from 'react';
import { FAR, Line, NEAR, type Drawing } from './kit';

// Décors, dans un cadre de 360 sur 156, au sol à 132. Ils disent où l'on est, sans jamais prendre
// la vedette : deux gris à peine plus clairs que le fond, et une lumière qui bouge parfois.

export const GROUND = 132;

const times = (count: number, draw: (index: number) => ReactNode) =>
  Array.from({ length: count }, (_, index) => draw(index));

interface BoxProps {
  x: number;
  y: number;
  width: number;
  height: number;
  radius?: number;
}

const Far = ({ x, y, width, height, radius = 2 }: BoxProps) => (
  <rect x={x} y={y} width={width} height={height} rx={radius} className={FAR} />
);
const Near = ({ x, y, width, height, radius = 2 }: BoxProps) => (
  <rect x={x} y={y} width={width} height={height} rx={radius} className={NEAR} />
);

/** Fenêtre à petits carreaux ; `children` se voit derrière la vitre. */
const Window = ({ x, y, width, height, children }: BoxProps & { children?: ReactNode }) => (
  <>
    <Far x={x} y={y} width={width} height={height} radius={4} />
    {children}
    <Line d={`M${x + width / 2} ${y}V${y + height}M${x} ${y + height * 0.45}H${x + width}`} tone="far" width={2.5} />
  </>
);

const Moon = ({ x, y }: { x: number; y: number }) => (
  <path d={`M${x} ${y}a9 9 0 1 0 9 12a7.5 7.5 0 0 1 -9 -12Z`} className="fill-ink/45" />
);

/** Immeubles : une ligne de toits, et quelques fenêtres encore allumées. */
const Skyline = ({ opacity = NEAR }: { opacity?: string }) => (
  <>
    <path
      d="M0 132V84H26V66H54V92H78V50H104V74H130V96H152V60H176V40H204V78H226V56H250V88H274V46H304V70H328V92H360V132Z"
      className={opacity}
    />
    {[
      [84, 60],
      [92, 76],
      [158, 70],
      [184, 52],
      [192, 68],
      [232, 68],
      [282, 58],
      [292, 74],
      [36, 78],
      [312, 84],
    ].map(([x, y], index) => (
      <rect
        key={index}
        x={x}
        y={y}
        width="5"
        height="7"
        rx="1"
        className={`fill-ink/35 ${index % 3 === 0 ? 'motion-safe:animate-glow' : ''}`}
        style={{ animationDelay: `${index * 0.4}s` }}
      />
    ))}
  </>
);

const Cloud = ({ x, y, size = 1 }: { x: number; y: number; size?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path
      d="M10 24a10 10 0 0 1 2-19.8A14 14 0 0 1 38 8a8.5 8.5 0 0 1 2 16Z"
      className={`${NEAR} motion-safe:animate-drift`}
    />
  </g>
);

const Tree = ({ x, size = 1 }: { x: number; size?: number }) => (
  <g transform={`translate(${x} ${GROUND}) scale(${size})`} className={NEAR}>
    <rect x="-2" y="-22" width="4" height="22" />
    <circle cx="0" cy="-34" r="16" />
  </g>
);

const Pendant = ({ x, y }: { x: number; y: number }) => (
  <>
    <Line d={`M${x} 0V${y}`} tone="far" width={1.5} />
    <path d={`M${x - 12} ${y + 11}a12 12 0 0 1 24 0Z`} className={NEAR} />
    <path d={`M${x - 11} ${y + 11}H${x + 11}L${x + 34} ${GROUND}H${x - 34}Z`} className="fill-ink/3 motion-safe:animate-glow" />
  </>
);

/** Reliures ou boîtes alignées sur une étagère. */
const Shelf = ({ x, y, width }: { x: number; y: number; width: number }) => (
  <>
    <Near x={x} y={y} width={width} height={3} radius={1.5} />
    {times(Math.floor(width / 9), (index) => {
      const height = 13 + ((index * 7) % 9);
      return <Far key={index} x={x + 2 + index * 9} y={y - height} width={7} height={height} radius={1} />;
    })}
  </>
);

const HILLS = 'M0 132V104Q48 74 104 98T214 90T316 96T360 82V132Z';

/** Gouttes ou flocons, répartis sans motif visible. */
const Drops = ({ kind }: { kind: 'rain' | 'snow' }) =>
  times(kind === 'rain' ? 22 : 20, (index) => {
    const x = (index * 61) % 372;
    const y = ((index * 37) % 96) - (kind === 'rain' ? 6 : 20);
    return kind === 'rain' ? (
      <Line
        key={index}
        d={`M${x} ${y}l-3 12`}
        tone="light"
        width={1.4}
        className="opacity-30 motion-safe:animate-rain"
        style={{ animationDelay: `${-((index * 0.13) % 0.9)}s` }}
      />
    ) : (
      <circle
        key={index}
        cx={x}
        cy={y}
        r={index % 3 === 0 ? 2 : 1.4}
        className="fill-ink/45 motion-safe:animate-snow"
        style={{ animationDelay: `${-((index * 1.7) % 11)}s` }}
      />
    );
  });

export const DECORS: Record<string, Drawing> = {
  office: () => (
    <>
      <Window x={206} y={14} width={132} height={74} />
      {times(6, (index) => (
        <Far key={index} x={206} y={16 + index * 6} width={132} height={2.5} />
      ))}
      <Shelf x={118} y={52} width={66} />
      <Shelf x={118} y={86} width={66} />
      <Near x={0} y={112} width={360} height={3} />
    </>
  ),
  home: () => (
    <>
      <Window x={250} y={16} width={74} height={76} />
      <path d="M244 12H262Q258 60 244 98ZM330 12H312Q316 60 330 98Z" className={NEAR} />
      <Far x={132} y={26} width={40} height={30} />
      <Near x={138} y={32} width={28} height={18} />
      <Far x={182} y={36} width={22} height={28} />
      <Near x={0} y={124} width={360} height={3} />
    </>
  ),
  kitchen: () => (
    <>
      {times(4, (index) => (
        <Far key={index} x={128 + index * 56} y={-4} width={52} height={42} radius={3} />
      ))}
      {times(4, (index) => (
        <Near key={index} x={150 + index * 56} y={30} width={10} height={2.5} radius={1} />
      ))}
      {times(3, (row) => (
        <Line key={row} d={`M120 ${54 + row * 14}H360`} tone="far" width={1} />
      ))}
      {times(12, (column) => (
        <Line key={column} d={`M${132 + column * 20} 42V92`} tone="far" width={1} />
      ))}
      <Near x={112} y={94} width={260} height={4} />
      <Pendant x={92} y={10} />
    </>
  ),
  bedroom: () => (
    <>
      <Window x={238} y={14} width={86} height={72}>
        <Moon x={268} y={26} />
        <circle cx="300" cy="32" r="1.4" className="fill-ink/50 motion-safe:animate-glow" />
        <circle cx="308" cy="62" r="1.2" className="fill-ink/50" />
      </Window>
      <path d="M120 132V88Q120 78 130 78H206Q216 78 216 88V132Z" className={FAR} />
      <Near x={0} y={124} width={360} height={3} />
    </>
  ),
  street: () => (
    <>
      <path d="M0 132V30H64V132ZM128 132V18H204V132ZM268 132V26H360V132Z" className={FAR} />
      <path d="M64 132V52H128V132ZM204 132V44H268V132Z" className={NEAR} />
      {times(18, (index) => (
        <rect
          key={index}
          x={[74, 98, 140, 162, 184, 214, 238, 280, 304][index % 9]}
          y={index < 9 ? 62 : 90}
          width="11"
          height="15"
          rx="1.5"
          className={index % 5 === 0 ? 'fill-ink/30 motion-safe:animate-glow' : NEAR}
        />
      ))}
      <Line d="M340 132V48Q340 40 332 40H324" tone="far" width={3} />
      <circle cx="322" cy="43" r="4" className="fill-ink/40 motion-safe:animate-glow" />
    </>
  ),
  road: () => (
    <>
      <circle cx="296" cy="38" r="15" className={NEAR} />
      <path d={HILLS} className={FAR} />
      <path d="M0 132V118Q90 98 180 114T360 106V132Z" className={NEAR} />
      <Line
        d="M0 146H360"
        tone="light"
        width={2.5}
        strokeDasharray="22 26"
        className="opacity-40 motion-safe:animate-drive"
      />
      <Line d="M330 132V82" tone="far" width={3} />
      <Near x={312} y={64} width={36} height={20} radius={3} />
    </>
  ),
  garage: () => (
    <>
      {times(8, (index) => (
        <Far key={index} x={206} y={8 + index * 15} width={140} height={12} />
      ))}
      <Line d="M128 34v22m0-22q-6-8 0-12m22 12v24m-5-24h10m14 0v26m-4-30h8v6h-8z" tone="far" width={4} />
      <Line d="M118 70H186" tone="far" width={3} />
      <circle cx="136" cy="118" r="14" className={NEAR} />
      <circle cx="136" cy="118" r="6" className={FAR} />
      <circle cx="160" cy="118" r="14" className={NEAR} />
      <Pendant x={276} y={2} />
    </>
  ),
  cafe: () => (
    <>
      <path d="M118 0H360V14q-10 10-20 0q-10 10-20 0q-10 10-20 0q-10 10-20 0q-10 10-20 0q-10 10-20 0q-10 10-20 0q-10 10-20 0q-10 10-20 0q-10 10-20 0q-10 10-20 0q-10 10-22 0Z" className={NEAR} />
      <Far x={134} y={30} width={88} height={70} radius={4} />
      <Far x={236} y={30} width={104} height={70} radius={4} />
      {[160, 212, 268, 316].map((x, index) => (
        <circle key={x} cx={x} cy={48 + (index % 2) * 10} r="5" className="fill-ink/30 motion-safe:animate-glow" style={{ animationDelay: `${index * 0.5}s` }} />
      ))}
      <Line d="M160 14V43M212 14V53M268 14V43M316 14V53" tone="far" width={1.5} />
      <Near x={0} y={112} width={360} height={3} />
    </>
  ),
  clinic: () => (
    <>
      <Far x={214} y={20} width={56} height={70} radius={4} />
      {[20, 14, 9].map((width, index) => (
        <Near key={width} x={242 - width / 2} y={32 + index * 16} width={width} height={7 - index} radius={1} />
      ))}
      <Line d="M288 14H360M300 14V94M318 14V94M336 14V94M354 14V94" tone="far" width={2.5} />
      <path d="M146 34h14v-14h14v14h14v14h-14v14h-14v-14h-14Z" className={NEAR} />
      <Near x={0} y={108} width={360} height={3} />
    </>
  ),
  counter: () => (
    <>
      <path d="M118 132V44a26 26 0 0 1 52 0V132ZM182 132V44a26 26 0 0 1 52 0V132ZM246 132V44a26 26 0 0 1 52 0V132ZM310 132V44a26 26 0 0 1 52 0V132Z" className={FAR} />
      <Shelf x={186} y={74} width={44} />
      <Shelf x={186} y={102} width={44} />
      <Shelf x={250} y={74} width={44} />
      <Shelf x={250} y={102} width={44} />
      <Near x={0} y={8} width={360} height={3} />
      <Near x={0} y={112} width={360} height={4} />
    </>
  ),
  classroom: () => (
    <>
      <Far x={142} y={16} width={172} height={74} radius={4} />
      <Near x={142} y={88} width={172} height={4} />
      <Line d="M160 36h34M160 50h52M160 64h22" tone="far" width={3} />
      <Line d="M246 72q14-40 28-20t24-22" tone="far" width={3} />
      <circle cx="338" cy="30" r="11" className={NEAR} />
      <Line d="M338 24V30H343" tone="far" width={2} />
      <Near x={0} y={118} width={360} height={3} />
    </>
  ),
  workshop: () => (
    <>
      <Line d="M124 10V132M226 10V132M328 10V132" tone="far" width={3} />
      {[40, 76, 112].map((y, row) => (
        <g key={y}>
          <Near x={120} y={y} width={212} height={3} />
          {times(6, (index) => (
            <Far key={index} x={130 + index * 33} y={y - 14 - ((index + row) % 3) * 5} width={24} height={14 + ((index + row) % 3) * 5} />
          ))}
        </g>
      ))}
      <Pendant x={80} y={6} />
    </>
  ),
  nature: () => (
    <>
      <Cloud x={150} y={14} />
      <Cloud x={268} y={28} size={1.2} />
      <path d={HILLS} className={FAR} />
      <path d="M0 132V120Q100 92 200 114T360 102V132Z" className={NEAR} />
      <Tree x={140} size={0.8} />
      <Tree x={336} size={1.1} />
    </>
  ),
  skyline: () => (
    <>
      <Moon x={330} y={12} />
      <circle cx="150" cy="22" r="1.4" className="fill-ink/50 motion-safe:animate-glow" />
      <circle cx="224" cy="30" r="1.2" className="fill-ink/40" />
      <circle cx="262" cy="16" r="1.4" className="fill-ink/50" />
      <Skyline />
    </>
  ),
  terrace: () => (
    <>
      <Moon x={334} y={40} />
      <Skyline opacity={FAR} />
      <Line d="M100 8Q170 44 236 12T372 14" tone="far" width={1.5} />
      {[
        [122, 18],
        [148, 27],
        [176, 28],
        [204, 22],
        [232, 14],
        [262, 14],
        [290, 21],
        [318, 23],
        [346, 18],
      ].map(([x, y], index) => (
        <circle key={x} cx={x} cy={y} r="3.2" className="fill-ink/60 motion-safe:animate-glow" style={{ animationDelay: `${index * 0.3}s` }} />
      ))}
      <Line d="M0 116H360M20 116V132M60 116V132M100 116V132M140 116V132M180 116V132M220 116V132M260 116V132M300 116V132M340 116V132" tone="far" width={2.5} />
    </>
  ),
  station: () => (
    <>
      <path d="M112 132V60a62 62 0 0 1 124 0V132ZM248 132V60a62 62 0 0 1 124 0V132Z" className={FAR} />
      <Line d="M174 0V132M310 0V132M112 60H236M248 60H372" tone="far" width={2} />
      <Near x={206} y={12} width={76} height={34} radius={3} />
      {times(3, (index) => (
        <rect key={index} x="213" y={18 + index * 9} width={[42, 30, 48][index]} height="3.5" rx="1" className={`fill-ink/40 ${index === 1 ? 'motion-safe:animate-glow' : ''}`} />
      ))}
      <Near x={0} y={122} width={360} height={3} />
    </>
  ),
  theatre: () => (
    <>
      <path d="M176 0H254L314 132H124Z" className="fill-ink/4 motion-safe:animate-glow" />
      <path d="M330 0H360V132H338Q318 70 330 0ZM292 0H330Q318 70 338 132H318Q286 60 292 0Z" className={NEAR} />
      <path d="M0 0H40Q52 70 30 132H0Z" className={NEAR} />
      <path d="M0 0H360V8q-18 14-36 0q-18 14-36 0q-18 14-36 0q-18 14-36 0q-18 14-36 0q-18 14-36 0q-18 14-36 0q-18 14-36 0q-18 14-36 0q-18 14-36 0Z" className={NEAR} />
      <ellipse cx="220" cy="134" rx="84" ry="7" className="fill-ink/12" />
    </>
  ),
  lobby: () => (
    <>
      <Far x={122} y={16} width={112} height={74} radius={4} />
      {times(15, (index) => (
        <g key={index}>
          <Near x={128 + (index % 5) * 21} y={22 + Math.floor(index / 5) * 22} width={17} height={18} radius={1.5} />
          {index % 4 !== 1 && (
            <rect x={135 + (index % 5) * 21} y={27 + Math.floor(index / 5) * 22} width="3" height="8" rx="1.5" className="fill-ink/40" />
          )}
        </g>
      ))}
      <path d="M264 132V56a34 34 0 0 1 68 0V132Z" className={FAR} />
      <Pendant x={298} y={4} />
      <Near x={0} y={112} width={360} height={4} />
    </>
  ),
  room: () => (
    <>
      <path d="M130 132V62Q130 44 148 44H282Q300 44 300 62V132Z" className={FAR} />
      <Line d="M172 48V108M215 48V108M258 48V108" tone="far" width={2} />
      {[112, 318].map((x) => (
        <g key={x}>
          <path d={`M${x - 9} 78h18l5 18h-28Z`} className="fill-ink/22 motion-safe:animate-glow" />
          <Line d={`M${x} 96V112`} tone="far" width={3} />
        </g>
      ))}
      <Near x={96} y={112} width={34} height={20} />
      <Near x={300} y={112} width={36} height={20} />
      <Far x={190} y={10} width={52} height={24} />
    </>
  ),
  facade: () => (
    <>
      <path d="M106 132V14Q106 8 112 8H342Q348 8 348 14V132Z" className={FAR} />
      {times(12, (index) => (
        <rect
          key={index}
          x={122 + (index % 6) * 37}
          y={index < 6 ? 20 : 54}
          width="20"
          height="24"
          rx="2"
          className={index % 5 === 2 ? 'fill-ink/28 motion-safe:animate-glow' : NEAR}
          style={{ animationDelay: `${index * 0.3}s` }}
        />
      ))}
      <path d="M190 88H264L272 100H182Z" className="fill-ink/16" />
      <Near x={206} y={100} width={42} height={32} />
    </>
  ),
  cloud: () => (
    <>
      {[26, 48, 70, 92, 114].map((radius) => (
        <circle key={radius} cx="224" cy="72" r={radius} fill="none" strokeWidth="1.5" className="stroke-ink/8" />
      ))}
      <Line d="M150 24L198 60M298 30L250 58M306 110L254 88M140 108L194 86" tone="far" width={1.5} />
      {[
        [150, 24],
        [298, 30],
        [306, 110],
        [140, 108],
      ].map(([x, y], index) => (
        <circle key={x} cx={x} cy={y} r="5" className="fill-ink/30 motion-safe:animate-glow" style={{ animationDelay: `${index * 0.6}s` }} />
      ))}
    </>
  ),
  winter: () => (
    <>
      <path d={HILLS} className={FAR} />
      <path d="M0 132V120Q100 96 200 116T360 108V132Z" className="fill-ink/14" />
      {[132, 160, 334].map((x, index) => (
        <path key={x} d={`M${x} ${66 + index * 6}l14 24h-7l10 18h-7l8 16h-36l8-16h-7l10-18h-7Z`} className={NEAR} />
      ))}
      <Drops kind="snow" />
    </>
  ),
  storm: () => (
    <>
      <Cloud x={120} y={-2} size={1.7} />
      <Cloud x={206} y={6} size={1.4} />
      <Cloud x={282} y={-4} size={1.8} />
      <Skyline opacity={FAR} />
      <Drops kind="rain" />
    </>
  ),
  summer: () => (
    <>
      <circle cx="292" cy="40" r="19" className="fill-ink/35" />
      <circle cx="292" cy="40" r="28" className="fill-ink/10 motion-safe:animate-glow" />
      <path d="M0 132V96q15-6 30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0V132Z" className={FAR} />
      <path d="M0 132V112q18-7 36 0t36 0t36 0t36 0t36 0t36 0t36 0t36 0t36 0t36 0V132Z" className={NEAR} />
      <Cloud x={140} y={22} />
    </>
  ),
  shop: () => (
    <>
      <path d="M112 0H360V18H112Z" className={NEAR} />
      <path d="M112 18h31a15 11 0 0 1-31 0ZM174 18h31a15 11 0 0 1-31 0ZM236 18h31a15 11 0 0 1-31 0ZM298 18h31a15 11 0 0 1-31 0Z" className={NEAR} />
      <path d="M143 18h31a15 11 0 0 1-31 0ZM205 18h31a15 11 0 0 1-31 0ZM267 18h31a15 11 0 0 1-31 0ZM329 18h31a15 11 0 0 1-31 0Z" className={FAR} />
      <Far x={126} y={40} width={218} height={74} radius={4} />
      <Shelf x={134} y={72} width={62} />
      <Shelf x={274} y={72} width={62} />
      <Shelf x={134} y={104} width={62} />
      <Shelf x={274} y={104} width={62} />
    </>
  ),
  gym: () => (
    <>
      {times(8, (index) => (
        <Near key={index} x={126} y={14 + index * 13} width={60} height={3.5} radius={1.5} />
      ))}
      <Line d="M126 8V120M186 8V120" tone="far" width={3} />
      <Far x={262} y={10} width={60} height={42} radius={3} />
      <Near x={280} y={24} width={24} height={18} />
      <Line d="M280 48h24m-22 0l3 18m16-18l-3 18m-12 0h10" tone="far" width={2} />
      <Near x={0} y={120} width={360} height={3} />
    </>
  ),
};
