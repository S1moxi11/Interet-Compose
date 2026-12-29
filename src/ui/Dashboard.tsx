import {
  GAME_DATA,
  getLifeGoal,
  getMonthlyExpenses,
  getMonthlySalary,
  getPlayerMetrics,
} from '../core/engine';
import { calculateMonthlyTax } from '../core/finance';
import { getProgress, getUnlockProgress } from '../core/unlocks';
import type {
  CheckingAsset,
  GameState,
  MonthlyReport,
  MonthlySnapshot,
  UnlockLevel,
} from '../types';
import { getNetWorthPoints } from './chart';
import { AnimatedNumber } from './components/AnimatedNumber';
import { HistoryChart } from './components/Chart';
import { Meter } from './components/Meter';
import { Notice } from './components/Notice';
import { Requirements } from './components/Requirements';
import { formatEuros, formatGameDate, formatPercent, formatSignedEuros } from './format';
import { describeEntry } from './journalText';

const CARD = 'rounded-3xl border border-line bg-card p-5 sm:p-6';

const checkingAccount = GAME_DATA.assets.find(
  (asset): asset is CheckingAsset => asset.kind === 'checking',
)!;

interface DashboardProps {
  game: GameState;
  history: MonthlySnapshot[];
}

export function Dashboard({ game, history }: DashboardProps) {
  return (
    <div className="flex flex-col gap-4">
      <section className="mb-2">
        <h2 className="sr-only">Évolution du patrimoine net</h2>
        <HistoryChart
          label="Courbe du patrimoine net"
          points={getNetWorthPoints(history)}
          formatValue={formatEuros}
          formatChange={formatSignedEuros}
          heightClass="h-44 lg:h-56"
        />
      </section>

      {game.cash < 0 && <OverdraftNotice cash={game.cash} />}
      {game.market.phase === 'crash' && (
        <Notice title="Krach en bourse" tone="bad">
          Les marchés chutent brutalement. Tant que tu ne vends pas, la perte n’est pas définitive&nbsp;:
          un placement diversifié finit en général par remonter, parfois après plusieurs années.
        </Notice>
      )}
      {game.lastReport?.failedBusinesses.map((business) => (
        <Notice key={business.id} title="Ton entreprise a fermé" tone="bad">
          Les clients n’ont pas suivi. Tu perds les {formatEuros(business.costBasis)} investis au
          départ, et ton moral en prend un coup. Rien ne t’empêche de retenter ta chance.
        </Notice>
      ))}
      <MonthHighlights game={game} />
      {game.lastReport ? (
        <MonthSummary month={game.month} report={game.lastReport} />
      ) : (
        <StartingBudget game={game} />
      )}
      <Situation game={game} />
      {game.unlockedLevel < 4 && <NextLevel game={game} />}
      <LifeGoalCard game={game} />
    </div>
  );
}

/** Moments du journal arrivés ce mois-ci sans que le joueur les ait lus ailleurs. */
function MonthHighlights({ game }: { game: GameState }) {
  return game.journal
    .filter(
      ({ month, kind }) =>
        month === game.month &&
        (kind === 'consequence' || kind === 'level-up' || kind === 'goal-reached'),
    )
    .map((entry, index) => {
      const { title, detail, tone } = describeEntry(entry, game.player);
      return (
        <Notice key={`${entry.month}-${index}`} title={title} tone={tone}>
          {detail}
        </Notice>
      );
    });
}

function OverdraftNotice({ cash }: { cash: number }) {
  const { overdraftLimit, overdraftAnnualRate } = checkingAccount;
  const isBeyondLimit = cash < -overdraftLimit;
  return (
    <Notice
      title={isBeyondLimit ? 'Découvert autorisé dépassé' : 'Ton compte est à découvert'}
      tone="bad"
    >
      La banque te facture {formatPercent(overdraftAnnualRate)} d’intérêts par an et ton moral
      baisse chaque mois. Au-delà de {formatEuros(overdraftLimit)} de découvert, tu fais faillite si
      tu n’as plus rien à vendre.
    </Notice>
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
    { label: 'Revenus du travail', amount: report.salary },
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
      netLabel={
        game.workStatus === 'freelance' ? 'à placer par mois, en moyenne' : 'à placer chaque mois'
      }
      income={[{ label: 'Revenus du travail', amount: salary }]}
      spending={[
        { label: 'Dépenses de vie', amount: expenses },
        { label: 'Impôt', amount: tax },
      ]}
      footnote={'Commence par mettre de côté sur ton livret\u00a0: trois mois de dépenses ouvrent l’accès à la bourse.'}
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
    <section className={CARD} aria-live="polite">
      <h2 className="text-sm text-ink-soft">{title}</h2>
      <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
        <span
          className={`text-3xl font-semibold tracking-tight ${net < 0 ? 'text-loss' : 'text-gain'}`}
        >
          <AnimatedNumber value={net} format={formatSignedEuros} />
        </span>
        <span className="text-sm text-ink-soft">{netLabel}</span>
      </p>
      <div className="mt-6 grid gap-6 sm:grid-cols-2 sm:gap-8">
        <LineList title="Revenus" lines={income} />
        <LineList title="Dépenses" lines={spending} />
      </div>
      {footnote && (
        <p className="mt-5 border-t border-line pt-4 text-sm text-pretty text-ink-soft">{footnote}</p>
      )}
    </section>
  );
}

function LineList({ title, lines }: { title: string; lines: Line[] }) {
  const total = lines.reduce((sum, { amount }) => sum + amount, 0);
  return (
    <div>
      <h3 className="flex justify-between border-b border-line pb-2 font-medium">
        <span>{title}</span>
        <span className="tabular-nums">{formatEuros(total)}</span>
      </h3>
      <dl className="mt-2.5 space-y-1.5 text-sm">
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
    <section className={CARD}>
      <h2 className="sr-only">Ta situation</h2>
      <div className="mb-2.5 flex justify-between text-sm">
        <span className="font-medium">Moral</span>
        <span className="tabular-nums">{morale} sur 100</span>
      </div>
      <Meter
        label="Moral"
        ratio={morale / 100}
        valueText={`${morale} sur 100`}
        tone={isLow ? 'bad' : 'default'}
      />
      {isLow && (
        <p className="mt-2 text-sm text-loss">Ton moral est bas : l’épuisement te guette.</p>
      )}
      <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-5">
        <Fact
          label={game.workStatus === 'freelance' ? 'Revenu moyen' : 'Revenu mensuel'}
          value={formatEuros(getMonthlySalary(game))}
        />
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
      <dd className="mt-0.5 font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function NextLevel({ game }: { game: GameState }) {
  const nextLevel = (game.unlockedLevel + 1) as UnlockLevel;
  return (
    <section className={CARD}>
      <h2 className="mb-4 font-medium">Pour passer au niveau {nextLevel}</h2>
      <Requirements items={getUnlockProgress(nextLevel, getPlayerMetrics(game))} />
    </section>
  );
}

/** Objectif de vie choisi à la création du personnage. */
function LifeGoalCard({ game }: { game: GameState }) {
  const goal = getLifeGoal(game.player);
  if (!goal) {
    return null;
  }
  const reached = game.journal.find(({ kind }) => kind === 'goal-reached');
  return (
    <section className={CARD}>
      <h2 className="text-sm text-ink-soft">Ton objectif de vie</h2>
      <p className="mt-1 mb-4 font-medium">{goal.name}</p>
      {reached ? (
        <p className="text-sm text-gain">Atteint en {formatGameDate(reached.month)}</p>
      ) : (
        <Requirements items={getProgress(goal.requirements, getPlayerMetrics(game))} />
      )}
    </section>
  );
}
