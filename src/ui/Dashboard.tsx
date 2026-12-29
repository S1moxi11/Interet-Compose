import { GAME_DATA, getMonthlyExpenses, getMonthlySalary } from '../core/engine';
import { calculateMonthlyTax } from '../core/finance';
import type { CheckingAsset, GameState, MonthlyReport, UnlockLevel } from '../types';
import { Button } from './components/Button';
import { Meter } from './components/Meter';
import { UnlockConditions } from './components/UnlockConditions';
import {
  formatEuros,
  formatGameDate,
  formatPercent,
  formatSignedEuros,
} from './format';

const checkingAccount = GAME_DATA.assets.find(
  (asset): asset is CheckingAsset => asset.kind === 'checking',
)!;

interface DashboardProps {
  game: GameState;
  onNextMonth: () => void;
  onOpenEvent: () => void;
}

export function Dashboard({ game, onNextMonth, onOpenEvent }: DashboardProps) {
  const isEventPending = game.pendingEventId !== null;

  return (
    <div className="flex flex-col gap-4">
      {/* Sur mobile, le bouton reste au même endroit, sous le pouce, au-dessus du menu. */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 bg-linear-to-t from-canvas from-70% px-4 pt-6 pb-3 lg:static lg:bg-none lg:p-0">
        <Button
          variant="primary"
          className="min-h-14 w-full text-lg shadow-sm"
          onClick={isEventPending ? onOpenEvent : onNextMonth}
        >
          {isEventPending ? 'Répondre à l’événement' : 'Passer au mois suivant'}
        </Button>
      </div>

      {game.cash < 0 && <OverdraftWarning cash={game.cash} />}
      {game.lastReport?.failedBusinesses.map((business) => (
        <BusinessFailure key={business.id} costBasis={business.costBasis} />
      ))}
      {game.lastReport ? (
        <MonthSummary month={game.month} report={game.lastReport} />
      ) : (
        <StartingBudget game={game} />
      )}
      <Situation game={game} />
      {game.unlockedLevel < 4 && <NextGoal game={game} />}
    </div>
  );
}

function OverdraftWarning({ cash }: { cash: number }) {
  const { overdraftLimit, overdraftAnnualRate } = checkingAccount;
  const isBeyondLimit = cash < -overdraftLimit;
  return (
    <section role="status" className="rounded-2xl bg-loss-soft p-4 text-loss">
      <h2 className="font-bold">
        {isBeyondLimit ? 'Découvert autorisé dépassé' : 'Ton compte est à découvert'}
      </h2>
      <p className="mt-1 text-sm text-ink">
        La banque te facture {formatPercent(overdraftAnnualRate)} d’intérêts par an et ton moral
        baisse chaque mois. Au-delà de {formatEuros(overdraftLimit)} de découvert, tu fais faillite
        si tu n’as plus rien à vendre.
      </p>
    </section>
  );
}

function BusinessFailure({ costBasis }: { costBasis: number }) {
  return (
    <section role="status" className="rounded-2xl bg-loss-soft p-4 text-loss">
      <h2 className="font-bold">Ton entreprise a fermé</h2>
      <p className="mt-1 text-sm text-ink">
        Les clients n’ont pas suivi. Tu perds les {formatEuros(costBasis)} investis au départ, et
        ton moral en prend un coup. Rien ne t’empêche de retenter ta chance.
      </p>
    </section>
  );
}

interface Line {
  label: string;
  amount: number;
}

/** Garde les lignes utiles : une ligne à 0 n'apprend rien au joueur. */
const nonZero = (lines: Line[]): Line[] => lines.filter(({ amount }) => amount !== 0);

function MonthSummary({ month, report }: { month: number; report: MonthlyReport }) {
  const income = nonZero([
    { label: 'Salaire', amount: report.salary },
    { label: 'Loyers perçus', amount: report.rent },
    { label: 'Bénéfice de l’entreprise', amount: Math.max(0, report.businessProfit) },
    { label: 'Événements', amount: Math.max(0, report.eventCash) },
  ]);
  const spending = nonZero([
    { label: 'Dépenses de vie', amount: report.livingExpenses },
    { label: 'Impôt', amount: report.tax },
    { label: 'Mensualités de crédit', amount: report.loanPayments },
    { label: 'Charges locatives', amount: report.propertyCharges },
    { label: 'Pertes de l’entreprise', amount: Math.max(0, -report.businessProfit) },
    { label: 'Agios', amount: report.overdraftFees },
    { label: 'Événements', amount: Math.max(0, -report.eventCash) },
  ]);

  return (
    <BudgetCard
      title={`Bilan de ${formatGameDate(month)}`}
      net={report.netCashFlow}
      netLabel="sur ton compte courant"
      income={income}
      spending={spending}
      footnote={
        report.savingsInterest > 0
          ? `Ton livret a aussi rapporté ${formatEurosOrLess(report.savingsInterest)} d’intérêts.`
          : undefined
      }
    />
  );
}

const formatEurosOrLess = (amount: number): string =>
  amount < 1 ? 'moins de 1 €' : formatEuros(amount);

/** Avant le premier mois, montre ce que le joueur doit s'attendre à gagner et à dépenser. */
function StartingBudget({ game }: { game: GameState }) {
  const salary = getMonthlySalary(game);
  const expenses = getMonthlyExpenses(game);
  const tax = calculateMonthlyTax(salary, 0, game.market.priceLevel);
  return (
    <BudgetCard
      title="Ton budget de départ"
      net={salary - expenses - tax}
      netLabel="à placer chaque mois"
      income={[{ label: 'Salaire', amount: salary }]}
      spending={[
        { label: 'Dépenses de vie', amount: expenses },
        { label: 'Impôt', amount: tax },
      ]}
      footnote="Commence par mettre de côté sur ton livret : trois mois de dépenses ouvrent l’accès à la bourse."
    />
  );
}

interface BudgetCardProps {
  title: string;
  net: number;
  netLabel: string;
  income: Line[];
  spending: Line[];
  footnote?: string;
}

function BudgetCard({ title, net, netLabel, income, spending, footnote }: BudgetCardProps) {
  return (
    <section className="rounded-2xl bg-white p-5" aria-live="polite">
      <h2 className="text-sm font-medium text-ink-soft">{title}</h2>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
        <span
          className={`text-4xl font-bold tracking-tight tabular-nums ${net < 0 ? 'text-loss' : 'text-gain'}`}
        >
          {formatSignedEuros(net)}
        </span>
        <span className="text-sm text-ink-soft">{netLabel}</span>
      </p>
      <div className="mt-5 grid gap-5 sm:grid-cols-2 sm:gap-8">
        <LineList title="Revenus" lines={income} />
        <LineList title="Dépenses" lines={spending} />
      </div>
      {footnote && <p className="mt-4 border-t border-line pt-3 text-sm">{footnote}</p>}
    </section>
  );
}

function LineList({ title, lines }: { title: string; lines: Line[] }) {
  const total = lines.reduce((sum, { amount }) => sum + amount, 0);
  return (
    <div>
      <h3 className="flex justify-between border-b border-line pb-1.5 font-semibold">
        <span>{title}</span>
        <span className="tabular-nums">{formatEuros(total)}</span>
      </h3>
      <dl className="mt-1.5 space-y-1 text-sm">
        {lines.map(({ label, amount }) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="tabular-nums">{formatEuros(amount)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Situation({ game }: { game: GameState }) {
  const morale = Math.round(game.morale);
  const isLow = morale <= 35;
  return (
    <section className="rounded-2xl bg-white p-5">
      <h2 className="sr-only">Ta situation</h2>
      <div className="mb-1.5 flex justify-between text-sm">
        <span className="font-semibold">Moral</span>
        <span className="tabular-nums">{morale} sur 100</span>
      </div>
      <Meter
        label="Moral"
        ratio={morale / 100}
        valueText={`${morale} sur 100`}
        tone={isLow ? 'bad' : 'good'}
      />
      {isLow && (
        <p className="mt-2 text-sm text-loss">Ton moral est bas : l’épuisement te guette.</p>
      )}
      <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-4">
        <Fact label="Salaire" value={formatEuros(getMonthlySalary(game))} />
        <Fact label="Coût de la vie" value={formatEuros(getMonthlyExpenses(game))} />
        <Fact label="Inflation" value={`${formatPercent(game.market.annualInflation)}/an`} />
      </dl>
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function NextGoal({ game }: { game: GameState }) {
  const nextLevel = (game.unlockedLevel + 1) as UnlockLevel;
  return (
    <section className="rounded-2xl bg-white p-5">
      <h2 className="mb-3 font-semibold">Pour passer au niveau {nextLevel}</h2>
      <UnlockConditions game={game} level={nextLevel} />
    </section>
  );
}
