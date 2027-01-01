import { useId, type ReactNode } from 'react';
import { Label, type Term } from './Explain';

interface OptionContent {
  name: string;
  description?: string;
  /** Ce que change ce choix, à droite. */
  aside?: ReactNode;
}

interface OptionListProps<T> {
  legend: string;
  /** Notion à expliquer à côté de la question. */
  term?: Term;
  options: (OptionContent & { value: T })[];
  selected: T;
  onSelect: (value: T) => void;
}

/** Choix expliqués, un par ligne. Celui en cours a un contour clair. */
export function OptionList<T extends string>({
  legend,
  term,
  options,
  selected,
  onSelect,
}: OptionListProps<T>) {
  const groupName = useId();
  return (
    <fieldset>
      <legend className="mb-3 font-medium">
        <Label text={legend} term={term} />
      </legend>
      <div className="space-y-2">
        {options.map(({ value, ...content }) => (
          <OptionCard
            key={value}
            type="radio"
            groupName={groupName}
            isChecked={value === selected}
            onChange={() => onSelect(value)}
            {...content}
          />
        ))}
      </div>
    </fieldset>
  );
}

interface OptionCardProps extends OptionContent {
  type: 'radio' | 'checkbox';
  groupName?: string;
  isChecked: boolean;
  onChange: () => void;
}

/** Une ligne à cocher, seule (radio) ou avec d'autres (checkbox). */
export function OptionCard({
  type,
  groupName,
  isChecked,
  onChange,
  name,
  description,
  aside,
}: OptionCardProps) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl border border-line px-4 py-3 transition duration-200 ease-soft hover:border-ink-soft/60 has-checked:border-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
      <input
        type={type}
        name={groupName}
        checked={isChecked}
        onChange={onChange}
        className="sr-only"
      />
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{name}</span>
        {description && (
          <span className="mt-0.5 block text-sm text-pretty text-ink-soft">{description}</span>
        )}
      </span>
      {aside && <span className="shrink-0 text-right text-sm tabular-nums">{aside}</span>}
    </label>
  );
}
