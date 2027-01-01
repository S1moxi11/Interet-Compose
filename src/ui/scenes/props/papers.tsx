import type { CSSProperties, ReactNode } from 'react';
import { ACCENT, BASE, DARK, LIGHT, Line, SHADE, Shadow, Sheet, Sparkle, TextLines, type Drawing } from '../kit';

// Papiers : lettres, contrats, factures, livres.

/** Enveloppe qui s'ouvre et laisse sortir `children`. */
const Envelope = ({ children }: { children: ReactNode }) => (
  <>
    <Shadow radius={38} />
    <path d="M13 50L50 20L87 50Z" className={`${SHADE} pivot-bottom animate-unfold`} />
    <path d="M13 50H87V90H13Z" className={SHADE} />
    <g className="animate-emerge" style={{ '--from': '34px' } as CSSProperties}>
      {children}
    </g>
    <path d="M13 50L50 77L87 50V90Q87 95 82 95H18Q13 95 13 90Z" className={BASE} />
    <Line d="M16 92L43 72M84 92L57 72" width={1.6} />
  </>
);

const Pen = ({ x = 0, y = 0 }: { x?: number; y?: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <g className="motion-safe:animate-hover">
      <path d="M66 74l3-11 21-31q3-3 6-1t2 6L77 68Z" className={SHADE} />
      <path d="M66 74l3-11 8 5Z" className={DARK} />
      <Line d="M86 38L93 43" tone="light" width={2.4} />
    </g>
  </g>
);

/** Carton d'invitation : seul l'emblème change. */
const Card = ({ children }: { children: ReactNode }) => (
  <>
    <Shadow radius={38} />
    <rect x="20" y="30" width="66" height="50" rx="4" transform="rotate(7 53 55)" className={SHADE} />
    <g transform="rotate(-5 48 52)">
      <rect x="14" y="16" width="62" height="74" rx="4" className={LIGHT} />
      <rect x="19" y="21" width="52" height="64" rx="2" fill="none" strokeWidth="1.3" className="stroke-prop" />
      {children}
      <rect x="29" y="57" width="32" height="4" rx="2" className={SHADE} />
      <rect x="34" y="66" width="22" height="3" rx="1.5" className={BASE} />
      <rect x="31" y="73" width="28" height="3" rx="1.5" className={BASE} />
    </g>
    <Sparkle x={86} y={20} />
  </>
);

export const PAPERS: Record<string, Drawing> = {
  letter: () => (
    <Envelope>
      <Sheet x={22} y={16} width={56} height={62}>
        <rect x="30" y="25" width="18" height="6" rx="2" className={ACCENT} />
        <TextLines x={30} y={38} widths={[38, 32, 36]} />
      </Sheet>
    </Envelope>
  ),
  banknotes: () => (
    <Envelope>
      {[-9, 0, 9].map((angle, index) => (
        <g key={angle} transform={`rotate(${angle} 50 80) translate(0 ${-index * 3})`}>
          <rect x="25" y="24" width="50" height="40" rx="3" className={index === 2 ? ACCENT : index === 1 ? LIGHT : BASE} />
          <rect x="29" y="28" width="42" height="32" rx="2" fill="none" strokeWidth="1.4" className="stroke-canvas/25" />
          <circle cx="50" cy="40" r="7" className="fill-canvas/20" />
        </g>
      ))}
    </Envelope>
  ),
  payslip: () => (
    <>
      <Shadow />
      <Sheet x={21} y={6} width={58} height={88}>
        <rect x="29" y="15" width="20" height="7" rx="2" className={SHADE} />
        <TextLines x={29} y={32} widths={[24, 20, 26, 18]} />
        <TextLines x={61} y={32} widths={[10, 10, 10, 10]} className={BASE} />
        <g className="pivot-bottom animate-grow">
          <rect x="27" y="70" width="46" height="15" rx="4" className={ACCENT} />
          <rect x="33" y="76" width="16" height="3.5" rx="1.7" className="fill-canvas/55" />
          <rect x="57" y="76" width="10" height="3.5" rx="1.7" className="fill-canvas/55" />
        </g>
      </Sheet>
    </>
  ),
  contract: () => (
    <>
      <Shadow x={46} />
      <Sheet x={18} y={6} width={58} height={88}>
        <rect x="26" y="16" width="26" height="5" rx="2" className={SHADE} />
        <TextLines x={26} y={30} widths={[42, 38, 42, 30]} className={BASE} />
        <Line d="M26 82H66" tone="base" width={1.5} />
        <Line d="M29 76q5-14 8-1t8-3t7 3t9-2" tone="accent" width={2.6} isDrawn />
      </Sheet>
      <Pen />
    </>
  ),
  invoice: () => (
    <>
      <Shadow />
      <path d="M22 10Q22 6 26 6H74Q78 6 78 10V94l-7-5-7 5-7-5-7 5-7-5-7 5-7-5-7 5Z" className={LIGHT} />
      <circle cx="34" cy="20" r="6.5" className={SHADE} />
      <TextLines x={47} y={15} widths={[22, 14]} gap={7} className={BASE} />
      <TextLines x={29} y={36} widths={[20, 26, 16]} gap={9} />
      <TextLines x={61} y={36} widths={[10, 10, 10]} gap={9} className={BASE} />
      <rect x="28" y="66" width="44" height="13" rx="3.5" className={`${ACCENT} motion-safe:animate-glow`} />
    </>
  ),
  'ghost-invoice': () => (
    <>
      <Shadow radius={24} />
      <g className="motion-safe:animate-hover">
        <path d="M24 88V30Q24 6 50 6T76 30V88l-7-7-6 7-7-7-6 7-6-7-7 7-6-7Z" className={`${LIGHT} opacity-90`} />
        <circle cx="41" cy="28" r="4" className={DARK} />
        <circle cx="59" cy="28" r="4" className={DARK} />
        <TextLines x={35} y={44} widths={[30, 22]} className={BASE} />
        <rect x="35" y="62" width="30" height="9" rx="3" className={`${ACCENT} motion-safe:animate-glow`} />
      </g>
    </>
  ),
  quotes: () => (
    <>
      <Shadow radius={42} />
      <Sheet x={7} y={34} width={38} height={60}>
        <TextLines x={13} y={48} widths={[20, 24, 18]} className={BASE} />
        <rect x="13" y="78" width="18" height="8" rx="2.5" className={SHADE} />
      </Sheet>
      <Sheet x={51} y={10} width={42} height={84}>
        <TextLines x={58} y={26} widths={[22, 28, 24]} className={BASE} />
        <rect x="58" y="52" width="28" height="34" rx="3" className={`${ACCENT} pivot-bottom animate-grow`} />
      </Sheet>
    </>
  ),
  receipt: () => (
    <>
      <Shadow radius={26} />
      <g className="pivot-top animate-unfold" style={{ animationDuration: '900ms' }}>
        <path d="M31 2H69V95l-6-5-6.5 5-6.5-5-6.5 5-6.5-5-6 5Z" className={LIGHT} />
        <TextLines x={37} y={10} widths={[15, 12, 16, 10, 14, 12, 16, 11]} gap={7.5} />
        <TextLines x={57} y={10} widths={[6, 6, 6, 6, 6, 6, 6, 6]} gap={7.5} className={BASE} />
        <rect x="36" y="72" width="28" height="9" rx="2.5" className={ACCENT} />
      </g>
    </>
  ),
  newspaper: () => (
    <>
      <Shadow radius={38} />
      <g transform="rotate(-5 50 52)">
        <path d="M80 22H88V88Q88 93 83 93H22V88H80Z" className={SHADE} />
        <rect x="14" y="10" width="68" height="80" rx="3" className={LIGHT} />
        <rect x="21" y="17" width="54" height="8" rx="2" className={DARK} />
        <rect x="21" y="31" width="30" height="28" rx="2" className={BASE} />
        <circle cx="36" cy="41" r="5" className={ACCENT} />
        <path d="M26 59a10 11 0 0 1 20 0Z" className={ACCENT} />
        <TextLines x={56} y={32} widths={[19, 19, 14, 19]} gap={7} className={BASE} />
        <TextLines x={21} y={66} widths={[54, 48, 54]} gap={7} className={BASE} />
      </g>
    </>
  ),
  book: () => (
    <>
      <Shadow radius={32} />
      <path d="M30 12H74Q80 12 80 18V88Q80 94 74 94H30Z" className={LIGHT} />
      <path d="M22 17Q22 12 27 12H35V94H27Q22 94 22 89Z" className={SHADE} />
      <rect x="44" y="26" width="26" height="5" rx="2" className={DARK} />
      <rect x="44" y="35" width="16" height="4" rx="2" className={BASE} />
      <circle cx="57" cy="64" r="11" className={BASE} />
      <path d="M46 68q11-10 22 0a11 11 0 0 1-22 0Z" className={SHADE} />
      <path d="M66 12V8H74V34l-4-4-4 4Z" className={ACCENT} />
      <Sparkle x={88} y={16} />
    </>
  ),
  manuscript: () => (
    <>
      <Shadow x={46} radius={40} />
      {[0, 1, 2, 3].map((index) => (
        <rect key={index} x={index % 2 === 0 ? 10 : 13} y={91 - index * 5} width="68" height="4" rx="1" className={index % 2 === 0 ? BASE : LIGHT} />
      ))}
      <Sheet x={17} y={6} width={56} height={66}>
        <TextLines x={25} y={18} widths={[38, 34, 40, 36, 20]} className={BASE} />
        <Line d="M38 61q6-8 9 0t11-2" tone="accent" width={2.6} isDrawn />
      </Sheet>
      <Pen y={-4} />
    </>
  ),
  diploma: () => (
    <>
      <Shadow radius={36} />
      <g transform="rotate(-6 50 50)">
        <rect x="14" y="22" width="72" height="54" rx="3" className={LIGHT} />
        <rect x="8" y="18" width="10" height="62" rx="5" className={BASE} />
        <rect x="82" y="18" width="10" height="62" rx="5" className={BASE} />
        <rect x="34" y="32" width="32" height="5" rx="2" className={SHADE} />
        <TextLines x={28} y={44} widths={[44, 30]} className={BASE} />
        <path d="M60 66l-5 24 9-5 9 5-5-24Z" className={ACCENT} />
        <circle cx="64" cy="64" r="10" className={ACCENT} />
        <circle cx="64" cy="64" r="5.5" className="fill-canvas/25" />
      </g>
    </>
  ),
  'graduation-cap': () => (
    <>
      <Shadow radius={34} />
      <g className="motion-safe:animate-hover">
        <path d="M26 46V70Q50 86 74 70V46Z" className={SHADE} />
        <path d="M50 18L96 38L50 58L4 38Z" className={LIGHT} />
        <path d="M50 58L4 38V42L50 62L96 42V38Z" className={BASE} />
        <g className="motion-safe:animate-swing" style={{ transformOrigin: '84px 44px' }}>
          <Line d="M50 38L84 44V66" tone="accent" width={2.4} />
          <path d="M80 64h8l2 14h-12Z" className={ACCENT} />
        </g>
      </g>
    </>
  ),
  invitation: () => (
    <Card>
      <path d="M45.5 27l3.7 7.6 8.3 1.2-6 5.9 1.4 8.3-7.4-3.9-7.4 3.9 1.4-8.3-6-5.9 8.3-1.2Z" className={ACCENT} />
    </Card>
  ),
  'birth-card': () => (
    <Card>
      <path d="M45.5 51C36 44 32 40 32 34.5a6.8 6.8 0 0 1 13.5-1.7a6.8 6.8 0 0 1 13.5 1.7C59 40 55 44 45.5 51Z" className={ACCENT} />
      <circle cx="39" cy="35" r="2.2" className={`${LIGHT} opacity-70`} />
    </Card>
  ),
  tickets: () => (
    <>
      <Shadow radius={36} />
      {[10, -10].map((angle, index) => (
        <g key={angle} transform={`rotate(${angle} 50 56) translate(0 ${index * -8})`}>
          <path d="M10 38H90V50a6 6 0 0 0 0 12V74H10V62a6 6 0 0 0 0-12Z" className={index === 0 ? SHADE : LIGHT} />
          {index === 1 && (
            <>
              <Line d="M66 42V70" tone="base" width={1.6} strokeDasharray="2 4" />
              <TextLines x={20} y={47} widths={[34, 26, 30]} className={BASE} />
              <path d="M78 48l2.5 5.5 6 .6-4.5 4 1.4 6-5.4-3.2-5.4 3.2 1.4-6-4.5-4 6-.6Z" className={`${ACCENT} motion-safe:animate-glow`} />
            </>
          )}
        </g>
      ))}
    </>
  ),
  notebook: () => (
    <>
      <Shadow x={48} />
      <rect x="20" y="12" width="56" height="82" rx="5" className={LIGHT} />
      {[0, 1, 2, 3, 4].map((index) => (
        <rect key={index} x={27 + index * 10} y="6" width="3" height="12" rx="1.5" className={SHADE} />
      ))}
      <Line d="M29 34h30M29 46h36M29 58h22" tone="accent" width={2.6} isDrawn />
      <Line d="M29 70h34M29 82h26" tone="base" width={2} />
      <Pen y={-6} />
    </>
  ),
  guestbook: () => (
    <>
      <Shadow radius={44} />
      <path d="M50 34Q30 22 6 28V86Q30 80 50 92Q70 80 94 86V28Q70 22 50 34Z" className={SHADE} />
      <path d="M50 30Q32 19 9 24V81Q32 76 50 87Z" className={LIGHT} />
      <path d="M50 30Q68 19 91 24V81Q68 76 50 87Z" className={BASE} />
      <Line d="M17 38q12-2 24 4M17 48q12-2 24 4M17 58q12-2 20 3" tone="base" width={2.2} />
      <Line d="M58 60q4-16 9-4t8-5t9 1" tone="accent" width={2.8} isDrawn />
      <Line d="M59 42q12-6 24-4" width={2} />
    </>
  ),
  photo: () => (
    <>
      <Shadow radius={32} />
      <rect x="17" y="8" width="66" height="86" rx="4" className={SHADE} />
      <rect x="23" y="14" width="54" height="74" rx="2" className={LIGHT} />
      <path d="M23 88V74q8-14 20-12q12-6 34 10V88Z" className={BASE} />
      <circle cx="42" cy="44" r="10" className={SHADE} />
      <circle cx="61" cy="52" r="7.5" className={BASE} />
      <path d="M26 88q0-28 16-28t16 28Z" className={SHADE} />
      <path d="M50 88q0-24 11-24t12 24Z" className={BASE} />
      <path d="M68 24q-4-6-8-2t8 10q12-6 8-10t-8 2Z" className={`${ACCENT} pivot motion-safe:animate-beat`} />
    </>
  ),
};
