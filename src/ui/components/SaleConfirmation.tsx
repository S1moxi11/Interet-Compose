import { useState } from 'react';
import type { ActionResult } from '../../types';
import { formatCents } from '../format';
import { Button } from './Button';

interface SaleConfirmationProps {
  cash: number;
  /** Vente simulée par le moteur, sans rien vendre. */
  preview: ActionResult;
  /** Ce qui est retiré du prix de vente. */
  deductions: string;
  /** Explication affichée quand la vente est impossible. */
  refusal?: string;
  keepLabel: string;
  onConfirm: () => void;
}

/** Bouton de vente en deux temps, avec le montant net reçu. */
export function SaleConfirmation({
  cash,
  preview,
  deductions,
  refusal,
  keepLabel,
  onConfirm,
}: SaleConfirmationProps) {
  const [isConfirming, setIsConfirming] = useState(false);
  if (!isConfirming) {
    return (
      <Button className="mt-4" onClick={() => setIsConfirming(true)}>
        Vendre
      </Button>
    );
  }
  return (
    <div className="mt-4 animate-rise space-y-3 text-sm">
      <p>
        {preview.ok
          ? `Après ${deductions}, la vente ${describeProceeds(preview.state.cash - cash)}.`
          : refusal}
      </p>
      <div className="flex flex-wrap gap-2">
        {preview.ok && (
          <Button variant="danger" onClick={onConfirm}>
            Confirmer la vente
          </Button>
        )}
        <Button onClick={() => setIsConfirming(false)}>{keepLabel}</Button>
      </div>
    </div>
  );
}

const describeProceeds = (amount: number): string =>
  amount >= 0 ? `te rapporterait ${formatCents(amount)}` : `te coûterait ${formatCents(-amount)}`;
