import { useState, type ComponentProps } from 'react';
import { AmountForm } from './AmountForm';
import { Button } from './Button';

type Side = ComponentProps<typeof AmountForm> & { tabLabel: string; isDisabled?: boolean };

/** Un ou deux boutons (acheter / vendre, verser / retirer) qui ouvrent chacun leur formulaire. */
export function TradePanel({ assetName, sides }: { assetName: string; sides: Side[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const open = openIndex === null ? null : sides[openIndex];

  return (
    <>
      <div className={`mt-6 grid gap-2 ${sides.length > 1 ? 'grid-cols-2' : ''}`}>
        {sides.map((side, index) => (
          <Button
            key={side.tabLabel}
            variant={openIndex === index ? 'selected' : 'outline'}
            disabled={side.isDisabled && openIndex !== index}
            aria-expanded={openIndex === index}
            aria-label={`${side.tabLabel}, ${assetName}`}
            onClick={() => setOpenIndex(openIndex === index ? null : index)}
          >
            {side.tabLabel}
          </Button>
        ))}
      </div>
      {open && (
        <AmountForm
          key={openIndex}
          {...open}
          onSubmit={(amount) => {
            const error = open.onSubmit(amount);
            if (!error) {
              setOpenIndex(null);
            }
            return error;
          }}
        />
      )}
    </>
  );
}
