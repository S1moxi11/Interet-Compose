import {
  ACCENT,
  BASE,
  DARK,
  LIGHT,
  Line,
  SHADE,
  Shadow,
  Sheet,
  Sparkle,
  TextLines,
  type Drawing,
} from '../kit';

// Le travail : dossiers, badges, projets, entreprises.

const Parcel = ({ x, y, size, className = BASE }: { x: number; y: number; size: number; className?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${size / 40})`}>
    <rect width="40" height="36" rx="3" className={className} />
    <path d="M28 0H37Q40 0 40 3V33Q40 36 37 36H28Z" className="fill-canvas/18" />
    <rect x="16" width="8" height="36" className="fill-canvas/22" />
    <rect x="5" y="24" width="13" height="8" rx="1.5" className="fill-ink/50" />
  </g>
);

const LAUREL_LEAVES = [0, 1, 2, 3, 4];

/** Deux branches de laurier autour d'un objet. */
export const Laurels = () =>
  [1, -1].map((side) => (
    <g key={side} transform={`translate(50 52) scale(${side} 1)`}>
      <Line d="M8 40Q42 34 40 -14" tone="accent" width={2.6} />
      {LAUREL_LEAVES.map((index) => {
        const angle = 74 - index * 27;
        const x = Math.cos((angle * Math.PI) / 180) * 39;
        const y = Math.sin((angle * Math.PI) / 180) * 41 - 2;
        return (
          <ellipse key={index} cx={x} cy={y} rx="9" ry="4" transform={`rotate(${angle - 62} ${x} ${y})`} className={ACCENT} />
        );
      })}
    </g>
  ));

export const WORK: Record<string, Drawing> = {
  folders: () => (
    <>
      <Shadow radius={40} />
      <g className="pivot-bottom motion-safe:animate-swing" style={{ animationDuration: '3.4s' }}>
        {[0, 4, -3, 5, -2, 2, -4].map((shift, index) => (
          <g key={index} transform={`translate(${shift} ${-index * 11.5})`}>
            <rect x="16" y="83" width="68" height="11" rx="2" className={index % 3 === 0 ? LIGHT : index % 3 === 1 ? BASE : SHADE} />
            <rect x="22" y="85.5" width="54" height="3" rx="1.5" className="fill-ink/45" />
            <rect x={60 - (index % 3) * 14} y="81" width="13" height="6" rx="1.5" className={index === 5 ? ACCENT : BASE} />
          </g>
        ))}
      </g>
    </>
  ),
  chair: () => (
    <>
      <Shadow radius={32} />
      <Line d="M50 72V84M28 92L50 82L72 92M50 82V93" tone="shade" width={5} />
      {[28, 50, 72].map((x) => (
        <circle key={x} cx={x} cy="93" r="3.5" className={DARK} />
      ))}
      <Line d="M22 46V60H30M78 46V60H70" tone="shade" width={4.5} />
      <rect x="27" y="4" width="46" height="50" rx="12" className={LIGHT} />
      <path d="M61 4Q73 4 73 16V42Q73 54 61 54H58Q66 50 66 40V16Q66 8 61 4Z" className={BASE} />
      <rect x="35" y="12" width="28" height="7" rx="3.5" className={ACCENT} />
      <rect x="22" y="57" width="56" height="15" rx="7" className={BASE} />
    </>
  ),
  badge: () => (
    <g className="motion-safe:animate-swing" style={{ transformOrigin: '50px -6px' }}>
      <path d="M26 -6L47 32H53L74 -6H66L50 23L34 -6Z" className={ACCENT} />
      <rect x="45" y="29" width="10" height="10" rx="3" className={SHADE} />
      <rect x="22" y="36" width="56" height="58" rx="7" className={LIGHT} />
      <rect x="22" y="36" width="56" height="12" rx="6" className={BASE} />
      <circle cx="38" cy="63" r="8" className={SHADE} />
      <path d="M26 82q0-11 12-11t12 11Z" className={SHADE} />
      <rect x="55" y="58" width="17" height="4" rx="2" className={ACCENT} />
      <rect x="55" y="67" width="17" height="3" rx="1.5" className={BASE} />
      <rect x="55" y="74" width="11" height="3" rx="1.5" className={BASE} />
    </g>
  ),
  books: () => (
    <>
      <Shadow radius={40} />
      {[
        [10, 78, 74, 16, BASE],
        [16, 62, 66, 15, LIGHT],
        [8, 47, 70, 14, SHADE],
        [18, 33, 60, 13, ACCENT],
      ].map(([x, y, width, height, className]) => (
        <g key={y}>
          <rect x={x} y={y} width={width} height={height} rx="3" className={className as string} />
          <rect x={(x as number) + 8} y={(y as number) + 3} width={(width as number) - 8} height={(height as number) - 6} rx="1" className="fill-ink/45" />
          <rect x={(x as number) + 14} y={y} width="4" height={height} className="fill-canvas/20" />
        </g>
      ))}
      <g className="motion-safe:animate-hover">
        <circle cx="66" cy="18" r="13" className={LIGHT} />
        <Line d="M66 11V18H71" tone="dark" width={2.5} />
      </g>
    </>
  ),
  trophy: () => (
    <>
      <Shadow radius={26} />
      <g transform="translate(0 -4)">
        <Laurels />
      </g>
      <Line d="M34 22H24q0 20 16 22M66 22H76q0 20-16 22" tone="base" width={4.5} />
      <path d="M32 12H68V32Q68 54 50 56Q32 54 32 32Z" className={LIGHT} />
      <path d="M58 12H68V32Q68 54 50 56Q60 48 58 32Z" className={BASE} />
      <path d="M46 55H54V72H46ZM34 72H66L70 84H30Z" className={BASE} />
      <path d="M50 20l3.8 7.7 8.5 1.2-6.2 6 1.5 8.5L50 39.4l-7.6 4 1.5-8.5-6.2-6 8.5-1.2Z" className={ACCENT} />
      <Sparkle x={80} y={10} size={8} />
    </>
  ),
  puzzle: () => (
    <>
      <Shadow radius={42} />
      <g className="motion-safe:animate-drift" style={{ animationDuration: '2.8s' }}>
        <path d="M2 30H18a9 9 0 1 1 14 0H44V46a9 9 0 1 0 0 16V88H2Z" className={LIGHT} transform="translate(-8 0)" />
      </g>
      <path d="M58 30H98V88H58V62a9 9 0 1 1 0-16Z" className={ACCENT} />
    </>
  ),
  rocket: () => (
    <>
      <Line d="M14 88Q20 80 30 84M70 86Q82 78 90 86" tone="light" width={5} className="opacity-35 motion-safe:animate-glow" />
      <g className="motion-safe:animate-hover">
        <g transform="rotate(14 50 48)">
          <path d="M42 72Q38 88 50 98Q62 88 58 72Z" className={`${ACCENT} pivot-top motion-safe:animate-flicker`} />
          <path d="M34 48L20 66V78L36 68ZM66 48L80 66V78L64 68Z" className={SHADE} />
          <path d="M50 0Q70 20 67 72H33Q30 20 50 0Z" className={LIGHT} />
          <path d="M50 0Q70 20 67 72H56Q62 24 50 0Z" className={BASE} />
          <circle cx="50" cy="34" r="9" className={SHADE} />
          <circle cx="50" cy="34" r="6" className={DARK} />
          <rect x="33" y="62" width="34" height="5" className={ACCENT} />
        </g>
      </g>
    </>
  ),
  parcel: () => (
    <>
      <Shadow radius={40} />
      <g className="motion-safe:animate-hover">
        <path d="M10 34L50 18L90 34V76L50 94L10 76Z" className={BASE} />
        <path d="M10 34L50 18L90 34L50 51Z" className={LIGHT} />
        <path d="M90 34V76L50 94V51Z" className={SHADE} />
        <path d="M28 27L68 43V58L60 54V46L21 30Z" className={ACCENT} />
        <rect x="18" y="58" width="18" height="11" rx="2" transform="skewY(22) translate(0 -8)" className={LIGHT} />
      </g>
    </>
  ),
  parcels: () => (
    <>
      <Shadow radius={48} />
      {[
        [4, 64, 34, BASE],
        [38, 64, 34, SHADE],
        [70, 69, 28, BASE],
        [10, 36, 30, LIGHT],
        [42, 38, 28, BASE],
        [26, 12, 26, ACCENT],
      ].map(([x, y, size, className], index) => (
        <g key={index} className="animate-place" style={{ animationDelay: `${260 + index * 110}ms` }}>
          <Parcel x={x as number} y={y as number} size={size as number} className={className as string} />
        </g>
      ))}
    </>
  ),
  star: () => (
    <>
      <Shadow radius={24} />
      <g className="motion-safe:animate-hover">
        <path d="M50 8l12.5 25.5 28 4-20.3 19.8 4.8 28L50 72.1 25 85.3l4.8-28L9.5 37.5l28-4Z" className={ACCENT} />
        <path d="M50 8V72.1L25 85.3l4.8-28L9.5 37.5l28-4Z" className="fill-ink/25" />
      </g>
      <Sparkle x={88} y={18} size={7} />
      <Sparkle x={12} y={72} size={5} />
    </>
  ),
  'warning-sign': () => (
    <>
      <ellipse cx="50" cy="93" rx="48" ry="6" className="fill-ink/40" />
      <Line d="M20 92H44M58 95H80" tone="light" width={2} className="opacity-70" />
      <path d="M44 6Q50 -2 56 6L95 74Q99 84 89 85H11Q1 84 5 74Z" className={ACCENT} />
      <path d="M47 17Q50 12 53 17L84 71Q86 76 81 76H19Q14 76 16 71Z" className={LIGHT} />
      <circle cx="58" cy="35" r="5.5" className={DARK} />
      <Line d="M52 44L42 54L54 62M44 52L32 46M52 44L66 50M54 62L42 68M42 54L30 64" tone="dark" width={5} />
    </>
  ),
  billboard: () => (
    <>
      <Shadow radius={34} />
      <path d="M28 66h7V96h-7ZM65 66h7V96h-7Z" className={SHADE} />
      <rect x="2" y="14" width="96" height="56" rx="5" className={LIGHT} />
      <rect x="7" y="19" width="86" height="46" rx="2.5" className={DARK} />
      <path d="M20 54q0-9 9-10l8-8h20l10 8q12 1 12 10Z" className={BASE} />
      <circle cx="33" cy="55" r="5" className={LIGHT} />
      <circle cx="66" cy="55" r="5" className={LIGHT} />
      <rect x="64" y="24" width="24" height="10" rx="5" className={`${ACCENT} motion-safe:animate-glow`} />
      <Line d="M22 14V4M50 14V4M78 14V4" tone="shade" width={2.5} />
      <Line d="M18 4H26M46 4H54M74 4H82" tone="light" width={4} />
    </>
  ),
  shoebox: () => (
    <>
      <Shadow radius={44} />
      <g className="pivot-bottom motion-safe:animate-swing" style={{ animationDuration: '5.2s' }}>
        <path d="M27 62L19 22L35 19L43 62Z" className={LIGHT} />
        <path d="M44 62V8H60V62Z" className={LIGHT} />
        <path d="M61 62L69 24L85 28L77 62Z" className={BASE} />
        <Line d="M25 30l7-1.4M26.6 38l7-1.4M28 46l7-1.4M48.5 17H55.5M48.5 25H55.5M48.5 33H53M72 35l7 1.8M70 43l7 1.8" width={2} />
      </g>
      <path d="M8 56H92L88 91Q87 95 83 95H17Q13 95 12 91Z" className={BASE} />
      <path d="M4 52H96V61Q96 64 93 64H7Q4 64 4 61Z" className={LIGHT} />
      <rect x="56" y="70" width="26" height="17" rx="2.5" className={LIGHT} />
      <Line d="M61 74v5h5M66 74v9.5M71 74h5.5v4.7H71v4.8h5.5" tone="accent" width={2} />
    </>
  ),
  stamp: () => (
    <>
      <Shadow radius={44} />
      <Sheet x={6} y={12} width={62} height={82}>
        <TextLines x={14} y={26} widths={[34, 44, 38]} />
        <g transform="translate(17 66) rotate(-12)">
          <Line d="M-5 -8H45V15H-5Z" tone="accent" width={2.4} />
          <Line d="M2 8V0H7Q10 2.3 7 4.6H2M13 8L17 0L21 8M14.5 5.4H19.5M24 0L28 4.2L32 0M28 4.2V8M40 0H35V8H40M35 4H39M37 -2.5L39.5 -4.5" tone="accent" width={2} />
        </g>
      </Sheet>
      <g className="motion-safe:animate-hover">
        <circle cx="80" cy="38" r="10" className={SHADE} />
        <path d="M76 46H84L86 66H74Z" className={BASE} />
        <rect x="63" y="65" width="34" height="12" rx="3" className={LIGHT} />
        <rect x="66" y="77" width="28" height="5" rx="1.5" className={ACCENT} />
      </g>
    </>
  ),
  till: () => (
    <>
      <Shadow radius={46} />
      <rect x="47" y="24" width="6" height="20" className={SHADE} />
      <rect x="28" y="6" width="44" height="21" rx="4" className={BASE} />
      <rect x="32" y="10" width="36" height="13" rx="2" className={DARK} />
      <Line d="M43 13.5V19.5M50 13.5V19.5M57 13.5V19.5" tone="accent" width={2.6} className="motion-safe:animate-glow" />
      <path d="M22 40H78L90 74H10Z" className={LIGHT} />
      <path d="M66 40H78L90 74H72Z" className={BASE} />
      {[0, 1, 2].map((row) =>
        [0, 1, 2, 3].map((column) => (
          <rect key={`${row}-${column}`} x={26 - row * 2.4 + column * (10 + row * 1.2)} y={46 + row * 8.5} width="7.5" height="5" rx="1.5" className={SHADE} />
        )),
      )}
      <path d="M4 74H96V91Q96 95 92 95H8Q4 95 4 91Z" className={BASE} />
      <rect x="12" y="79" width="76" height="12" rx="3" className={DARK} />
      <g className="animate-place">
        {[16, 34, 52].map((x) => (
          <rect key={x} x={x} y="81.5" width="16" height="7" rx="1.5" className={ACCENT} />
        ))}
        <circle cx="74" cy="85" r="3" className={BASE} />
        <circle cx="81.5" cy="85" r="3" className={LIGHT} />
      </g>
    </>
  ),
};
