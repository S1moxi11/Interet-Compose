import type { SVGProps } from 'react';

/** Le chien du joueur, de face. Son poil prend les gris du jeu. */
export function Dog(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 112 112" aria-hidden="true" {...props}>
      <path d="M22 112c0-20 12-30 34-30s34 10 34 30z" className="fill-ink-soft" />
      <path d="M44 112c0-14 4-22 12-22s12 8 12 22z" className="fill-ink" />
      <path d="M56 22c18 0 28 12 28 30 0 20-12 34-28 34S28 72 28 52c0-18 10-30 28-30z" className="fill-ink-soft" />
      <path d="M56 24c6 0 8 12 8 24 6 4 9 10 9 17 0 12-8 20-17 20s-17-8-17-20c0-7 3-13 9-17 0-12 2-24 8-24z" className="fill-ink" />
      <path d="M31 28c-12-4-19 6-18 24 1 12 6 20 11 19 6-1 6-14 7-22 1-9 4-14 0-21zM81 28c12-4 19 6 18 24-1 12-6 20-11 19-6-1-6-14-7-22-1-9-4-14 0-21z" className="fill-line" />
      <g className="motion-safe:animate-blink" style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
        <circle cx="43" cy="50" r="3.6" className="fill-canvas" />
        <circle cx="69" cy="50" r="3.6" className="fill-canvas" />
      </g>
      <path d="M49 62c0-3 14-3 14 0s-4 7-7 7-7-4-7-7z" className="fill-canvas" />
      <path d="M56 69v5m0 0q-4 5-9 2m9-2q4 5 9 2" className="stroke-canvas" fill="none" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
