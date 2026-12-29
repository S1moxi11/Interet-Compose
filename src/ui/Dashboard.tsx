import { useState } from 'react';
import {
  chooseLifeGoal,
  GAME_DATA,
  getLifeGoal,
  getMonthlyExpenses,
  getMonthlySalary,
  getPlayerMetrics,
  hasReachedGoal,
} from '../core/engine';
import { calculateMonthlyTax } from '../core/finance';
import { getHotelContext } from '../core/hotelGroup';
import { getProgress, getUnlockProgress, MAX_LEVEL } from '../core/unlocks';
import { useGameStore } from '../store/gameStore';
import type {
  CheckingAsset,
  GameState,
  MonthlyReport,
  MonthlySnapshot,
  UnlockLevel,
} from '../types';
import { getNetWorthPoints } from './chart';
import { BudgetCard, CARD, nonZero } from './components/BudgetCard';
import { Button } from './components/Button';
import { HistoryChart } from './components/Chart';
import { Meter } from './components/Meter';
import { MonthNews } from './components/MonthNews';
import { Notice } from './components/Notice';
import { OptionList } from './components/OptionList';
import { Requirements } from './components/Requirements';
import {
  formatEuros,
  formatGameDate,
  formatPercent,
  formatShortEuros,
  formatSignedShortEuros,
} from './format';
import { BankNotice } from './hotels/BankNotice';
import { listUnlockedNames } from './journalText';

const checkingAccount = GAME_DATA.assets.find(
  (asset): asset is CheckingAsset => asset.kind === 'checking',
)!;

interface DashboardProps {
  game: GameState;
  history: MonthlySnapshot[];
  onOpenHotels: () => void;
}

export function Dashboard({ game, history, onOpenHotels }: DashboardProps) {
  const { hotelGroup, market } = game;
  return (
    <div className="flex flex-col gap-4">
      <section className="mb-2">
        <h2 className="sr-only">Évolution du patrimoine net</h2>
        <HistoryChart
          label="Courbe du patrimoine net"
          points={getNetWorthPoints(history)}
          formatValue={formatShortEuros}
          formatChange={formatSignedShortEuros}
          heightClass="h-44 lg:h-56"
        />
      </section>

      {game.cash < 0 && <OverdraftNotice cash={game.cash} />}
      {hotelGroup && (
        <BankNotice
          group={hotelGroup}
          context={getHotelContext(hotelGroup, market.priceLevel, GAME_DATA.hotels)}
          onOpenHotels={onOpenHotels}
        />
      )}
      {market.phase === 'crash' && (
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
      <MonthNews game={game} />
      {game.lastReport ? (
        <MonthSummary game={game} report={game.lastReport} />
      ) : (
        <StartingBudget game={game} />
      )}
      <Situation game={game} />
      {game.unlockedLevel < MAX_LEVEL && <NextLevel game={game} />}
      <LifeGoalCard game={game} />
    </div>
  );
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

function MonthSummary({ game, report }: { game: GameState; report: MonthlyReport }) {
  const groupReport = game.hotelGroup?.lastReport;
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
      title={`Bilan de ${formatGameDate(game.month)}`}
      net={report.netCashFlow}
      netLabel="sur ton compte courant"
      income={income}
      spending={spending}
      footnote={[
        report.savingsInterest > 0 &&
          `Ton livret a aussi rapporté ${formatEurosOrLess(report.savingsInterest)} d’intérêts.`,
        groupReport &&
          `Ton groupe hôtelier tient ses propres comptes\u00a0: ${formatSignedShortEuros(groupReport.netCashFlow)} ce mois-ci.`,
      ]
        .filter(Boolean)
        .join(' ')}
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
        <p className="mt-2 text-sm text-loss">Ton moral est bas&nbsp;: l’épuisement te guette.</p>
      )}
      <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-5">
        <Fact
          label={game.workStatus === 'freelance' ? 'Revenu moyen' : 'Revenu'}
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
      <h2 className="font-medium">Pour passer au niveau {nextLevel}</h2>
      <p className="mt-1 mb-5 text-sm text-pretty text-ink-soft">
        À la clé&nbsp;: {listUnlockedNames(nextLevel)}.
      </p>
      <Requirements items={getUnlockProgress(nextLevel, getPlayerMetrics(game))} />
    </section>
  );
}

/** Objectif de vie du personnage ; une fois atteint, il laisse la place à un autre. */
function LifeGoalCard({ game }: { game: GameState }) {
  const goal = getLifeGoal(game.player);
  if (!goal) {
    return null;
  }
  const reached = game.journal.find(
    (entry) => entry.kind === 'goal-reached' && entry.goalId === goal.id,
  );
  return (
    <section className={CARD}>
      <h2 className="text-sm text-ink-soft">Ton objectif de vie</h2>
      <p className="mt-1 mb-4 font-medium">{goal.name}</p>
      {reached ? (
        <>
          <p className="text-sm text-gain">Atteint en {formatGameDate(reached.month)}</p>
          <NextGoal key={goal.id} game={game} />
        </>
      ) : (
        <Requirements items={getProgress(goal.requirements, getPlayerMetrics(game))} />
      )}
    </section>
  );
}

/** Objectifs qui restent à atteindre. Le choix est ferme : il se confirme. */
function NextGoal({ game }: { game: GameState }) {
  const act = useGameStore((store) => store.act);
  const [isOpen, setIsOpen] = useState(false);
  const [goalId, setGoalId] = useState('');
  const goals = GAME_DATA.goals.filter(({ id }) => !hasReachedGoal(game, id));
  if (goals.length === 0) {
    return <p className="mt-2 text-sm text-ink-soft">Tu as atteint tous les objectifs du jeu.</p>;
  }
  if (!isOpen) {
    return (
      <Button className="mt-5 w-full" onClick={() => setIsOpen(true)}>
        Choisir un nouvel objectif
      </Button>
    );
  }
  return (
    <div className="mt-6 animate-rise space-y-4">
      <OptionList
        legend={'Et maintenant\u00a0?'}
        options={goals.map(({ id, name, description }) => ({ value: id, name, description }))}
        selected={goalId}
        onSelect={setGoalId}
      />
      <Button
        className="w-full"
        disabled={!goalId}
        onClick={() => act((state) => chooseLifeGoal(state, goalId))}
      >
        Viser cet objectif
      </Button>
    </div>
  );
}
