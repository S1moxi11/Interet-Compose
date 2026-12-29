import { Button } from './Button';

interface ChoicesProps<T> {
  legend: string;
  options: { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
}

/** Quelques options courtes, dont une seule est choisie. */
export function Choices<T extends string | number>({
  legend,
  options,
  selected,
  onSelect,
}: ChoicesProps<T>) {
  return (
    <fieldset>
      <legend className="mb-2.5 font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(({ value, label }) => (
          <Button
            key={value}
            variant={value === selected ? 'selected' : 'outline'}
            isCompact
            aria-pressed={value === selected}
            onClick={() => onSelect(value)}
          >
            {label}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}
