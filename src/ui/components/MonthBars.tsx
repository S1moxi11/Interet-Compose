import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatMonthName, formatShortMonthName } from '../format';

interface MonthBarsProps {
  /** Ce que montrent les barres, pour les lecteurs d'écran. */
  label: string;
  /** De janvier à décembre, entre 0 et 1. */
  values: number[];
  /** Mois à montrer au repos, de 0 à 11. */
  currentMonth: number;
  /** Détail d'un mois, affiché au-dessus des barres. */
  describe: (calendarMonth: number) => string;
}

/** Une année en douze barres. Le mois visé, ou le mois en cours, est mis en avant. */
export function MonthBars({ label, values, currentMonth, describe }: MonthBarsProps) {
  const [pointed, setPointed] = useState<number | null>(null);
  const shown = pointed ?? currentMonth;
  const lastIndex = values.length - 1;

  const pointAt = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - left) / width) * values.length);
    setPointed(Math.min(lastIndex, Math.max(0, index)));
  };
  const moveWithKeyboard = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step) {
      event.preventDefault();
      setPointed((current) => Math.min(lastIndex, Math.max(0, (current ?? shown) + step)));
    }
  };

  return (
    <div>
      <p className="flex justify-between gap-3 text-sm">
        <span className="font-medium first-letter:uppercase">{formatMonthName(shown)}</span>
        <span className="text-right text-ink-soft tabular-nums">{describe(shown)}</span>
      </p>
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={lastIndex}
        aria-valuenow={shown}
        aria-valuetext={`${formatMonthName(shown)} : ${describe(shown)}`}
        onPointerMove={pointAt}
        onPointerDown={pointAt}
        onPointerLeave={() => setPointed(null)}
        onPointerCancel={() => setPointed(null)}
        onKeyDown={moveWithKeyboard}
        onBlur={() => setPointed(null)}
        className="mt-3 flex h-20 cursor-crosshair touch-pan-y rounded-lg"
      >
        {values.map((value, month) => (
          <span key={month} className="flex h-full flex-1 items-end px-0.5 sm:px-1">
            <span
              className={`w-full rounded-t-sm transition-[height,background-color] duration-500 ease-soft ${month === shown ? 'bg-ink' : 'bg-ink-soft/35'}`}
              style={{ height: `${Math.max(2, Math.min(1, value) * 100)}%` }}
            />
          </span>
        ))}
      </div>
      <p aria-hidden="true" className="mt-1.5 flex text-center text-xs text-ink-soft">
        {values.map((_, month) => (
          <span key={month} className={`flex-1 uppercase ${month === shown ? 'text-ink' : ''}`}>
            {formatShortMonthName(month).charAt(0)}
          </span>
        ))}
      </p>
    </div>
  );
}
