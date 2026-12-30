import type { HotelContext } from '../../core/hotel';
import { getGroupDebt, getGroupPayments, getMaxDebtShare } from '../../core/hotelGroup';
import type { HotelGroup } from '../../types';
import { CARD } from '../components/BudgetCard';
import { Label } from '../components/Explain';
import { Meter } from '../components/Meter';
import { Row } from '../components/Row';
import { formatShortEuros, formatWholePercent } from '../format';
import { describeDebt, RATE_SHOCK } from './hotelText';

/** Poids de la dette, limite de la banque, et effets d'une récession ou d'une hausse des taux. */
export function GroupDebt({ group, context }: { group: HotelGroup; context: HotelContext }) {
  const debt = getGroupDebt(group);
  if (debt === 0) {
    return null;
  }
  const limit = getMaxDebtShare(context);
  const { share, text, isRisky } = describeDebt(group, context);
  const stressed = { ...context, marketRate: context.marketRate + RATE_SHOCK };
  return (
    <section className={CARD}>
      <h2 className="text-sm text-ink-soft">
        <Label text="Dette du groupe, trésorerie déduite" term="leverage" />
      </h2>
      <p className="mt-1.5 text-3xl font-semibold tracking-tight tabular-nums">
        {formatWholePercent(share)}{' '}
        <span className="text-sm font-normal tracking-normal text-ink-soft">
          de la valeur de tes hôtels
        </span>
      </p>
      <div className="mt-5 mb-2.5">
        <Meter
          label="Dette du groupe"
          ratio={share / limit}
          valueText={`${formatWholePercent(share)}, pour une limite de ${formatWholePercent(limit)}`}
          tone={isRisky ? 'bad' : 'default'}
        />
      </div>
      <p className={`text-sm text-pretty ${isRisky ? 'font-medium text-loss' : 'text-ink-soft'}`}>
        {text}
      </p>
      <dl className="mt-5 space-y-1.5 border-t border-line pt-5 text-sm">
        <Row label="Crédits à rembourser" value={formatShortEuros(debt)} />
        <Row
          label="Mensualités"
          value={formatShortEuros(getGroupPayments(group, context))}
          isStrong
        />
        <Row
          label={`Si les taux montent de ${RATE_SHOCK * 100} points`}
          term="variable-rate"
          value={formatShortEuros(getGroupPayments(group, stressed))}
        />
      </dl>
    </section>
  );
}
