import { useId, useState, type FormEvent, type ReactNode } from 'react';
import type { ActionError } from '../../types';
import { floorToCents, formatCents, parseAmount } from '../format';
import { ERROR_MESSAGES } from '../messages';
import { Button } from './Button';

interface AmountFormProps {
  label: string;
  submitLabel: string;
  /** Montant maximum exact, sans arrondi. */
  max: number;
  maxLabel: string;
  /** Renvoie null si l'action a réussi. */
  onSubmit: (amount: number) => ActionError | null;
  /** Détail calculé à partir du montant saisi (frais, impôt…). */
  renderDetail?: (amount: number) => ReactNode;
}

const SHORTCUTS = [
  { label: '25 %', share: 0.25 },
  { label: '50 %', share: 0.5 },
  { label: 'Tout', share: 1 },
];

export function AmountForm({
  label,
  submitLabel,
  max,
  maxLabel,
  onSubmit,
  renderDetail,
}: AmountFormProps) {
  const inputId = useId();
  const [text, setText] = useState('');
  // « Tout » garde le montant exact : le champ n'en montre que l'arrondi au centime.
  const [useMax, setUseMax] = useState(false);
  const [error, setError] = useState<ActionError | null>(null);
  const amount = useMax ? max : parseAmount(text);

  const fill = (share: number) => {
    setText(floorToCents(max * share).toLocaleString('fr-FR', { useGrouping: false }));
    setUseMax(share === 1);
    setError(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(onSubmit(amount));
  };

  return (
    <form onSubmit={submit} className="mt-5 animate-rise border-t border-line pt-5">
      <label htmlFor={inputId} className="font-medium">
        {label}
      </label>
      <p className="text-sm text-ink-soft">
        {maxLabel} : <span className="tabular-nums">{formatCents(floorToCents(max))}</span>
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <div className="relative min-w-36 flex-1">
          <input
            id={inputId}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setUseMax(false);
              setError(null);
            }}
            aria-invalid={error !== null}
            className="min-h-11 w-full rounded-full border border-line bg-canvas py-2 pr-10 pl-5 text-lg tabular-nums placeholder:text-ink-soft"
          />
          <span className="pointer-events-none absolute top-1/2 right-5 -translate-y-1/2 text-ink-soft">
            €
          </span>
        </div>
        <div className="flex gap-2">
          {SHORTCUTS.map((shortcut) => (
            <Button
              key={shortcut.label}
              className="px-4 text-sm"
              disabled={max < 0.01}
              onClick={() => fill(shortcut.share)}
            >
              {shortcut.label}
            </Button>
          ))}
        </div>
      </div>

      {renderDetail && amount > 0 && amount <= max && (
        <div className="mt-3 text-sm">{renderDetail(amount)}</div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-loss">
          {ERROR_MESSAGES[error]}
        </p>
      )}
      <Button type="submit" variant="primary" className="mt-4 w-full">
        {submitLabel}
      </Button>
    </form>
  );
}
