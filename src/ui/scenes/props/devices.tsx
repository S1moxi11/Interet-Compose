import type { CSSProperties, ReactNode } from 'react';
import { ACCENT, BASE, DARK, LIGHT, Line, SHADE, Shadow, TextLines, type Drawing } from '../kit';

// Écrans, appareils et machines.

const Phone = ({ children, isRinging = false }: { children: ReactNode; isRinging?: boolean }) => (
  <>
    <Shadow radius={24} />
    <g className={isRinging ? 'pivot motion-safe:animate-shiver' : undefined}>
      <rect x="27" y="3" width="46" height="91" rx="10" className={LIGHT} />
      <rect x="30.5" y="6.5" width="39" height="84" rx="7" className={DARK} />
      <rect x="44" y="10" width="12" height="3" rx="1.5" className={SHADE} />
      {children}
    </g>
  </>
);

const Laptop = ({ children }: { children?: ReactNode }) => (
  <>
    <Shadow y={92} radius={46} />
    <rect x="12" y="16" width="76" height="60" rx="6" className={LIGHT} />
    <rect x="16" y="20" width="68" height="52" rx="3" className={DARK} />
    {children}
    <path d="M2 78H98L94 87Q93 90 89 90H11Q7 90 6 87Z" className={BASE} />
    <rect x="41" y="78" width="18" height="3.5" rx="1.7" className={SHADE} />
  </>
);

const HEART = 'M50 62q-19-12-19-24a10 10 0 0 1 19-5a10 10 0 0 1 19 5q0 12-19 24Z';

const Lock = () => (
  <>
    <Line d="M43 46V39a7 7 0 0 1 14 0V46" tone="accent" width={3.5} />
    <rect x="37" y="45" width="26" height="19" rx="4" className={`${ACCENT} motion-safe:animate-glow`} />
  </>
);

export const DEVICES: Record<string, Drawing> = {
  phone: () => (
    <Phone>
      {Array.from({ length: 12 }, (_, index) => (
        <rect key={index} x={35.5 + (index % 3) * 10.5} y={22 + Math.floor(index / 3) * 12} width="8" height="8" rx="2.4" className={index === 4 ? `${ACCENT} motion-safe:animate-glow` : index % 4 === 1 ? BASE : SHADE} />
      ))}
      <rect x="35" y="76" width="30" height="10" rx="4" className={SHADE} />
    </Phone>
  ),
  'phone-message': () => (
    <>
      <Phone isRinging>
        <TextLines x={36} y={58} widths={[20, 26, 16]} />
      </Phone>
      <g className="animate-place" style={{ animationDelay: '620ms' }}>
        <path d="M34 20Q34 14 40 14H88Q94 14 94 20V38Q94 44 88 44H48l-9 8v-8Q34 44 34 38Z" className={LIGHT} />
        <TextLines x={42} y={22} widths={[42, 30]} gap={9} />
        <circle cx="93" cy="15" r="6.5" className={ACCENT} />
      </g>
    </>
  ),
  'phone-call': () => (
    <>
      <Phone isRinging>
        <circle cx="50" cy="36" r="17" className={`${ACCENT} opacity-25 motion-safe:animate-glow`} />
        <circle cx="50" cy="36" r="11" className={BASE} />
        <circle cx="50" cy="33" r="4" className={DARK} />
        <path d="M42 43.5a8 8 0 0 1 16 0Z" className={DARK} />
        <circle cx="41" cy="74" r="6.5" className={SHADE} />
        <circle cx="59" cy="74" r="6.5" className={ACCENT} />
      </Phone>
      <Line d="M18 34q-7 14 0 28M9 28q-10 20 0 40M82 34q7 14 0 28M91 28q10 20 0 40" tone="light" width={2.6} className="motion-safe:animate-glow" />
    </>
  ),
  'phone-heart': () => (
    <Phone>
      <rect x="35" y="19" width="30" height="42" rx="4" className={SHADE} />
      <circle cx="50" cy="34" r="7" className={BASE} />
      <path d="M37 61q0-17 13-17t13 17Z" className={BASE} />
      <g transform="translate(24 47) scale(.52)">
        <path d={HEART} className={`${ACCENT} pivot motion-safe:animate-beat`} />
      </g>
      <Line d="M37 72l7 7m0-7l-7 7" tone="shade" width={2.6} />
    </Phone>
  ),
  'phone-chart': () => (
    <Phone>
      <TextLines x={36} y={19} widths={[16, 24]} gap={6} />
      <Line d="M36 66Q50 64 55 52T64 34" tone="accent" width={3} isDrawn />
      <circle cx="64" cy="34" r="3.6" className={`${ACCENT} motion-safe:animate-glow`} />
      <rect x="36" y="74" width="28" height="10" rx="5" className={ACCENT} />
    </Phone>
  ),
  laptop: () => (
    <Laptop>
      <TextLines x={23} y={28} widths={[22, 38, 30, 14]} gap={9} />
      <rect x="40" y="54" width="2.5" height="7" className={`${ACCENT} motion-safe:animate-glow`} style={{ animationDuration: '700ms' }} />
    </Laptop>
  ),
  'laptop-chart': () => (
    <Laptop>
      {[14, 22, 34, 26, 18].map((height, index) => (
        <rect key={index} x={24 + index * 11} y={64 - height} width="8" height={height} rx="2" className={`${index === 2 ? ACCENT : SHADE} pivot-bottom animate-grow`} style={{ animationDelay: `${300 + index * 90}ms` }} />
      ))}
      <path d="M50 26l-4-5h8Z" className={LIGHT} />
    </Laptop>
  ),
  'laptop-table': () => (
    <Laptop>
      {Array.from({ length: 20 }, (_, index) => (
        <rect key={index} x={20 + (index % 5) * 12.2} y={25 + Math.floor(index / 5) * 10} width="10.8" height="8.2" rx="1" className={index === 12 ? `${ACCENT} motion-safe:animate-glow` : index < 5 ? BASE : SHADE} />
      ))}
      <TextLines x={20} y={67} widths={[14]} className={BASE} />
      <rect x="37" y="67" width="10" height="3" rx="1.5" className={SHADE} />
      <rect x="50" y="67" width="10" height="3" rx="1.5" className={SHADE} />
    </Laptop>
  ),
  'laptop-update': () => (
    <Laptop>
      <g className="motion-safe:animate-turn" style={{ transformOrigin: '50px 41px', animationDuration: '4s' }}>
        <Line d="M38.5 38a12 12 0 0 1 22-3M61.5 44a12 12 0 0 1-22 3" tone="light" width={3} />
        <path d="M62 27v9h-9ZM38 55v-9h9Z" className={LIGHT} />
      </g>
      <rect x="28" y="60" width="44" height="4" rx="2" className={SHADE} />
      <rect x="28" y="60" width="30" height="4" rx="2" className={ACCENT} />
    </Laptop>
  ),
  'laptop-locked': () => (
    <Laptop>
      <g transform="translate(0 -4)">
        <Lock />
      </g>
      <rect x="24" y="64" width="52" height="3.5" rx="1.7" className={`${ACCENT} opacity-60`} />
    </Laptop>
  ),
  copies: () => (
    <>
      {[0, 1].map((index) => (
        <g key={index} transform={index === 0 ? 'translate(-3 6) scale(.62)' : 'translate(41 34) scale(.62)'}>
          <Laptop>
            <circle cx="34" cy="36" r="8" className={index === 0 ? BASE : ACCENT} />
            <TextLines x={48} y={30} widths={[28, 22]} />
            <TextLines x={26} y={50} widths={[48, 40]} />
          </Laptop>
        </g>
      ))}
      <Line d="M68 14q16 0 17 16m-6-5l6 6 6-6" tone="light" width={2.6} />
    </>
  ),
  video: () => (
    <>
      <Shadow radius={40} />
      <rect x="3" y="14" width="94" height="68" rx="8" className={LIGHT} />
      <rect x="7" y="18" width="86" height="60" rx="5" className={DARK} />
      <path d="M22 66q2-14 14-15h26q12 1 16 15Z" className={SHADE} />
      <circle cx="33" cy="66" r="6" className={BASE} />
      <circle cx="67" cy="66" r="6" className={BASE} />
      <circle cx="50" cy="42" r="14" className={`${ACCENT} motion-safe:animate-glow`} />
      <path d="M46 35L57 42L46 49Z" className={DARK} />
      <rect x="13" y="72" width="74" height="2.5" rx="1.2" className={SHADE} />
      <rect x="13" y="72" width="24" height="2.5" rx="1.2" className={ACCENT} />
      <path d="M40 82H60L64 94H36Z" className={BASE} />
    </>
  ),
  printer: () => (
    <>
      <Shadow radius={42} />
      <rect x="28" y="8" width="44" height="34" rx="3" className={LIGHT} />
      <path d="M10 46Q10 38 18 38H82Q90 38 90 46V74Q90 80 84 80H16Q10 80 10 74Z" className={BASE} />
      <path d="M10 46Q10 38 18 38H82Q90 38 90 46V50H10Z" className={LIGHT} />
      <circle cx="80" cy="57" r="3" className={`${ACCENT} motion-safe:animate-glow`} />
      <rect x="20" y="62" width="60" height="6" rx="2" className={DARK} />
      <g className="animate-emerge" style={{ '--from': '-26px' } as CSSProperties}>
        <path d="M26 65H74V94H26Z" className={LIGHT} />
        <TextLines x={33} y={72} widths={[22, 30]} />
        <rect x="33" y="87" width="14" height="4" rx="2" className={ACCENT} />
      </g>
    </>
  ),
  camera: () => (
    <>
      <Shadow radius={38} />
      <path d="M36 26L41 17H59L64 26Z" className={SHADE} />
      <rect x="8" y="26" width="84" height="66" rx="9" className={LIGHT} />
      <path d="M8 46H92V72H8Z" className={BASE} />
      <circle cx="50" cy="60" r="23" className={SHADE} />
      <circle cx="50" cy="60" r="16" className={DARK} />
      <circle cx="50" cy="60" r="8" className={SHADE} />
      <circle cx="44" cy="54" r="3.5" className={LIGHT} />
      <circle cx="79" cy="36" r="5" className={`${ACCENT} motion-safe:animate-glow`} style={{ animationDuration: '900ms' }} />
    </>
  ),
  clapper: () => (
    <>
      <Shadow radius={40} />
      <rect x="8" y="42" width="84" height="52" rx="5" className={DARK} />
      <rect x="8.7" y="42.7" width="82.6" height="50.6" rx="4.5" fill="none" strokeWidth="1.4" className="stroke-prop" />
      <path d="M8 36H92V46H8Z" className={LIGHT} />
      <path d="M20 36h12l-8 10H12ZM44 36h12l-8 10H36ZM68 36h12l-8 10H60Z" className={DARK} />
      <g className="pivot motion-safe:animate-shiver" style={{ transformOrigin: 'left bottom' }}>
        <g transform="rotate(-14 10 34)">
          <path d="M8 24H92V34H8Z" className={LIGHT} />
          <path d="M20 24h12l8 10H28ZM44 24h12l8 10H52ZM68 24h12l8 10H76Z" className={DARK} />
        </g>
      </g>
      <TextLines x={18} y={56} widths={[30, 22, 34]} gap={10} className={BASE} />
      <circle cx="76" cy="66" r="7" className={`${ACCENT} motion-safe:animate-glow`} />
    </>
  ),
  microphone: () => (
    <>
      <Shadow x={46} radius={24} />
      <path d="M30 92H62L58 86H34Z" className={SHADE} />
      <rect x="44" y="52" width="4" height="36" className={SHADE} />
      <g transform="rotate(24 46 46)">
        <path d="M39 38H53L50 78H42Z" className={BASE} />
        <circle cx="46" cy="28" r="15" className={LIGHT} />
        <Line d="M33 22H59M31 29H61M34 36H58M40 15V41M46 13V43M52 15V41" tone="base" width={1.2} />
        <rect x="37" y="38" width="18" height="5" rx="2" className={ACCENT} />
      </g>
      <g className="motion-safe:animate-hover">
        <Line d="M80 34V16l10-3v17" tone="accent" width={2.8} />
        <ellipse cx="77" cy="35" rx="4.5" ry="3.5" className={ACCENT} />
        <ellipse cx="87" cy="31" rx="4.5" ry="3.5" className={ACCENT} />
      </g>
    </>
  ),
  vinyl: () => (
    <>
      <Shadow radius={42} />
      <g className="motion-safe:animate-turn" style={{ transformOrigin: '63px 54px', animationDuration: '5s' }}>
        <circle cx="63" cy="54" r="34" className="fill-canvas" />
        <circle cx="63" cy="54" r="27" fill="none" strokeWidth="1.2" className="stroke-prop-shade" />
        <circle cx="63" cy="54" r="20" fill="none" strokeWidth="1.2" className="stroke-prop-shade" />
        <circle cx="63" cy="54" r="11" className={ACCENT} />
        <path d="M63 20a34 34 0 0 1 17 5L69 45a11 11 0 0 0-6-2Z" className="fill-ink/18" />
        <circle cx="63" cy="54" r="2" className={DARK} />
      </g>
      <rect x="4" y="22" width="54" height="68" rx="3" className={LIGHT} />
      <circle cx="31" cy="48" r="13" className={BASE} />
      <TextLines x={14} y={72} widths={[34, 22]} />
    </>
  ),
  bulb: () => (
    <>
      <circle cx="50" cy="42" r="40" className={`${ACCENT} opacity-15 motion-safe:animate-glow`} />
      <path d="M50 10a30 30 0 0 1 17 54q-4 4-4 10H37q0-6-4-10A30 30 0 0 1 50 10Z" className={LIGHT} />
      <Line d="M42 72V50l8 8 8-8V72" tone="accent" width={2.8} className="motion-safe:animate-glow" />
      <rect x="37" y="76" width="26" height="6" rx="2" className={BASE} />
      <rect x="37" y="83" width="26" height="6" rx="2" className={SHADE} />
      <path d="M42 90H58L54 95H46Z" className={SHADE} />
    </>
  ),
  'laptop-cat': () => (
    <>
      <Laptop>
        <g className="pivot-bottom motion-safe:animate-breathe">
          <path d="M26 66Q23 45 46 44T73 60Q74 66 69 66Z" className={BASE} />
          <path d="M51 42L52.5 31L60 37H67L74.5 31L76 43Q77 57 64 58T51 42Z" className={LIGHT} />
          <Line d="M56.5 46.5q2.3 2.3 4.6 0M66.5 46.5q2.3 2.3 4.6 0" tone="dark" width={1.8} />
          <path d="M62 50.5h4l-2 2.5Z" className={ACCENT} />
        </g>
        <Line d="M29 64Q18 62 23 50" tone="base" width={5} />
        <Line d="M30 33h6.5l-6.5 7.5h6.5M41 25h4.6l-4.6 5.3h4.6" tone="accent" width={2} className="motion-safe:animate-glow" />
      </Laptop>
    </>
  ),
};
