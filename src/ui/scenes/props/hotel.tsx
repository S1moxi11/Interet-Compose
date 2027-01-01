import { ACCENT, BASE, DARK, LIGHT, Line, SHADE, Shadow, Sparkle, Steam, TextLines, type Drawing } from '../kit';

// L'hôtel : réception, chambres, cuisine, chantiers.

const STAR = 'M0 -7l2.1 4.3 4.7.7-3.4 3.3.8 4.7L0 3.8l-4.2 2.2.8-4.7-3.4-3.3 4.7-.7Z';

const Review = ({ rating }: { rating: number }) => (
  <>
    <g className="motion-safe:animate-hover">
      <path d="M4 20Q4 10 14 10H86Q96 10 96 20V60Q96 70 86 70H42L24 86V70H14Q4 70 4 60Z" className={LIGHT} />
      {[0, 1, 2, 3, 4].map((index) => (
        <path key={index} d={STAR} transform={`translate(${20 + index * 15} 30) scale(1.05)`} className={index < rating ? ACCENT : BASE} />
      ))}
      <TextLines x={14} y={46} widths={[70, 46]} gap={9} className={BASE} />
    </g>
  </>
);

export const HOTEL: Record<string, Drawing> = {
  bell: () => (
    <>
      <Shadow radius={42} />
      <Line d="M14 34q-8 8-8 20M86 34q8 8 8 20M22 22q6-6 12-8M78 22q-6-6-12-8" tone="light" width={2.6} className="motion-safe:animate-glow" />
      <g className="pivot-bottom motion-safe:animate-shiver">
        <rect x="45" y="24" width="10" height="12" rx="3" className={SHADE} />
        <rect x="40" y="18" width="20" height="8" rx="4" className={ACCENT} />
        <path d="M14 78A36 42 0 0 1 86 78Z" className={LIGHT} />
        <path d="M64 41A36 42 0 0 1 86 78H72Q74 54 64 41Z" className={BASE} />
        <Line d="M26 66q3-14 14-19" tone="light" width={4} className="opacity-80" />
      </g>
      <rect x="6" y="78" width="88" height="9" rx="4" className={BASE} />
      <rect x="12" y="87" width="76" height="8" rx="3" className={SHADE} />
    </>
  ),
  megaphone: () => (
    <>
      <Line d="M82 22l12-8M88 42h12M82 62l12 8" tone="accent" width={4} className="motion-safe:animate-glow" />
      <g className="pivot motion-safe:animate-shiver" style={{ animationDuration: '2s' }}>
        <g transform="rotate(-10 44 46)">
          <path d="M28 60H42L48 88Q48 92 44 92H38Q34 92 33 88Z" className={SHADE} />
          <path d="M8 34Q8 28 14 28H34V62H14Q8 62 8 56Z" className={BASE} />
          <path d="M34 28L72 8V82L34 62Z" className={LIGHT} />
          <path d="M34 48L72 52V82L34 62Z" className={BASE} />
          <rect x="70" y="4" width="8" height="82" rx="4" className={ACCENT} />
        </g>
      </g>
    </>
  ),
  bug: () => (
    <>
      <circle cx="44" cy="42" r="38" className={`${ACCENT} opacity-12`} />
      <g className="motion-safe:animate-rumble" style={{ animationDuration: '500ms' }}>
        <Line d="M28 34L18 28M26 44H15M29 54L19 61M60 34L70 28M62 44H73M59 54L69 61M38 24L34 15M50 24L54 15" tone="light" width={2.8} />
        <ellipse cx="44" cy="46" rx="18" ry="22" className={ACCENT} />
        <ellipse cx="44" cy="26" rx="9" ry="7" className={DARK} />
        <Line d="M27 40Q44 46 61 40M27 50Q44 56 61 50M31 60Q44 65 57 60" tone="dark" width={2} />
      </g>
      <circle cx="44" cy="42" r="38" fill="none" strokeWidth="7" className="stroke-prop-light" />
      <Line d="M22 26q5-9 14-12" tone="light" width={3} className="opacity-60" />
      <Line d="M73 71L92 90" tone="shade" width={11} />
    </>
  ),
  review: () => <Review rating={1} />,
  stars: () => <Review rating={5} />,
  'fire-door': () => (
    <>
      <Shadow radius={46} />
      <path d="M6 20H94V95H6Z" className={DARK} />
      <rect x="10" y="24" width="38" height="71" className={LIGHT} />
      <rect x="17" y="34" width="24" height="26" rx="2" className={SHADE} />
      <rect x="12" y="66" width="34" height="5" rx="2" className={ACCENT} />
      <g className="motion-safe:animate-hover">
        <path d="M90 24L62 30V95H90Z" className={BASE} />
        <path d="M84 36L68 39V62L84 60Z" className={SHADE} />
        <path d="M86 66L66 67V72H86Z" className={ACCENT} />
      </g>
      <rect x="30" y="2" width="40" height="14" rx="3" className={ACCENT} />
      <Line d="M42 9H58M53 5l5 4-5 4" tone="dark" width={2.4} />
    </>
  ),
  barrier: () => (
    <>
      <Shadow radius={46} />
      {[12, 80].map((x) => (
        <g key={x}>
          <rect x={x} y="22" width="8" height="70" rx="3" className={BASE} />
          <circle cx={x + 4} cy="20" r="7" className={LIGHT} />
          <rect x={x - 6} y="89" width="20" height="6" rx="3" className={SHADE} />
        </g>
      ))}
      {[34, 60].map((y, index) => (
        <g key={y} className="pivot motion-safe:animate-hover" style={{ animationDelay: `${index * -1.5}s` }}>
          <path d={`M16 ${y}Q50 ${y + 10} 84 ${y}V${y + 11}Q50 ${y + 21} 16 ${y + 11}Z`} className={LIGHT} />
          <path d={`M22 ${y + 1.5}l9 2-5 11-9-2ZM42 ${y + 4.5}l10 .5-5 11-10-.5ZM62 ${y + 4.5}l10-1.5-5 11-10 1.5Z`} className={ACCENT} />
        </g>
      ))}
    </>
  ),
  flasks: () => (
    <>
      <Shadow radius={42} />
      {[
        [8, 36, BASE],
        [38, 24, LIGHT],
        [68, 40, BASE],
      ].map(([x, y, className], index) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <rect x="7" y="-14" width="10" height="13" rx="2.5" className={index === 1 ? ACCENT : SHADE} />
          <path d={`M4 0H20Q24 2 24 9V${91 - (y as number)}Q24 ${95 - (y as number)} 20 ${95 - (y as number)}H4Q0 ${95 - (y as number)} 0 ${91 - (y as number)}V9Q0 2 4 0Z`} className={className as string} />
          <rect x="4" y="20" width="16" height="18" rx="2" className={index === 1 ? BASE : LIGHT} />
        </g>
      ))}
      <path d="M50 58q-8 1-7 9 8 0 7-9Zm0 0q8 1 7 9-8 0-7-9Z" className={ACCENT} />
    </>
  ),
  leaf: () => (
    <>
      <Shadow radius={24} />
      <g className="motion-safe:animate-swing" style={{ transformOrigin: '34px 92px' }}>
        <path d="M30 78Q6 30 88 6Q96 78 44 84Q36 85 30 78Z" className={ACCENT} />
        <path d="M30 78Q6 30 88 6Q56 40 30 78Z" className="fill-ink/25" />
        <Line d="M26 94Q40 56 76 24M42 66L40 44M54 52L54 32M46 62L66 62M58 48L76 46" tone="dark" width={2.6} className="opacity-60" />
      </g>
      <Sparkle x={14} y={24} />
    </>
  ),
  brioche: () => (
    <>
      <Shadow radius={42} />
      <Steam x={42} y={24} />
      <path d="M20 62Q8 60 10 48T26 38Q28 26 42 28T58 28T74 38Q90 36 90 48T80 62Z" className={BASE} />
      <path d="M20 62Q8 60 10 48T26 38Q28 26 42 28Q30 40 34 62Z" className={LIGHT} />
      <circle cx="50" cy="28" r="12" className={LIGHT} />
      <Line d="M44 23q4-4 9-2" tone="light" width={3} />
      <path d="M18 62H82L74 84Q73 88 69 88H31Q27 88 26 84Z" className={ACCENT} />
      <path d="M30 62L34 88M42 62L44 88M58 62L56 88M70 62L66 88" fill="none" strokeWidth="2" className="stroke-canvas/30" />
      <rect x="8" y="88" width="84" height="7" rx="3.5" className={SHADE} />
    </>
  ),
  bread: () => (
    <>
      <Shadow radius={40} />
      {[
        [-16, BASE],
        [4, LIGHT],
        [22, BASE],
      ].map(([angle, className]) => (
        <g key={angle} transform={`rotate(${angle} 50 92)`}>
          <rect x="40" y="2" width="20" height="78" rx="10" className={className as string} />
          <Line d="M45 18l10-5M45 32l10-5M45 46l10-5" width={3} />
        </g>
      ))}
      <path d="M16 54H84L77 90Q76 95 71 95H29Q24 95 23 90Z" className={SHADE} />
      <path d="M16 54H84L82.5 62H17.5Z" className={ACCENT} />
      <Line d="M24 72H76M27 82H73" tone="dark" width={2} />
    </>
  ),
  plaque: () => (
    <>
      <rect x="8" y="16" width="84" height="62" rx="5" className={LIGHT} />
      <rect x="13" y="21" width="74" height="52" rx="3" fill="none" strokeWidth="1.6" className="stroke-prop" />
      {[
        [18, 26],
        [82, 26],
        [18, 68],
        [82, 68],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2" className={SHADE} />
      ))}
      <rect x="34" y="30" width="32" height="5" rx="2" className={DARK} />
      <TextLines x={28} y={42} widths={[44, 36]} gap={8} className={BASE} />
      <Line d="M34 64q6-8 9-1t8-3 7 2 8-1" tone="accent" width={2.4} isDrawn />
      <Sparkle x={90} y={14} size={8} />
    </>
  ),
  fan: () => (
    <>
      <Shadow radius={30} />
      <path d="M46 66H54L56 86H44ZM28 88Q28 84 34 84H66Q72 84 72 88V95H28Z" className={SHADE} />
      <circle cx="50" cy="38" r="37" className="fill-ink/12" />
      <g className="motion-safe:animate-turn" style={{ transformOrigin: '50px 38px', animationDuration: '1.4s' }}>
        {[0, 120, 240].map((angle) => (
          <path key={angle} d="M50 38Q36 26 44 8Q62 8 60 22Q58 32 50 38Z" transform={`rotate(${angle} 50 38)`} className={LIGHT} />
        ))}
      </g>
      <circle cx="50" cy="38" r="37" fill="none" strokeWidth="4" className="stroke-prop" />
      <circle cx="50" cy="38" r="24" fill="none" strokeWidth="1.2" className="stroke-prop" />
      <circle cx="50" cy="38" r="6" className={ACCENT} />
    </>
  ),
  flood: () => (
    <>
      <path d="M94 8H76V26H58V44H40V62H22V90q0 6 6 6H88q6 0 6-6Z" className={LIGHT} />
      <path d="M76 8H94V14H76ZM58 26H76V32H58ZM40 44H58V50H40ZM22 62H40V68H22Z" className={BASE} />
      <g className="motion-safe:animate-hover">
        <rect x="42" y="50" width="22" height="14" rx="2" transform="rotate(-12 53 57)" className={SHADE} />
        <rect x="51" y="49" width="4" height="15" transform="rotate(-12 53 57)" className={BASE} />
      </g>
      <path d="M4 64q7.7-6 15.3 0t15.3 0t15.3 0t15.3 0t15.3 0t15.5 0V86q0 10-10 10H14Q4 96 4 86Z" className={`${ACCENT} opacity-85`} />
      <path d="M4 76q7.7-5 15.3 0t15.3 0t15.3 0t15.3 0t15.3 0t15.5 0V86q0 10-10 10H14Q4 96 4 86Z" className="fill-canvas/20" />
    </>
  ),
  jackhammer: () => (
    <>
      <path d="M6 86L30 80L44 88L60 81L94 87V96H6Z" className={SHADE} />
      <Line d="M50 88L36 96M50 88L66 95M50 88L52 97" tone="accent" width={2.6} />
      <g className="motion-safe:animate-rumble" style={{ animationDuration: '120ms' }}>
        <path d="M46 62H54L51 88H49Z" className={LIGHT} />
        <rect x="38" y="22" width="24" height="42" rx="5" className={ACCENT} />
        <path d="M54 22H57Q62 22 62 27V59Q62 64 57 64H54Z" className="fill-canvas/25" />
        <rect x="43" y="10" width="14" height="13" rx="2" className={BASE} />
        <Line d="M24 12H76" tone="light" width={7} />
      </g>
      <circle cx="26" cy="76" r="3" className={`${LIGHT} motion-safe:animate-glow`} />
      <circle cx="76" cy="72" r="2.5" className={`${LIGHT} motion-safe:animate-glow`} />
    </>
  ),
  bathrobe: () => (
    <>
      <Line d="M50 12q0-8 7-8t6 7-13 9" tone="base" width={2.8} />
      <g className="motion-safe:animate-swing" style={{ transformOrigin: '50px 14px' }}>
        <path d="M50 18L30 24Q14 30 10 66L22 70L28 48V94H72V48L78 70L90 66Q86 30 70 24Z" className={LIGHT} />
        <path d="M30 24L50 18L70 24L56 54V94H50V54Z" className={BASE} />
        <path d="M38 21L50 50L62 21L56 19L50 32L44 19Z" className={SHADE} />
        <rect x="27" y="54" width="46" height="8" rx="2" className={ACCENT} />
        <Line d="M46 62L42 80M50 62L54 78" tone="accent" width={4} />
      </g>
    </>
  ),
  cat: () => (
    <>
      <Shadow radius={46} />
      <path d="M4 82H96V92Q96 95 93 95H7Q4 95 4 92Z" className={LIGHT} />
      <path d="M4 82H96V86H4Z" className={BASE} />
      <g className="motion-safe:animate-breathe">
        <path d="M14 82Q10 48 44 46T86 74Q88 82 80 82Z" className={SHADE} />
        <path d="M58 42L60 28L70 36H80L90 28L92 44Q94 64 76 66T58 42Z" className={SHADE} />
        <Line d="M66 50q3 3 6 0M80 50q3 3 6 0" tone="dark" width={2} />
        <path d="M74 55h5l-2.5 3Z" className={ACCENT} />
        <Line d="M30 58q8-6 16-6M26 68q8-6 14-6" tone="dark" width={2.2} className="opacity-60" />
      </g>
      <g className="motion-safe:animate-swing" style={{ transformOrigin: '20px 80px' }}>
        <Line d="M20 80Q2 78 6 62" tone="shade" width={7} />
      </g>
      <circle cx="46" cy="89" r="3" className={ACCENT} />
      <Line d="M49 89H62M58 89V92" tone="accent" width={2.2} />
    </>
  ),
  cloche: () => (
    <>
      <Shadow radius={44} />
      <Steam x={42} y={22} />
      <circle cx="50" cy="28" r="5" className={ACCENT} />
      <path d="M12 76A38 44 0 0 1 88 76Z" className={LIGHT} />
      <path d="M66 38A38 44 0 0 1 88 76H74Q76 52 66 38Z" className={BASE} />
      <Line d="M24 64q3-14 14-20" tone="light" width={4} className="opacity-80" />
      <path d="M2 78H98Q96 88 84 88H16Q4 88 2 78Z" className={SHADE} />
    </>
  ),
};
