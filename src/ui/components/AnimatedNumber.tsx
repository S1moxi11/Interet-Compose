import { useEffect, useRef, useState } from 'react';
import { easeTo } from '../animation';

const DURATION_MS = 800;

interface AnimatedNumberProps {
  value: number;
  format: (value: number) => string;
  /** Teinte brièvement le nombre en vert s'il monte, en rouge s'il baisse. */
  hasTint?: boolean;
}

/** Nombre qui défile jusqu'à sa nouvelle valeur. */
export function AnimatedNumber({ value, format, hasTint = false }: AnimatedNumberProps) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);

  useEffect(() => {
    const from = shownRef.current;
    if (from === value) {
      return;
    }
    const isInstant = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let startTime: number | null = null;
    let frame = 0;
    const step = (time: number) => {
      startTime ??= time;
      const progress = isInstant ? 1 : (time - startTime) / DURATION_MS;
      shownRef.current = easeTo(from, value, progress);
      setShown(shownRef.current);
      if (progress < 1) {
        frame = requestAnimationFrame(step);
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  const tint = !hasTint || shown === value ? '' : value > shown ? 'text-gain' : 'text-loss';
  return (
    <>
      <span aria-hidden="true" className={`tabular-nums transition-colors duration-500 ${tint}`}>
        {format(shown)}
      </span>
      {/* Les lecteurs d'écran n'entendent que la valeur finale. */}
      <span className="sr-only">{format(value)}</span>
    </>
  );
}
