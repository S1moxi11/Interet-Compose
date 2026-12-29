interface SliderProps {
  /** Nom lu par les lecteurs d'écran, avec la valeur en toutes lettres. */
  label: string;
  valueText: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** Appelé quand le joueur relâche le curseur. */
  onCommit?: () => void;
}

/** Curseur natif : il se règle au doigt, à la souris et au clavier. */
export function Slider({ label, valueText, onChange, onCommit, ...range }: SliderProps) {
  return (
    <input
      type="range"
      aria-label={label}
      aria-valuetext={valueText}
      {...range}
      onChange={(event) => onChange(Number(event.target.value))}
      onPointerUp={onCommit}
      onPointerCancel={onCommit}
      onKeyUp={onCommit}
      onBlur={onCommit}
      className="slider"
    />
  );
}
