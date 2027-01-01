import type { CSSProperties } from 'react';
import { ACCENT, BASE, DARK, LIGHT, Line, SHADE, Shadow, Sparkle, Steam, type Drawing } from '../kit';

// La vie : amours, enfants, voyages, loisirs, santé.

const HEART = 'M50 84Q10 58 10 34A20 20 0 0 1 50 26A20 20 0 0 1 90 34Q90 58 50 84Z';

const Waves = ({ y, className = BASE }: { y: number; className?: string }) => (
  <path d={`M0 ${y}q8-6 17 0t17 0t17 0t17 0t16 0t16 0V96H0Z`} className={className} />
);

const Suitcase = ({ x, y, width, height, className = BASE }: { x: number; y: number; width: number; height: number; className?: string }) => (
  <>
    <Line d={`M${x + width / 2 - 8} ${y}V${y - 5}h16V${y}`} tone="shade" width={3} />
    <rect x={x} y={y} width={width} height={height} rx="4" className={className} />
    <path d={`M${x + 9} ${y}h5v${height}h-5ZM${x + width - 14} ${y}h5v${height}h-5Z`} className="fill-canvas/25" />
  </>
);

export const LIFE: Record<string, Drawing> = {
  heart: () => (
    <>
      <Shadow radius={22} />
      <path d={HEART} className={`${ACCENT} pivot motion-safe:animate-beat`} />
      <Line d="M24 34q2-9 11-10" tone="light" width={4} className="opacity-60" />
    </>
  ),
  rings: () => (
    <>
      <Shadow radius={36} />
      <circle cx="35" cy="64" r="25" fill="none" strokeWidth="7" className="stroke-prop-light" />
      <circle cx="65" cy="64" r="25" fill="none" strokeWidth="7" className="stroke-(--accent)" />
      <path d="M50 44a25 25 0 0 1 10 20" fill="none" strokeWidth="7" className="stroke-prop-light" />
      <path d="M22 20H48L55 28L35 46L15 28Z" className={LIGHT} />
      <path d="M15 28H55L35 46ZM28 28L35 20L42 28L35 46Z" className={BASE} />
      <Sparkle x={62} y={16} size={8} />
    </>
  ),
  ring: () => (
    <>
      <ellipse cx="50" cy="74" rx="46" ry="20" className={LIGHT} />
      <ellipse cx="50" cy="72" rx="37" ry="14" className={BASE} />
      <ellipse cx="50" cy="76" rx="10" ry="4" className={DARK} />
      <g className="motion-safe:animate-hover">
        <circle cx="50" cy="52" r="15" fill="none" strokeWidth="5" className="stroke-(--accent)" />
        <path d="M40 24H60L65 30L50 42L35 30Z" className={LIGHT} />
        <path d="M35 30H65L50 42Z" className={SHADE} />
      </g>
      <Sparkle x={72} y={22} size={8} />
    </>
  ),
  cake: () => (
    <>
      <Shadow radius={40} />
      <rect x="22" y="38" width="56" height="26" rx="5" className={LIGHT} />
      <path d="M22 44q7 9 14 0t14 0t14 0t14 0V42Q78 38 73 38H27Q22 38 22 43Z" className={SHADE} />
      <rect x="10" y="62" width="80" height="28" rx="5" className={LIGHT} />
      <path d="M10 70q8 10 16 0t16 0t16 0t16 0t16 0V67Q90 62 85 62H15Q10 62 10 67Z" className={BASE} />
      <rect x="4" y="89" width="92" height="6" rx="3" className={SHADE} />
      {[34, 50, 66].map((x, index) => (
        <g key={x}>
          <rect x={x - 2} y="22" width="4" height="16" rx="1.5" className={BASE} />
          <path d={`M${x} 21q-6-6 0-14q6 8 0 14Z`} className={`${ACCENT} pivot-bottom motion-safe:animate-flicker`} style={{ animationDelay: `${index * 0.3}s` }} />
        </g>
      ))}
    </>
  ),
  bouquet: () => (
    <>
      <Shadow radius={20} />
      <Line d="M46 62L42 94M52 62V95M58 62L62 94" tone="shade" width={3} />
      <g className="motion-safe:animate-hover">
        {[
          [28, 34, 12, LIGHT],
          [50, 22, 13, ACCENT],
          [72, 34, 12, LIGHT],
          [38, 48, 11, BASE],
          [62, 48, 11, ACCENT],
        ].map(([x, y, radius, className]) => (
          <g key={`${x}-${y}`}>
            <circle cx={x} cy={y} r={radius} className={className as string} />
            <circle cx={x} cy={y} r={(radius as number) * 0.42} className="fill-canvas/30" />
          </g>
        ))}
      </g>
      <path d="M24 50L50 84L76 50Q72 70 60 82H40Q28 70 24 50Z" className={SHADE} />
      <path d="M37 74H63L60 82H40Z" className={ACCENT} />
    </>
  ),
  glasses: () => (
    <>
      <Shadow radius={34} />
      {[-1, 1].map((side) => (
        <g key={side} transform={`rotate(${side * -11} 50 96)`}>
          <g transform={`translate(${50 + side * 20} 0)`}>
            <path d="M-10 26H10Q11 56 0 60Q-11 56 -10 26Z" className="fill-ink/55" />
            <path d="M-9.5 36H9.5Q8 56 0 60Q-8 56 -9.5 36Z" className={ACCENT} />
            <Line d="M0 60V90M-9 93H9" tone="light" width={3} />
          </g>
        </g>
      ))}
      <Line d="M50 18V8M42 20L36 12M58 20L64 12" tone="light" width={2.6} className="motion-safe:animate-glow" />
    </>
  ),
  wine: () => (
    <>
      <Shadow radius={38} />
      <path d="M26 6H38V26Q48 34 48 46V90Q48 95 43 95H21Q16 95 16 90V46Q16 34 26 26Z" className={SHADE} />
      <rect x="25" y="2" width="14" height="10" rx="2" className={ACCENT} />
      <rect x="16" y="54" width="32" height="24" className={LIGHT} />
      <path d="M22 62h20M22 69h13" fill="none" strokeWidth="2.5" strokeLinecap="round" className="stroke-prop" />
      <path d="M58 40H90Q92 66 74 68Q56 66 58 40Z" className="fill-ink/50" />
      <path d="M58 50H90Q88 66 74 68Q60 66 58 50Z" className={ACCENT} />
      <Line d="M74 68V90M63 94H85" tone="light" width={3} />
    </>
  ),
  umbrella: () => (
    <>
      <g className="motion-safe:animate-swing" style={{ transformOrigin: '50px 92px' }}>
        <Line d="M50 14V82q0 10-8 10t-8-8" tone="light" width={3.5} />
        <path d="M4 52A46 40 0 0 1 96 52Q88 44 80 52Q73 44 65 52Q58 44 50 52Q42 44 35 52Q27 44 20 52Q12 44 4 52Z" className={LIGHT} />
        <path d="M50 12Q26 20 20 52Q27 44 35 52Q36 26 50 12ZM50 12Q74 20 80 52Q73 44 65 52Q64 26 50 12Z" className={ACCENT} />
        <circle cx="50" cy="11" r="3" className={BASE} />
      </g>
    </>
  ),
  cradle: () => (
    <>
      <Shadow radius={34} />
      <Line d="M50 2V14M34 14H66M34 14V22M50 14V26M66 14V22" tone="base" width={1.8} />
      {[34, 50, 66].map((x, index) => (
        <circle key={x} cx={x} cy={index === 1 ? 30 : 26} r="4.5" className={`${index === 1 ? ACCENT : LIGHT} motion-safe:animate-hover`} style={{ animationDelay: `${index * 0.5}s` }} />
      ))}
      <g className="motion-safe:animate-swing" style={{ transformOrigin: '50px 20px' }}>
        <path d="M14 92Q50 104 86 92" fill="none" strokeWidth="5" strokeLinecap="round" className="stroke-prop-shade" />
        <path d="M12 54H88L80 86Q79 90 75 90H25Q21 90 20 86Z" className={LIGHT} />
        <path d="M12 54H88L86 62H14Z" className={BASE} />
        <path d="M58 54Q60 40 74 42Q86 44 86 54Z" className={SHADE} />
        <circle cx="28" cy="50" r="8" className={BASE} />
      </g>
    </>
  ),
  blocks: () => (
    <>
      <Shadow radius={40} />
      <rect x="10" y="54" width="40" height="41" rx="5" className={LIGHT} />
      <circle cx="30" cy="74" r="10" className={SHADE} />
      <rect x="52" y="54" width="40" height="41" rx="5" className={BASE} />
      <path d="M72 63L83 84H61Z" className={LIGHT} />
      <g className="pivot-bottom motion-safe:animate-swing">
        <rect x="31" y="12" width="40" height="41" rx="5" className={ACCENT} />
        <rect x="42" y="23" width="18" height="18" rx="2" className="fill-canvas/35" />
      </g>
    </>
  ),
  teddy: () => (
    <>
      <Shadow radius={34} />
      <g className="pivot-bottom motion-safe:animate-swing">
        <circle cx="28" cy="18" r="11" className={SHADE} />
        <circle cx="72" cy="18" r="11" className={SHADE} />
        <ellipse cx="50" cy="74" rx="26" ry="22" className={BASE} />
        <ellipse cx="50" cy="76" rx="15" ry="14" className={LIGHT} />
        <ellipse cx="26" cy="90" rx="12" ry="7" className={SHADE} />
        <ellipse cx="74" cy="90" rx="12" ry="7" className={SHADE} />
        <circle cx="50" cy="35" r="27" className={BASE} />
        <ellipse cx="50" cy="44" rx="12" ry="9" className={LIGHT} />
        <circle cx="40" cy="31" r="3" className={DARK} />
        <circle cx="60" cy="31" r="3" className={DARK} />
        <ellipse cx="50" cy="40" rx="4" ry="3" className={DARK} />
        <path d="M50 64L36 57V71ZM50 64L64 57V71Z" className={ACCENT} />
      </g>
    </>
  ),
  'school-bag': () => (
    <>
      <Shadow radius={34} />
      <Line d="M38 18V10q0-6 6-6h12q6 0 6 6v8" tone="shade" width={4} />
      <path d="M16 40Q16 14 40 14H60Q84 14 84 40V86Q84 95 75 95H25Q16 95 16 86Z" className={BASE} />
      <path d="M16 40Q16 14 40 14H60Q84 14 84 40V50Q50 62 16 50Z" className={LIGHT} />
      <rect x="28" y="62" width="44" height="26" rx="6" className={SHADE} />
      <path d="M44 46H56V62H44Z" className={ACCENT} />
      <Line d="M34 72H66" tone="dark" width={2.5} />
    </>
  ),
  thermometer: () => (
    <>
      <rect x="38" y="2" width="24" height="70" rx="12" className={LIGHT} />
      <circle cx="50" cy="78" r="18" className={LIGHT} />
      <rect x="45" y="9" width="10" height="66" rx="5" className={DARK} />
      <circle cx="50" cy="78" r="12" className={`${ACCENT} motion-safe:animate-glow`} />
      <rect x="46.5" y="24" width="7" height="50" rx="3" className={`${ACCENT} pivot-bottom animate-grow`} />
      <Line d="M66 16H76M66 28H72M66 40H76M66 52H72" tone="base" width={3} />
    </>
  ),
  tree: () => (
    <>
      <Shadow radius={26} />
      <path d="M42 56H58L62 95H38Z" className={SHADE} />
      <g className="pivot-bottom motion-safe:animate-swing">
        <path d="M50 2a19 19 0 0 1 19 14a17 17 0 0 1 9 30a16 16 0 0 1-20 17H42a16 16 0 0 1-20-17a17 17 0 0 1 9-30A19 19 0 0 1 50 2Z" className={BASE} />
        <path d="M50 2A19 19 0 0 0 31 16a17 17 0 0 0-9 30a16 16 0 0 0 10 16Q30 30 50 2Z" className={LIGHT} />
        <circle cx="42" cy="34" r="3" className={DARK} />
        <circle cx="58" cy="34" r="3" className={DARK} />
        <Line d="M43 44q7 6 14 0" tone="dark" width={2.6} />
        <circle cx="68" cy="24" r="5" className={ACCENT} />
      </g>
    </>
  ),
  'cherry-tree': () => (
    <>
      <Shadow radius={26} />
      <path d="M45 52Q46 76 38 95H62Q55 76 56 52Z" className={SHADE} />
      <Line d="M50 66L34 50M52 60L68 46" width={4} />
      <g className="pivot-bottom motion-safe:animate-swing">
        <circle cx="50" cy="26" r="24" className={BASE} />
        <circle cx="26" cy="40" r="18" className={LIGHT} />
        <circle cx="74" cy="40" r="18" className={BASE} />
        {[
          [28, 48],
          [40, 30],
          [56, 18],
          [64, 40],
          [80, 46],
          [48, 46],
        ].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="4" className={ACCENT} />
        ))}
      </g>
      <circle cx="82" cy="60" r="4" className={`${ACCENT} motion-safe:animate-drip`} style={{ '--fall': '32px' } as CSSProperties} />
    </>
  ),
  tent: () => (
    <>
      <Shadow x={44} radius={42} />
      <path d="M40 22L82 94H2Z" className={LIGHT} />
      <path d="M40 22L82 94H60Z" className={BASE} />
      <path d="M40 40L56 94H26Z" className={DARK} />
      <Line d="M40 22L36 14M40 22L45 14" tone="light" width={2.6} />
      <Line d="M78 94L94 88M80 88L94 94" width={4} />
      <path d="M86 88q-11-8-3-20q2 5 5 3q-1-7 3-9q-1 7 3 12t-3 14Z" className={`${ACCENT} pivot-bottom motion-safe:animate-flicker`} />
    </>
  ),
  cones: () => (
    <>
      <Shadow radius={44} />
      {[
        [30, 1],
        [72, 0.72],
      ].map(([x, size]) => (
        <g key={x} transform={`translate(${x} 95) scale(${size})`}>
          <path d="M-5 -72H5L20 -6H-20Z" className={ACCENT} />
          <path d="M-9.5 -52H9.5L13 -37H-13ZM-16 -23H16L19 -10H-19Z" className={LIGHT} />
          <rect x="-27" y="-7" width="54" height="7" rx="2.5" className={SHADE} />
        </g>
      ))}
    </>
  ),
  leash: () => (
    <>
      <Line d="M4 14Q40 8 50 40T30 66T44 40T78 34T60 66T36 50T62 74T96 92" tone="light" width={4} isDrawn />
      <Line d="M96 10Q66 14 56 40T70 64T46 60T34 86T6 90" tone="accent" width={4} isDrawn />
      <circle cx="4" cy="14" r="5" className={LIGHT} />
      <circle cx="96" cy="10" r="5" className={ACCENT} />
    </>
  ),
  guitar: () => (
    <>
      <Shadow x={42} radius={28} />
      <g transform="rotate(26 50 60)">
        <rect x="46" y="-6" width="8" height="58" rx="2" className={SHADE} />
        <rect x="43" y="-14" width="14" height="14" rx="3" className={LIGHT} />
        <path d="M34 46Q28 34 38 34Q44 34 46 42H54Q56 34 64 36T66 50Q62 58 68 66Q76 90 50 90T32 66Q38 58 34 46Z" className={LIGHT} />
        <path d="M44 48H56V74H44Z" className={ACCENT} />
        <Line d="M48 0V78M52 0V78" tone="dark" width={0.9} />
        <rect x="42" y="77" width="16" height="4" rx="2" className={DARK} />
      </g>
      <g className="motion-safe:animate-hover">
        <Line d="M88 36V20" tone="accent" width={2.6} />
        <ellipse cx="84.5" cy="37" rx="4.5" ry="3.5" className={ACCENT} />
      </g>
    </>
  ),
  painting: () => (
    <>
      <g className="motion-safe:animate-swing" style={{ transformOrigin: '50px 2px', animationDuration: '5s' }}>
        <Line d="M24 22L50 4L76 22" tone="light" width={1.8} />
        <rect x="8" y="20" width="84" height="68" rx="3" className={LIGHT} />
        <rect x="14" y="26" width="72" height="56" className={DARK} />
        <circle cx="62" cy="44" r="9" className={`${ACCENT} motion-safe:animate-glow`} />
        <path d="M14 82V64Q30 46 46 62T86 60V82Z" className={SHADE} />
        <path d="M14 82V74Q40 62 60 74T86 74V82Z" className={BASE} />
      </g>
    </>
  ),
  cactus: () => (
    <>
      <Shadow radius={28} />
      <Line d="M38 54H30Q21 54 21 45V38M62 48H71Q80 48 80 39V30" tone="base" width={12} />
      <rect x="35" y="16" width="30" height="60" rx="15" className={BASE} />
      <path d="M53 16.4Q65 19 65 31V72H55Q60 44 53 16.4Z" className={SHADE} />
      <Line d="M43 32v4M43 46v4M43 60v4M51 39v4M51 53v4M58 32v4M58 46v4M21 42v3M80 34v3" tone="light" width={2} className="opacity-70" />
      <g className="pivot motion-safe:animate-breathe">
        {[0, 72, 144, 216, 288].map((angle) => (
          <ellipse key={angle} cx="50" cy="6" rx="4.6" ry="7" transform={`rotate(${angle} 50 14)`} className={ACCENT} />
        ))}
        <circle cx="50" cy="14" r="3.4" className={LIGHT} />
      </g>
      <path d="M30 72H70L65 91Q64 95 60 95H40Q36 95 35 91Z" className={LIGHT} />
      <rect x="27" y="68" width="46" height="9" rx="3" className={SHADE} />
    </>
  ),
  lion: () => (
    <>
      <Shadow radius={40} />
      <path d="M18 95Q14 62 50 62T82 95Z" className={SHADE} />
      <g className="pivot-bottom motion-safe:animate-breathe">
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((angle) => (
          <circle key={angle} cx="50" cy="18" r="11" transform={`rotate(${angle} 50 47)`} className={SHADE} />
        ))}
        <circle cx="50" cy="47" r="30" className={SHADE} />
        <circle cx="31" cy="28" r="8" className={BASE} />
        <circle cx="69" cy="28" r="8" className={BASE} />
        <path d="M27 44Q27 24 50 24T73 44Q73 74 50 74T27 44Z" className={BASE} />
        <ellipse cx="50" cy="60" rx="14" ry="10" className={LIGHT} />
        <path d="M44 50H56L50 57Z" className={DARK} />
        <Line d="M50 57v4M50 61q-4 5-8 1M50 61q4 5 8 1M35 43q4 3 8 0M57 43q4 3 8 0" tone="dark" width={2} />
        <Line d="M34 59L24 57M34 63L25 65M66 59L76 57M66 63L75 65" tone="light" width={1.4} className="opacity-60" />
        <path d="M39 20L52 -4L61 18Q50 13 39 20Z" className={ACCENT} />
        <circle cx="52" cy="-4" r="3.6" className={LIGHT} />
      </g>
      <ellipse cx="34" cy="92" rx="13" ry="6" className={BASE} />
      <ellipse cx="66" cy="92" rx="13" ry="6" className={BASE} />
    </>
  ),
  fishbowl: () => (
    <>
      <Shadow radius={32} />
      <path d="M32 22H68Q88 36 88 58T68 94H32Q12 80 12 58T32 22Z" className="fill-ink/14" />
      <path d="M16 44Q26 40 34 44T52 44T70 44T84 44Q88 50 88 58Q88 80 68 94H32Q12 80 12 58Q12 50 16 44Z" className="fill-ink/16" />
      <path d="M22 86Q36 78 50 83T78 86L68 94H32Z" className={SHADE} />
      <Line d="M70 84Q64 74 70 66T68 52" tone="base" width={3.4} className="pivot-bottom motion-safe:animate-swing" />
      <rect x="29" y="17" width="42" height="7" rx="3.5" className={LIGHT} />
      <g className="motion-safe:animate-sway">
        <path d="M24 49L36 56L24 63Q28 56 24 49Z" className={ACCENT} />
        <path d="M33 56Q42 45 54 49Q62 52 63 56Q61 62 52 64Q41 66 33 56Z" className={ACCENT} />
        <path d="M42 48.6Q46 42 52 48.6Z" className={ACCENT} />
        <Line d="M53 57l4 4M57 57l-4 4" tone="dark" width={1.8} />
      </g>
      <circle cx="58" cy="38" r="2" className={LIGHT} />
      <circle cx="63" cy="33" r="1.4" className={LIGHT} />
      <Line d="M22 50Q19 62 27 74" tone="light" width={3} className="opacity-50" />
    </>
  ),
  'playing-cards': () => (
    <>
      <Shadow radius={40} />
      <g className="pivot-bottom motion-safe:animate-breathe">
        <g transform="rotate(-20 50 96)">
          <rect x="28" y="16" width="44" height="64" rx="6" className={SHADE} />
          <Line d="M36 28H64M36 38H64M36 48H64M36 58H64M36 68H64" tone="base" width={2.4} />
        </g>
        <rect x="28" y="14" width="44" height="64" rx="6" className={BASE} />
        <g transform="rotate(20 50 96)">
          <rect x="28" y="16" width="44" height="64" rx="6" className={LIGHT} />
          <path d="M50 62Q35 50 35 41A7.6 7.6 0 0 1 50 38A7.6 7.6 0 0 1 65 41Q65 50 50 62Z" className={ACCENT} />
          <circle cx="35" cy="24" r="2.4" className={ACCENT} />
          <circle cx="65" cy="72" r="2.4" className={ACCENT} />
        </g>
      </g>
    </>
  ),
  dice: () => (
    <>
      <Shadow radius={42} />
      <g className="pivot motion-safe:animate-shiver">
        <g transform="rotate(-12 32 66)">
          <rect x="8" y="42" width="48" height="48" rx="10" className={LIGHT} />
          {[
            [20, 54],
            [44, 54],
            [32, 66],
            [20, 78],
            [44, 78],
          ].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="4.5" className={DARK} />
          ))}
        </g>
      </g>
      <g className="pivot motion-safe:animate-shiver" style={{ animationDelay: '-1.3s' }}>
        <g transform="rotate(16 72 38)">
          <rect x="52" y="18" width="42" height="42" rx="9" className={ACCENT} />
          {[
            [63, 29],
            [73, 39],
            [83, 49],
          ].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="4" className="fill-canvas/70" />
          ))}
        </g>
      </g>
    </>
  ),
  wheel: () => (
    <>
      <Shadow radius={34} />
      <circle cx="50" cy="50" r="44" className={LIGHT} />
      <g className="motion-safe:animate-turn" style={{ transformOrigin: '50px 50px', animationDuration: '7s' }}>
        {Array.from({ length: 12 }, (_, index) => (
          <path key={index} d="M50 50L40 13A38 38 0 0 1 60 13Z" transform={`rotate(${index * 30} 50 50)`} className={index === 0 ? ACCENT : index % 2 === 0 ? SHADE : DARK} />
        ))}
        <circle cx="50" cy="20" r="4" className={LIGHT} />
      </g>
      <circle cx="50" cy="50" r="17" className={BASE} />
      <circle cx="50" cy="50" r="6" className={LIGHT} />
      <Line d="M50 38V62M38 50H62" tone="light" width={3} />
    </>
  ),
  suitcase: () => (
    <>
      <Shadow radius={30} />
      <Line d="M38 26V4H62V26" tone="base" width={3.5} />
      <rect x="24" y="24" width="52" height="66" rx="8" className={LIGHT} />
      <path d="M66 24H68Q76 24 76 32V82Q76 90 68 90H66Z" className={BASE} />
      <Line d="M36 34V80M48 34V80M58 34V80" tone="base" width={2.6} />
      <circle cx="34" cy="92" r="4" className={DARK} />
      <circle cx="66" cy="92" r="4" className={DARK} />
      <g className="motion-safe:animate-swing" style={{ transformOrigin: '62px 14px' }}>
        <Line d="M62 14L74 26" tone="light" width={1.6} />
        <rect x="69" y="24" width="13" height="19" rx="3" transform="rotate(-16 75 33)" className={ACCENT} />
      </g>
    </>
  ),
  luggage: () => (
    <>
      <Shadow radius={42} />
      <Suitcase x={10} y={64} width={80} height={31} className={BASE} />
      <Suitcase x={18} y={36} width={62} height={27} className={LIGHT} />
      <g className="pivot-bottom motion-safe:animate-swing">
        <Suitcase x={30} y={13} width={40} height={22} className={ACCENT} />
      </g>
    </>
  ),
  plane: () => (
    <>
      <Line d="M2 78Q26 74 40 60M2 90Q30 86 50 68" tone="light" width={2} strokeDasharray="6 6" className="opacity-45" />
      <g className="motion-safe:animate-hover">
        <g transform="rotate(-24 54 46)">
          <path d="M14 40H78Q96 41 98 48Q96 55 78 56H20Q12 56 10 48Z" className={LIGHT} />
          <path d="M20 56H78Q96 55 98 48Q60 54 10 48Q12 56 20 56Z" className={BASE} />
          <path d="M10 48L4 22H16L28 41Z" className={ACCENT} />
          <path d="M46 50H64L42 78H32Z" className={SHADE} />
          <path d="M50 41H62L46 24H39Z" className={BASE} />
          {[36, 44, 52, 60, 68].map((x) => (
            <rect key={x} x={x} y="44" width="4" height="4" rx="1.5" className={DARK} />
          ))}
          <path d="M82 43Q90 44 92 47H82Z" className={DARK} />
        </g>
      </g>
    </>
  ),
  'paper-plane': () => (
    <>
      <Line d="M4 90Q36 92 34 66T12 60T46 58" tone="light" width={2.2} strokeDasharray="5 6" className="opacity-55" />
      <g className="motion-safe:animate-hover">
        <path d="M96 10L34 46L52 56Z" className={LIGHT} />
        <path d="M96 10L52 56L70 74Z" className={BASE} />
        <path d="M96 10L52 56L50 78L60 64Z" className={ACCENT} />
      </g>
    </>
  ),
  train: () => (
    <>
      <Line d="M22 96L32 82M78 96L68 82M4 95H96" tone="shade" width={3} />
      <path d="M18 34Q18 6 50 6T82 34V74Q82 86 70 86H30Q18 86 18 74Z" className={LIGHT} />
      <path d="M70 12Q82 20 82 34V74Q82 86 70 86H62Q72 84 72 72V34Q72 20 66 9Z" className={BASE} />
      <path d="M26 34Q26 18 50 18T74 34V48H26Z" className={DARK} />
      <Line d="M50 18V48" tone="base" width={2} />
      <rect x="18" y="54" width="64" height="6" className={ACCENT} />
      <circle cx="32" cy="70" r="5.5" className={`${ACCENT} motion-safe:animate-glow`} />
      <circle cx="68" cy="70" r="5.5" className={`${ACCENT} motion-safe:animate-glow`} />
      <rect x="40" y="10" width="20" height="5" rx="2" className={SHADE} />
    </>
  ),
  'bike-wheel': () => (
    <>
      <Shadow radius={34} />
      <Line d="M84 96V30Q84 20 74 20T64 30V96" width={6} />
      <circle cx="40" cy="58" r="33" fill="none" strokeWidth="7" className="stroke-prop-light" />
      {[0, 30, 60, 90, 120, 150].map((angle) => (
        <path key={angle} d="M40 28V88" transform={`rotate(${angle} 40 58)`} fill="none" strokeWidth="1.2" className="stroke-prop" />
      ))}
      <circle cx="40" cy="58" r="5" className={BASE} />
      <g className="motion-safe:animate-swing" style={{ transformOrigin: '68px 54px' }}>
        <Line d="M60 64V48q0-9 9-9t9 9V64" tone="accent" width={5} />
        <rect x="55" y="62" width="28" height="12" rx="4" className={ACCENT} />
        <circle cx="69" cy="68" r="2.5" className={DARK} />
      </g>
    </>
  ),
  lifebuoy: () => (
    <>
      <g className="motion-safe:animate-hover">
        <circle cx="50" cy="44" r="29" fill="none" strokeWidth="19" className="stroke-prop-light" />
        <circle cx="50" cy="44" r="29" fill="none" strokeWidth="19" strokeDasharray="22.8 22.8" strokeDashoffset="11.4" className="stroke-(--accent)" />
      </g>
      <Waves y={78} className={BASE} />
      <Waves y={86} className={SHADE} />
    </>
  ),
  'paper-boat': () => (
    <>
      <g className="motion-safe:animate-swing" style={{ transformOrigin: '50px 84px' }}>
        <g transform="rotate(-17 50 70) translate(0 6)">
          <path d="M50 14L74 56H26Z" className={LIGHT} />
          <path d="M50 14L74 56H50Z" className={BASE} />
          <path d="M8 50L30 58H70L92 50L76 84H24Z" className={LIGHT} />
          <path d="M92 50L76 84H50L70 58Z" className={BASE} />
        </g>
      </g>
      <Waves y={74} className={ACCENT} />
      <Waves y={84} className={SHADE} />
    </>
  ),
  globe: () => (
    <>
      <Shadow radius={26} />
      <path d="M46 82H54V90H66V95H34V90H46Z" className={SHADE} />
      <Line d="M22 14A43 43 0 0 0 72 82" tone="base" width={4} />
      <circle cx="52" cy="42" r="34" className={LIGHT} />
      <path d="M34 22q10-8 20-6t2 12-12 6 2 10-14 4-6-14 8-12ZM62 40q12-6 18 2t-4 20-12 0-2-22Z" className={SHADE} />
      <path d="M52 8a34 34 0 0 1 0 68Q70 60 70 42T52 8Z" className="fill-canvas/12" />
      <circle cx="66" cy="30" r="4.5" className={ACCENT} />
      <circle cx="66" cy="30" r="9" className={`${ACCENT} opacity-30 motion-safe:animate-glow`} />
    </>
  ),
  flags: () => (
    <>
      <Line d="M8 96V10M92 96V10" tone="shade" width={4} />
      <Line d="M8 16Q50 44 92 16" tone="light" width={2} />
      {[
        [20, 22, ACCENT],
        [35, 28, LIGHT],
        [50, 30, ACCENT],
        [65, 28, LIGHT],
        [80, 22, ACCENT],
      ].map(([x, y, className], index) => (
        <path key={x} d={`M${(x as number) - 7} ${y}h14l-7 17Z`} className={`${className} pivot-top motion-safe:animate-swing`} style={{ animationDelay: `${index * -0.6}s` }} />
      ))}
      <circle cx="8" cy="8" r="4" className={LIGHT} />
      <circle cx="92" cy="8" r="4" className={LIGHT} />
      <path d="M30 96V78Q30 70 38 70T46 78V96ZM54 96V74Q54 64 63 64T72 74V96Z" className={SHADE} />
      <circle cx="38" cy="61" r="7" className={BASE} />
      <circle cx="63" cy="54" r="8" className={BASE} />
    </>
  ),
  parasol: () => (
    <>
      <Shadow x={46} radius={42} />
      <Line d="M46 16V95" tone="base" width={4} />
      <path d="M4 44A42 34 0 0 1 88 44Q67 37 46 44Q25 37 4 44Z" className={LIGHT} />
      <path d="M46 10Q30 20 25 41Q35 39 46 44ZM46 10Q62 20 67 41Q77 40 88 44A42 34 0 0 0 46 10Z" className={ACCENT} />
      <Line d="M56 84H92L98 66M62 84V95M88 84V95" tone="light" width={4} />
      <Steam x={14} y={86} />
    </>
  ),
  tooth: () => (
    <>
      <path d="M50 22Q62 10 76 16T86 44Q82 58 78 68T70 92Q62 98 60 82T50 64T40 82T30 92Q24 80 22 68T14 44Q12 22 24 16T50 22Z" className={LIGHT} />
      <path d="M50 22Q62 10 76 16T86 44Q82 58 78 68T70 92Q66 95 64 90Q72 60 72 44T50 22Z" className={BASE} />
      <path d="M22 24Q30 14 50 22T78 24Q82 34 80 40H20Q18 34 22 24Z" className={ACCENT} />
      <Line d="M88 10l6-6M92 20h8M80 4V-2" tone="accent" width={3} className="motion-safe:animate-glow" />
    </>
  ),
  spine: () => (
    <>
      {[0, 1, 2, 3, 4, 5, 6].map((index) => {
        const x = 50 + Math.sin(index * 0.9) * 7;
        const isSore = index === 4;
        return (
          <g key={index} transform={`translate(${x} ${8 + index * 13.5}) rotate(${Math.cos(index * 0.9) * -9})`}>
            {isSore && <circle r="19" className={`${ACCENT} opacity-30 motion-safe:animate-glow`} />}
            <path d="M-24 -2Q-12 -6 0 -5T24 -2L18 4H-18Z" className={isSore ? ACCENT : BASE} />
            <rect x="-10" y="-5" width="20" height="10" rx="4" className={isSore ? ACCENT : LIGHT} />
          </g>
        );
      })}
    </>
  ),
  xray: () => (
    <>
      <rect x="8" y="4" width="84" height="88" rx="6" className={BASE} />
      <rect x="14" y="10" width="72" height="76" rx="3" className="fill-canvas" />
      <Line d="M50 16V82" tone="light" width={6} strokeDasharray="7 3" className="opacity-80" />
      {[0, 1, 2, 3].map((index) => (
        <Line key={index} d={`M46 ${24 + index * 13}Q22 ${20 + index * 13} 22 ${38 + index * 12}M54 ${24 + index * 13}Q78 ${20 + index * 13} 78 ${38 + index * 12}`} tone="light" width={3.5} className="opacity-60" />
      ))}
      <circle cx="66" cy="52" r="12" className={`${ACCENT} opacity-30 motion-safe:animate-glow`} />
      <circle cx="66" cy="52" r="5" className={ACCENT} />
    </>
  ),
  heartbeat: () => (
    <>
      <Shadow radius={34} />
      <path d="M44 80H56V92H44ZM32 90H68V95H32Z" className={SHADE} />
      <rect x="4" y="12" width="92" height="70" rx="8" className={LIGHT} />
      <rect x="9" y="17" width="82" height="60" rx="4" className={DARK} />
      <Line d="M14 50H32L38 34L46 64L54 28L62 56L66 50H86" tone="accent" width={3.2} isDrawn />
      <circle cx="82" cy="26" r="3.5" className={`${ACCENT} motion-safe:animate-glow`} />
    </>
  ),
  battery: () => (
    <>
      <Shadow radius={26} />
      <rect x="38" y="4" width="24" height="10" rx="3" className={BASE} />
      <rect x="22" y="11" width="56" height="84" rx="10" className={LIGHT} />
      <rect x="28" y="17" width="44" height="72" rx="6" className={DARK} />
      <rect x="32" y="74" width="36" height="11" rx="3" className={`${ACCENT} motion-safe:animate-glow`} style={{ animationDuration: '1.1s' }} />
      {[0, 1, 2].map((index) => (
        <rect key={index} x="32" y={59 - index * 15} width="36" height="11" rx="3" className="fill-ink/7" />
      ))}
    </>
  ),
  dumbbell: () => (
    <>
      <Shadow radius={44} />
      <g transform="rotate(-10 50 62)">
        <rect x="24" y="57" width="52" height="10" rx="4" className={BASE} />
        <rect x="16" y="38" width="13" height="48" rx="5" className={LIGHT} />
        <rect x="4" y="46" width="11" height="32" rx="5" className={ACCENT} />
        <rect x="71" y="38" width="13" height="48" rx="5" className={LIGHT} />
        <rect x="85" y="46" width="11" height="32" rx="5" className={ACCENT} />
      </g>
    </>
  ),
  boat: () => (
    <>
      <g className="pivot-bottom motion-safe:animate-sway">
        <Line d="M50 38V6" tone="light" width={2.2} />
        <path d="M50 7L68 13L50 19Z" className={ACCENT} />
        <path d="M38 44L42 32H60L66 44Z" className={SHADE} />
        <path d="M22 62L32 42H70L80 62Z" className={BASE} />
        <path d="M35 47H48V57H30ZM53 47H67L72 57H53Z" className={DARK} />
        <path d="M2 60H98Q93 82 80 90H20Q8 82 2 60Z" className={LIGHT} />
        <path d="M2 60H98L96 67H4Z" className={ACCENT} />
      </g>
      <path d="M-8 88q7 -6 14 0t14 0t14 0t14 0t14 0t14 0t14 0t14 0V98H-8Z" className={SHADE} />
      <Line d="M4 94h14M40 95h18M78 94h12" tone="base" width={2} className="opacity-70" />
    </>
  ),
  bench: () => (
    <>
      <Shadow radius={48} />
      <Line d="M16 34V95M84 34V95" tone="shade" width={5} />
      <rect x="4" y="34" width="92" height="9" rx="3" className={BASE} />
      <rect x="4" y="48" width="92" height="9" rx="3" className={BASE} />
      <rect x="0" y="70" width="100" height="9" rx="3" className={LIGHT} />
      <g className="animate-place" style={{ animationDelay: '520ms' }}>
        <path d="M14 70Q11 61 22 59L50 54Q60 53 60 60T51 67L26 71Q17 73 14 70Z" className={LIGHT} />
        <Line d="M25 62l4 5M34 60.5l4 5M43 59l4 5" width={2} />
        <path d="M66 70L70 60L88 65V70Z" className={ACCENT} />
      </g>
    </>
  ),
};
