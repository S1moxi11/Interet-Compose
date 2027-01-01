import type { CSSProperties, ReactNode } from 'react';
import { ACCENT, BASE, DARK, LIGHT, Line, SHADE, Shadow, Steam, type Drawing } from '../kit';

// La maison : clés, meubles, machines, vaisselle.

const Carton = ({ x, y, width, height, className = BASE }: { x: number; y: number; width: number; height: number; className?: string }) => (
  <>
    <rect x={x} y={y} width={width} height={height} rx="2.5" className={className} />
    <rect x={x + width / 2 - 4} y={y} width="8" height={height * 0.42} className="fill-canvas/18" />
    <rect x={x} y={y} width={width} height="4" rx="2" className="fill-ink/25" />
  </>
);

const Flame = ({ x, y, size = 1 }: { x: number; y: number; size?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path d="M0 0c-9 0-11-7-7-13 2-3 2-6 1-9 6 2 8 6 8 9 1-1 2-2 2-4 5 5 6 17-4 17Z" className={`${ACCENT} pivot-bottom motion-safe:animate-flicker`} />
  </g>
);

const Plates = ({ count }: { count: number }): ReactNode =>
  Array.from({ length: count }, (_, index) => (
    <g key={index} transform={`translate(${[0, 2, -2, 1, 3, -1, 2][index % 7]} ${-index * 7})`}>
      <path d="M24 86H76Q70 94 60 94H40Q30 94 24 86Z" className={index % 2 === 0 ? BASE : LIGHT} />
      <ellipse cx="50" cy="86" rx="26" ry="3" className={index % 2 === 0 ? LIGHT : BASE} />
    </g>
  ));

export const HOME: Record<string, Drawing> = {
  key: () => (
    <g className="motion-safe:animate-swing" style={{ transformOrigin: '50px 4px' }}>
      <circle cx="50" cy="13" r="9" fill="none" strokeWidth="2.6" className="stroke-prop" />
      <g transform="rotate(10 50 14)">
        <circle cx="50" cy="36" r="14" fill="none" strokeWidth="8" className="stroke-prop-light" />
        <path d="M46 49H54V94H46ZM54 72H64V79H54ZM54 84H61V91H54Z" className={LIGHT} />
      </g>
      <g transform="rotate(-22 50 14)">
        <Line d="M50 20V36" tone="light" width={1.8} />
        <rect x="38" y="36" width="24" height="34" rx="5" className={ACCENT} />
        <path d="M44 56V49L50 44L56 49V56Z" className="fill-canvas/55" />
        <circle cx="50" cy="40" r="1.8" className="fill-canvas/55" />
      </g>
    </g>
  ),
  door: () => (
    <>
      <Shadow radius={40} />
      <path d="M20 4H80V95H20Z" className={SHADE} />
      <path d="M27 11H73V95H27Z" className={DARK} />
      <path d="M54 24L73 14V95H54Z" className={`${ACCENT} opacity-20 motion-safe:animate-glow`} />
      <path d="M27 11L56 20V95H27Z" className={LIGHT} />
      <path d="M32 24L50 29V50L32 48ZM32 58L50 59V82L32 84Z" className={BASE} />
      <circle cx="51" cy="56" r="3" className={ACCENT} />
      <Line d="M60 52l6-4m-6 9h8m-8 5l6 4" tone="accent" width={2.2} className="motion-safe:animate-glow" />
    </>
  ),
  boxes: () => (
    <>
      <Shadow radius={46} />
      <Carton x={8} y={50} width={48} height={45} />
      <Carton x={60} y={62} width={34} height={33} className={SHADE} />
      <g className="motion-safe:animate-rumble" style={{ animationDuration: '2.4s' }}>
        <Carton x={18} y={20} width={38} height={30} className={LIGHT} />
      </g>
      <rect x="16" y="80" width="16" height="8" rx="2" className={ACCENT} />
      <rect x="66" y="84" width="12" height="5" rx="1.5" className={BASE} />
    </>
  ),
  'desk-box': () => (
    <>
      <Shadow radius={40} />
      <g className="pivot-bottom motion-safe:animate-swing" style={{ animationDuration: '4.2s' }}>
        <path d="M34 56Q14 48 16 26Q34 32 36 52ZM36 54Q34 22 48 10Q58 28 42 54ZM42 55Q48 32 66 32Q62 52 44 57Z" className={BASE} />
        <Line d="M38 60Q36 40 46 20" width={1.6} />
      </g>
      <rect x="58" y="34" width="20" height="26" rx="2" transform="rotate(9 68 46)" className={LIGHT} />
      <circle cx="68" cy="44" r="4.5" className={SHADE} />
      <path d="M16 56H84V92Q84 95 81 95H19Q16 95 16 92Z" className={LIGHT} />
      <path d="M16 56H84V64H16Z" className={BASE} />
      <rect x="40" y="72" width="20" height="6" rx="3" className={DARK} />
      <rect x="24" y="84" width="18" height="5" rx="2" className={ACCENT} />
    </>
  ),
  sofa: () => (
    <>
      <Shadow radius={46} />
      <path d="M14 84h6v11h-6ZM80 84h6v11h-6Z" className={DARK} />
      <rect x="10" y="32" width="80" height="44" rx="12" className={BASE} />
      <rect x="18" y="54" width="32" height="22" rx="5" className={LIGHT} />
      <rect x="51" y="54" width="32" height="22" rx="5" className={LIGHT} />
      <path d="M2 58Q2 50 10 50T18 58V74H82V58Q82 50 90 50T98 58V80Q98 87 91 87H9Q2 87 2 80Z" className={SHADE} />
      <g className="motion-safe:animate-swing" style={{ transformOrigin: '72px 33px' }}>
        <Line d="M72 33V42" tone="light" width={1.5} />
        <path d="M64 48L72 41L80 48V64H64Z" className={ACCENT} />
      </g>
    </>
  ),
  armchair: () => (
    <>
      <Shadow radius={38} />
      <path d="M20 86h6v9h-6ZM74 86h6v9h-6Z" className={DARK} />
      <path d="M22 30Q22 12 40 12H60Q78 12 78 30V72H22Z" className={BASE} />
      <path d="M30 32Q30 20 42 20H58Q70 20 70 32V60H30Z" className={LIGHT} />
      <path d="M10 56Q10 47 18 47T27 56V66H73V56Q73 47 82 47T90 56V80Q90 88 82 88H18Q10 88 10 80Z" className={SHADE} />
      <rect x="27" y="62" width="46" height="13" rx="6" className={LIGHT} />
      <path d="M42 44H58L56 62H44Z" className={ACCENT} />
    </>
  ),
  fridge: () => (
    <>
      <Shadow radius={32} />
      <g className="pivot-bottom motion-safe:animate-shiver" style={{ animationDuration: '4s' }}>
        <path d="M30 92h8v4h-8ZM62 92h8v4h-8Z" className={DARK} />
        <rect x="24" y="4" width="52" height="89" rx="7" className={LIGHT} />
        <path d="M66 4H69Q76 4 76 11V86Q76 93 69 93H66Z" className={BASE} />
        <rect x="24" y="33" width="52" height="2.5" className={SHADE} />
        <rect x="30" y="16" width="4" height="13" rx="2" className={SHADE} />
        <rect x="30" y="41" width="4" height="22" rx="2" className={SHADE} />
        <circle cx="57" cy="48" r="4" className={ACCENT} />
        <rect x="49" y="53" width="15" height="18" rx="1.5" className={BASE} />
      </g>
      <path d="M68 96q10-5 22 0q-8 3-22 0Z" className="fill-ink/30" />
    </>
  ),
  boiler: () => (
    <>
      <Line d="M34 72V96M50 72V96M66 72V96" width={5} />
      <rect x="20" y="4" width="60" height="72" rx="9" className={LIGHT} />
      <path d="M68 4H71Q80 4 80 13V67Q80 76 71 76H68Z" className={BASE} />
      <circle cx="46" cy="34" r="17" className={SHADE} />
      <circle cx="46" cy="34" r="13" className={DARK} />
      <Flame x={46} y={44} size={0.8} />
      <circle cx="34" cy="64" r="4" className={SHADE} />
      <circle cx="47" cy="64" r="4" className={SHADE} />
      <rect x="54" y="61" width="10" height="6" rx="2" className={DARK} />
    </>
  ),
  leak: () => (
    <>
      <path d="M2 2H98Q92 13 78 10T54 15T28 11T2 2Z" className={SHADE} />
      {[34, 50, 63].map((x, index) => (
        <path key={x} d={`M${x} 14q-5 8 0 11t0-11Z`} className={`${ACCENT} motion-safe:animate-drip`} style={{ animationDelay: `${index * 0.7}s`, '--fall': '46px' } as CSSProperties} />
      ))}
      <Shadow radius={30} />
      <path d="M24 66H76L70 92Q69 95 66 95H34Q31 95 30 92Z" className={BASE} />
      <path d="M62 66H76L70 92Q69 95 66 95H60Z" className={SHADE} />
      <ellipse cx="50" cy="66" rx="26" ry="5" className={LIGHT} />
      <ellipse cx="50" cy="66.5" rx="21" ry="3.4" className={`${ACCENT} opacity-55 motion-safe:animate-glow`} />
    </>
  ),
  dishes: () => (
    <>
      <Shadow radius={34} />
      <g className="pivot-bottom motion-safe:animate-swing" style={{ animationDuration: '3.6s' }}>
        <Plates count={7} />
        <path d="M38 20H62V32Q62 41 53 41H47Q38 41 38 32Z" className={LIGHT} />
        <Line d="M62 24q9 0 8 6t-9 6" tone="light" width={3} />
        <rect x="38" y="25" width="24" height="4" className={ACCENT} />
      </g>
    </>
  ),
  'table-set': () => (
    <>
      <Shadow radius={44} />
      <path d="M8 62H92L88 94Q82 90 76 94T64 94T50 94T36 94T24 94T12 94Z" className={LIGHT} />
      <ellipse cx="50" cy="62" rx="42" ry="8" className={BASE} />
      <ellipse cx="26" cy="61" rx="12" ry="3.2" className={LIGHT} />
      <ellipse cx="74" cy="61" rx="12" ry="3.2" className={LIGHT} />
      <rect x="47" y="34" width="6" height="26" rx="2" className={LIGHT} />
      <Flame x={50} y={33} size={0.7} />
      <Line d="M66 58V50m-3-9h6q0 9-3 9t-3-9Z" tone="base" width={1.8} />
      <Line d="M34 58V50m-3-9h6q0 9-3 9t-3-9Z" tone="base" width={1.8} />
    </>
  ),
  bed: () => (
    <>
      <Shadow radius={48} />
      <path d="M4 34Q4 28 10 28T16 34V95H4Z" className={SHADE} />
      <path d="M86 58H96V95H86Z" className={SHADE} />
      <rect x="10" y="66" width="82" height="18" rx="4" className={LIGHT} />
      <rect x="18" y="50" width="26" height="17" rx="8" className={LIGHT} />
      <path d="M40 66Q42 54 54 54H84Q92 54 92 62V84H40Z" className={BASE} />
      <path d="M40 66Q42 54 54 54H58Q48 56 48 68V84H40Z" className={SHADE} />
      <g className="motion-safe:animate-hover">
        <circle cx="72" cy="28" r="14" className={ACCENT} />
        <path d="M65 28h14" fill="none" strokeWidth="4" strokeLinecap="round" className="stroke-canvas/60" />
      </g>
    </>
  ),
  toothbrushes: () => (
    <>
      <Shadow radius={26} />
      {[
        [-15, BASE, LIGHT],
        [14, ACCENT, LIGHT],
      ].map(([angle, handle, bristles]) => (
        <g key={angle} transform={`rotate(${angle} 50 92)`}>
          <rect x="47" y="14" width="6" height="76" rx="3" className={handle as string} />
          <rect x="53" y="10" width="7" height="19" rx="2" className={bristles as string} />
          <rect x="47" y="8" width="6" height="24" rx="3" className={handle as string} />
        </g>
      ))}
      <path d="M28 48H72L67 91Q66.5 95 62 95H38Q33.5 95 33 91Z" className="fill-ink/45" />
      <path d="M31 68H69L67 91Q66.5 95 62 95H38Q33.5 95 33 91Z" className="fill-ink/40" />
      <Line d="M37 54L40 86" tone="light" width={2.6} className="opacity-70" />
    </>
  ),
  laundry: () => (
    <>
      <Shadow radius={42} />
      <path d="M18 56Q12 36 30 34Q34 20 50 26Q66 16 74 34Q90 38 82 56Z" className={LIGHT} />
      <path d="M30 34Q44 40 40 56H56Q50 40 50 26Q34 20 30 34Z" className={BASE} />
      <path d="M62 38Q72 44 82 40L88 62Q80 70 74 62Z" className={ACCENT} />
      <path d="M12 54H88L81 91Q80 95 76 95H24Q20 95 19 91Z" className={SHADE} />
      <path d="M12 54H88L86.8 60H13.2Z" className={BASE} />
      {[0, 1, 2, 3, 4].map((index) => (
        <rect key={index} x={26 + index * 10.5} y="68" width="5" height="19" rx="2.5" className={DARK} />
      ))}
    </>
  ),
  drum: () => (
    <>
      <Shadow radius={44} />
      <Line d="M82 94V24M72 95L82 82L92 95" tone="base" width={2.8} />
      <g className="pivot motion-safe:animate-shiver" style={{ animationDuration: '1.4s' }}>
        <path d="M60 24Q82 14 100 22Q82 32 60 24Z" className={ACCENT} />
      </g>
      <Line d="M18 92L26 78M68 92L60 78" tone="shade" width={4} />
      <circle cx="43" cy="66" r="29" className={LIGHT} />
      <circle cx="43" cy="66" r="23" className={BASE} />
      <circle cx="43" cy="66" r="12" className={SHADE} />
      <path d="M22 26H54V40Q38 46 22 40Z" className={SHADE} />
      <ellipse cx="38" cy="26" rx="16" ry="4.5" className={LIGHT} />
      <Line d="M8 6L34 24M66 4L46 23" tone="light" width={3} />
    </>
  ),
  'exercise-bike': () => (
    <>
      <Shadow radius={44} />
      <Line d="M14 94H40M62 94H88M30 72L58 62L48 30M58 62L76 92M58 62L78 28M30 72L26 93" tone="base" width={5} />
      <Line d="M38 28H58" tone="light" width={8} />
      <Line d="M72 24q14-4 14 8" tone="light" width={5} />
      <rect x="70" y="8" width="16" height="13" rx="3" className={DARK} />
      <rect x="73" y="12" width="10" height="4" rx="1.5" className={`${ACCENT} motion-safe:animate-glow`} />
      <g className="pivot motion-safe:animate-turn" style={{ animationDuration: '2.6s' }}>
        <circle cx="28" cy="72" r="19" fill="none" strokeWidth="6" className="stroke-prop-light" />
        <Line d="M28 54V90M10 72H46" tone="shade" width={2.5} />
      </g>
      <circle cx="28" cy="72" r="4" className={ACCENT} />
    </>
  ),
  paint: () => (
    <>
      <path d="M12 8H58V66q-6 8-12 0t-11 2t-11-2t-12 0Z" className={`${LIGHT} pivot-top animate-unfold`} style={{ animationDuration: '1100ms' }} />
      <g className="motion-safe:animate-hover">
        <rect x="8" y="58" width="54" height="17" rx="6" className={BASE} />
        <Line d="M62 66H72V82H36V88" width={3.5} />
      </g>
      <Shadow x={76} radius={20} />
      <path d="M60 66H94L90 95H64Z" className={SHADE} />
      <ellipse cx="77" cy="66" rx="17" ry="4" className={ACCENT} />
    </>
  ),
  cart: () => (
    <>
      <Shadow radius={38} />
      <path d="M30 28h16v26H30Z" className={LIGHT} />
      <path d="M48 16h13v38H48Z" className={BASE} />
      <circle cx="72" cy="40" r="11" className={ACCENT} />
      <path d="M36 10q10 6 8 18h-9q-4-8 1-18Z" className={SHADE} />
      <path d="M20 42H92L84 74H28Z" className="fill-ink/30" />
      <Line d="M4 22H14L28 74H84L92 42H20M38 42L42 74M56 42V74M74 42L70 74M24 58H88" tone="light" width={2.6} />
      <Line d="M30 74L26 84H84" tone="base" width={3} />
      <circle cx="34" cy="90" r="5" className={BASE} />
      <circle cx="78" cy="90" r="5" className={BASE} />
    </>
  ),
  'desk-lamp': () => (
    <>
      <path d="M26 34L8 94H84L54 28Z" className={`${ACCENT} opacity-15 motion-safe:animate-glow`} />
      <Shadow radius={42} />
      {[0, 1, 2, 3].map((index) => (
        <rect key={index} x={12 + (index % 2) * 3} y={90 - index * 5} width="36" height="4" rx="1" className={index % 2 === 0 ? LIGHT : BASE} />
      ))}
      <path d="M62 90H92Q95 90 95 95H59Q59 90 62 90Z" className={SHADE} />
      <Line d="M78 90L88 52L52 20" tone="base" width={4.5} />
      <circle cx="88" cy="52" r="4.5" className={LIGHT} />
      <path d="M22 34L48 8Q58 12 58 26L34 42Z" className={LIGHT} />
      <circle cx="35" cy="33" r="6" className={ACCENT} />
    </>
  ),
  clock: () => (
    <>
      <Shadow radius={28} />
      <path d="M26 82l-8 13h8l8-9ZM74 82l8 13h-8l-8-9Z" className={SHADE} />
      <circle cx="50" cy="50" r="41" className={BASE} />
      <circle cx="50" cy="50" r="34" className={LIGHT} />
      <Line d="M50 21v5M50 74v5M21 50h5M74 50h5" width={3} />
      <Line d="M50 50L37 40" tone="dark" width={5} />
      <g className="motion-safe:animate-turn" style={{ transformOrigin: '50px 50px' }}>
        <Line d="M50 50V26" tone="dark" width={3.5} />
        <circle cx="50" cy="26" r="3.5" className={ACCENT} />
      </g>
      <circle cx="50" cy="50" r="4" className={DARK} />
    </>
  ),
  candle: () => (
    <>
      <circle cx="50" cy="32" r="34" className={`${ACCENT} opacity-15 motion-safe:animate-glow`} />
      <Shadow radius={30} />
      <rect x="40" y="46" width="20" height="40" rx="3" className={LIGHT} />
      <path d="M52 46H60V82H52Z" className={BASE} />
      <Line d="M50 46V40" tone="dark" width={2} />
      <Flame x={50} y={42} size={1.2} />
      <path d="M22 84H78Q76 95 64 95H36Q24 95 22 84Z" className={SHADE} />
      <Line d="M78 87q12-1 10-9t-10-2" width={3.5} />
    </>
  ),
  plant: () => (
    <>
      <path d="M58 0H96L70 96H20Z" className="fill-ink/7" />
      <Shadow radius={28} />
      <g className="pivot-bottom motion-safe:animate-swing" style={{ animationDuration: '4.6s' }}>
        <path d="M48 66Q14 62 10 30Q40 34 50 62ZM52 66Q86 58 92 26Q60 32 50 62ZM49 64Q30 30 48 4Q70 30 51 64Z" className={BASE} />
        <path d="M49 64Q30 30 48 4Q50 34 50 64Z" className={LIGHT} />
        <Line d="M50 66L24 42M50 66L78 40" width={1.6} />
      </g>
      <path d="M30 64H70L65 91Q64 95 60 95H40Q36 95 35 91Z" className={LIGHT} />
      <rect x="27" y="60" width="46" height="9" rx="3" className={ACCENT} />
    </>
  ),
  coffee: () => (
    <>
      <Shadow radius={34} />
      <Steam x={32} y={30} />
      <path d="M18 38H68V74Q68 90 52 90H34Q18 90 18 74Z" className={LIGHT} />
      <path d="M58 38H68V74Q68 90 52 90H48Q58 88 58 74Z" className={BASE} />
      <Line d="M69 48q17-2 16 12t-17 13" tone="light" width={5.5} />
      <ellipse cx="43" cy="38" rx="25" ry="4.5" className={SHADE} />
      <rect x="18" y="56" width="50" height="7" className={ACCENT} />
      <rect x="10" y="91" width="66" height="4.5" rx="2" className={BASE} />
    </>
  ),
  'tired-plant': () => (
    <>
      <Shadow radius={30} />
      <g className="pivot-bottom motion-safe:animate-breathe">
        <Line d="M48 66Q48 38 32 34Q19 33 16 48M52 66Q54 30 70 32Q83 34 85 52M50 66Q48 26 58 15" tone="base" width={3} />
        <path d="M16 44Q3 56 11 76Q26 66 16 44Z" className={BASE} />
        <path d="M85 48Q97 60 90 80Q75 70 85 48Z" className={SHADE} />
        <path d="M56 15Q76 10 82 28Q64 32 56 15Z" className={BASE} />
      </g>
      <path d="M30 64H70L65 91Q64 95 60 95H40Q36 95 35 91Z" className={LIGHT} />
      <rect x="27" y="60" width="46" height="9" rx="3" className={ACCENT} />
      <path d="M72 94Q82 84 97 91Q85 98 72 94Z" className={SHADE} />
    </>
  ),
  'rice-sack': () => (
    <>
      <Shadow radius={42} />
      <path d="M17 10Q34 17 50 13T83 10L80 26Q66 32 50 29T20 26Z" className={BASE} />
      <path d="M20 25Q14 58 12 87Q12 95 20 95H80Q88 95 88 87Q86 58 80 25Q66 32 50 29T20 25Z" className={LIGHT} />
      <path d="M66 30Q74 28.5 80 25Q86 58 88 87Q88 95 80 95H68Q75 60 66 30Z" className={BASE} />
      <Line d="M23 30Q36 35 50 33T77 30" width={2} strokeDasharray="4 5" />
      <rect x="28" y="48" width="40" height="28" rx="5" className={ACCENT} />
      <Line d="M36 55h7.5v6.5h-7.5v7h7.5M60 55h-7.5v6h5q3.5 4 0 7.5h-5" tone="dark" width={2.6} />
      <Line d="M3 93l4 1.5M94 90l3 3M90 95h3" tone="light" width={2.6} />
    </>
  ),
};
