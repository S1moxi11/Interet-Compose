interface PillTabsProps<T> {
  label: string;
  options: { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
  className?: string;
}

/** Rangée d'onglets discrets : seule la pastille de l'onglet choisi se voit. */
export function PillTabs<T extends string | number>({
  label,
  options,
  selected,
  onSelect,
  className = '',
}: PillTabsProps<T>) {
  return (
    <div role="group" aria-label={label} className={`flex gap-1 ${className}`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === selected}
          onClick={() => onSelect(option.value)}
          className={`min-h-11 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors ${option.value === selected ? 'bg-raised text-ink' : 'text-ink-soft hover:text-ink'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
