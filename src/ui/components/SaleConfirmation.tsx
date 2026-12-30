import { useState, type ReactNode } from 'react';
import { formatEuros } from '../format';
import { Button } from './Button';

interface SaleConfirmationProps {
  /** Somme nette reçue, simulée par le moteur ; null si la vente est impossible. */
  proceeds: number | null;
  /** Ce qui est retiré du prix de vente. */
  deductions: string;
  /** Explication affichée quand la vente est impossible. */
  refusal?: string;
  keepLabel: string;
  /** Pour autre chose qu'une vente simple : bouton de départ, bouton final et sujet de la phrase. */
  wording?: { open: string; confirm: string; subject: string };
  /** Autre conséquence à connaître avant de confirmer. */
  warning?: ReactNode;
  onConfirm: () => void;
}

const SALE_WORDING = { open: 'Vendre', confirm: 'Confirmer la vente', subject: 'la vente' };

/** Bouton de vente en deux temps, avec le montant net reçu. */
export function SaleConfirmation({
  proceeds,
  deductions,
  refusal,
  keepLabel,
  wording = SALE_WORDING,
  warning,
  onConfirm,
}: SaleConfirmationProps) {
  const [isConfirming, setIsConfirming] = useState(false);
  if (!isConfirming) {
    return (
      <Button className="mt-4" onClick={() => setIsConfirming(true)}>
        {wording.open}
      </Button>
    );
  }
  return (
    <div className="mt-4 animate-rise space-y-3 text-sm">
      <p>
        {proceeds === null
          ? refusal
          : `Après ${deductions}, ${wording.subject} ${describeProceeds(proceeds)}.`}
      </p>
      {proceeds !== null && warning && <p>{warning}</p>}
      <div className="flex flex-wrap gap-2">
        {proceeds !== null && (
          <Button variant="danger" onClick={onConfirm}>
            {wording.confirm}
          </Button>
        )}
        <Button onClick={() => setIsConfirming(false)}>{keepLabel}</Button>
      </div>
    </div>
  );
}

const describeProceeds = (amount: number): string =>
  amount >= 0 ? `rapporterait ${formatEuros(amount)}` : `coûterait ${formatEuros(-amount)}`;
