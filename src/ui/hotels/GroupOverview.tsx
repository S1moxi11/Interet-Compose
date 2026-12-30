import { calculateDividendTax } from '../../core/finance';
import { contributeToGroup, withdrawFromGroup } from '../../core/hotelActions';
import type { HotelContext } from '../../core/hotel';
import {
  getAverageRating,
  getGroupHistory,
  getOpenedHotels,
  getTaxProvision,
  splitWithdrawal,
} from '../../core/hotelGroup';
import { useGameStore } from '../../store/gameStore';
import type { GameState, HotelGroup, HotelGroupReport } from '../../types';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { Facts } from '../components/AssetCard';
import { BudgetCard, CARD, nonZero } from '../components/BudgetCard';
import { HistoryChart } from '../components/Chart';
import { MonthNews } from '../components/MonthNews';
import { Notice } from '../components/Notice';
import { TradePanel } from '../components/TradePanel';
import {
  formatOfGameDate,
  formatRating,
  formatShortEuros,
  formatSignedShortEuros,
  formatWholePercent,
} from '../format';
import { BankNotice } from './BankNotice';
import { describeFinishedWorks } from './hotelText';

interface GroupProps {
  game: GameState;
  group: HotelGroup;
  context: HotelContext;
}

/** Valeur du groupe et son évolution. */
export function GroupValue({ game, group, context }: GroupProps) {
  const points = getGroupHistory(group, game.month, context.priceLevel, context.data);
  const value = points[points.length - 1].value;
  return (
    <section className="mb-2">
      <h2 className="text-sm text-ink-soft">{group.name}</h2>
      <p
        className={`mt-1 mb-4 text-4xl font-semibold tracking-[-0.03em] whitespace-nowrap ${value < 0 ? 'text-loss' : ''}`}
      >
        <AnimatedNumber value={value} format={formatShortEuros} hasTint />
      </p>
      <HistoryChart
        label="Courbe de la valeur du groupe"
        points={points}
        formatValue={formatShortEuros}
        formatChange={formatSignedShortEuros}
        heightClass="h-36 lg:h-48"
      />
    </section>
  );
}

/** Ce qui demande l'attention du joueur, puis les nouvelles du mois. */
export function GroupNews({ game, group, context }: GroupProps) {
  const finished = (group.lastReport?.finishedProjects ?? []).flatMap(({ hotelId, work }) => {
    const hotel = group.hotels.find(({ id }) => id === hotelId);
    // Une ouverture ou une nouvelle étoile est déjà racontée par le journal.
    return hotel && work.kind !== 'construction' && work.kind !== 'upgrade'
      ? [{ hotel, work }]
      : [];
  });
  const works = finished.length > 0 && describeFinishedWorks(finished);
  return (
    <>
      <BankNotice group={group} context={context} />
      <MonthNews game={game} />
      {works && (
        <Notice title={works.title} tone="good">
          {works.text}
        </Notice>
      )}
    </>
  );
}

/** Trésorerie, dettes et réputation, avec les mouvements d'argent entre le joueur et son groupe. */
export function Treasury({ game, group, context }: GroupProps) {
  const act = useGameStore((store) => store.act);
  const tax = getTaxProvision(group, context.priceLevel);
  const openedHotels = getOpenedHotels(group);
  return (
    <section className={CARD}>
      <h2 className="text-sm text-ink-soft">Trésorerie du groupe</h2>
      <p
        className={`mt-1.5 text-3xl font-semibold tracking-tight ${group.cash < 0 ? 'text-loss' : ''}`}
      >
        <AnimatedNumber value={group.cash} format={formatShortEuros} hasTint />
      </p>
      <Facts
        items={[
          { label: 'Impôt de décembre', value: formatShortEuros(tax) },
          { label: 'Tes apports', value: formatShortEuros(group.shareholderLoan) },
          ...(openedHotels.length > 0
            ? [
                { label: 'Note moyenne', value: formatRating(getAverageRating(openedHotels)) },
                { label: 'Notoriété', value: formatWholePercent(context.brand) },
              ]
            : []),
        ]}
      />
      <TradePanel
        assetName={group.name}
        sides={[
          {
            tabLabel: 'Apporter',
            label: 'Montant à apporter',
            submitLabel: 'Apporter au groupe',
            max: Math.max(0, game.cash),
            maxLabel: 'Disponible sur ton compte',
            isDisabled: game.cash < 0.01,
            onSubmit: (amount) => act((state) => contributeToGroup(state, amount)),
          },
          {
            tabLabel: 'Retirer',
            label: 'Montant à retirer',
            submitLabel: 'Verser sur mon compte',
            max: Math.max(0, group.cash),
            maxLabel: 'Disponible dans le groupe',
            isDisabled: group.cash < 0.01,
            onSubmit: (amount) => act((state) => withdrawFromGroup(state, amount)),
            renderDetail: (amount) => describeWithdrawal(group, amount),
          },
        ]}
      />
    </section>
  );
}

function describeWithdrawal(group: HotelGroup, amount: number): string {
  const { repaid, dividend } = splitWithdrawal(group, amount);
  if (dividend === 0) {
    return 'Tu reprends tes apports, sans impôt.';
  }
  const tax = formatShortEuros(calculateDividendTax(dividend));
  return repaid > 0
    ? `Dont ${formatShortEuros(repaid)} d’apports sans impôt. Le reste est un dividende\u00a0: ${tax} d’impôt.`
    : `C’est un dividende\u00a0: ${tax} d’impôt.`;
}

/** Entrées et sorties du groupe pour le mois écoulé. */
export function GroupMonth({ month, report }: { month: number; report: HotelGroupReport }) {
  return (
    <BudgetCard
      title={`Bilan ${formatOfGameDate(month)}`}
      net={report.netCashFlow}
      netLabel="dans la trésorerie"
      income={nonZero([
        { label: 'Chiffre d’affaires', amount: report.revenue },
        { label: 'Événements', amount: Math.max(0, report.eventCash) },
      ])}
      spending={nonZero([
        { label: 'Coûts des hôtels', amount: report.revenue - report.operatingProfit },
        { label: 'Mensualités de crédit', amount: report.loanPayments },
        { label: 'Équipe de direction', amount: report.headquartersCost },
        { label: 'Impôt sur les sociétés', amount: report.tax },
        { label: 'Agios', amount: report.overdraftFees },
        { label: 'Événements', amount: Math.max(0, -report.eventCash) },
      ])}
    />
  );
}
