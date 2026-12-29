import type { HotelContext } from '../../core/hotel';
import type { HotelGroup } from '../../types';
import { Button } from '../components/Button';
import { Notice } from '../components/Notice';
import { describeBankWarning } from './hotelText';

interface BankNoticeProps {
  group: HotelGroup;
  context: HotelContext;
  /** Ailleurs que dans l'onglet « Hôtels » : ouvre cet onglet, où le joueur peut réagir. */
  onOpenHotels?: () => void;
}

/** Découvert ou dette trop lourde : la banque prévient avant de vendre un hôtel. */
export function BankNotice({ group, context, onOpenHotels }: BankNoticeProps) {
  const warning = describeBankWarning(group, context);
  return (
    warning && (
      <Notice
        title={warning.title}
        tone="bad"
        action={onOpenHotels && <Button onClick={onOpenHotels}>Voir tes hôtels</Button>}
      >
        {warning.text}
      </Notice>
    )
  );
}
