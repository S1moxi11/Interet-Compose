import { useState, type ReactNode } from 'react';
import { getAutoInvestQuote, isAutoInvestBlocked } from '../core/autoInvest';
import { requireById } from '../core/common';
import { chooseLifeGoal, getLifeGoal, hasReachedGoal } from '../core/engine';
import { calculateMonthlyTax } from '../core/finance';
import { GAME_DATA } from '../core/gameData';
import { getHotelContext } from '../core/hotelGroup';
import { getProgress, getUnlockProgress, MAX_LEVEL } from '../core/unlocks';
import { getMonthlyExpenses, getPlayerMetrics } from '../core/wealth';
import { getMonthlySalary } from '../core/work';
import { useGameStore } from '../store/gameStore';
import type {
  CheckingAsset,
  GameState,
  MonthlyReport,
  MonthlySnapshot,
  UnlockLevel,
} from '../types';
import { describeAutoInvest, describeBlock, getTargetName } from './autoInvestText';
import { getNetWorthPoints } from './chart';
import { BudgetCard, CARD, nonZero } from './components/BudgetCard';
import { Button } from './components/Button';
import { HistoryChart } from './components/Chart';
import { DrawerRow } from './components/DrawerRow';
import { MonthNews } from './components/MonthNews';
import { Notice } from './components/Notice';
import { OptionList } from './components/OptionList';
import { Requirements } from './components/Requirements';
import { SituationCard } from './components/SituationCard';
import {
  formatEuros,
  formatGameDate,
  formatOfGameDate,
  formatPercent,
  formatShortEuros,
  formatSignedShortEuros,
} from './format';
import { BankNotice } from './hotels/BankNotice';
import { listUnlockedNames } from './journalText';
import { ProfileCard } from './profile/ProfileCard';
import type { ProfileTab } from './profile/ProfileDrawer';

const checkingAccount = GAME_DATA.assets.find(
  (asset): asset is CheckingAsset => asset.kind === 'checking',
)!;

interface DashboardProps {
  game: GameState;
  history: MonthlySnapshot[];
  onOpenHotels: () => void;
  onOpenProfile: (tab: ProfileTab) => void;
  onOpenAutoInvest: () => void;
}

export function Dashboard({
  game,
  history,
  onOpenHotels,
  onOpenProfile,
  onOpenAutoInvest,
}: DashboardProps) {
  const { hotelGroup, market, autoInvest } = game;
  const autoInvestRow = (
    <DrawerRow
      title="Placement automatique"
      {...describeAutoInvest(game)}
      onOpen={onOpenAutoInvest}
    />
  );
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
          {isBuyingSecurities(game) &&
            ' Et chaque mois, ton placement automatique achète plus de parts pour la même somme.'}
        </Notice>
      )}
      {game.lastReport?.failedBusinesses.map((business) => (
        <Notice key={business.id} title="Ton entreprise a fermé" tone="bad">
          Les clients n’ont pas suivi. Tu perds les {formatEuros(business.costBasis)} investis au
          départ, et ton moral en prend un coup.{' '}
          {business.formerWorkStatus
            ? 'Tu cherches un poste dans ton ancien métier\u00a0: compte quelques mois avec des revenus réduits.'
            : 'Rien ne t’empêche de retenter ta chance.'}
        </Notice>
      ))}
      {autoInvest && isAutoInvestBlocked(game) && (
        <Notice
          title="Placement automatique en pause"
          tone="neutral"
          action={<Button onClick={onOpenAutoInvest}>Choisir la suite</Button>}
        >
          {describeBlock(autoInvest, game)}&nbsp;: ton argent reste sur ton compte courant.
        </Notice>
      )}
      <MonthNews game={game} onOpenAutoInvest={onOpenAutoInvest} />
      {game.lastReport ? (
        <MonthSummary game={game} report={game.lastReport} footer={autoInvestRow} />
      ) : (
        <StartingBudget game={game} footer={autoInvestRow} />
      )}
      {game.unlockedLevel < MAX_LEVEL && <NextLevel game={game} />}
      <ProfileCard game={game} onOpenProfile={onOpenProfile} />
      <SituationCard game={game} />
      <LifeGoalCard game={game} />
    </div>
  );
}

/** Vrai si le placement automatique va acheter des titres à la fin du mois. */
const isBuyingSecurities = (game: GameState): boolean =>
  game.autoInvest !== null &&
  requireById(GAME_DATA.assets, game.autoInvest.assetId).kind === 'security' &&
  getAutoInvestQuote(game, game.autoInvest).amount > 0;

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

interface MonthSummaryProps {
  game: GameState;
  report: MonthlyReport;
  footer: ReactNode;
}

function MonthSummary({ game, report, footer }: MonthSummaryProps) {
  const groupReport = game.hotelGroup?.lastReport;
  const { autoInvested } = report;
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
      title={`Bilan ${formatOfGameDate(game.month)}`}
      net={report.netCashFlow}
      netLabel="sur ton compte courant"
      income={income}
      spending={spending}
      footnote={[
        report.savingsInterest > 0 &&
          `Ton livret a aussi rapporté ${formatEurosOrLess(report.savingsInterest)} d’intérêts.`,
        groupReport &&
          `Ton groupe hôtelier tient ses propres comptes\u00a0: ${formatSignedShortEuros(groupReport.netCashFlow)} ce mois-ci.`,
        autoInvested &&
          `${formatShortEuros(autoInvested.amount)} placés automatiquement\u00a0: ${getTargetName(autoInvested)}.`,
      ]
        .filter(Boolean)
        .join(' ')}
      footer={footer}
    />
  );
}

const formatEurosOrLess = (amount: number): string =>
  amount < 1 ? 'moins de 1\u00a0€' : formatEuros(amount);

/** Avant le premier mois, montre ce que le joueur doit s'attendre à gagner et à dépenser. */
function StartingBudget({ game, footer }: { game: GameState; footer: ReactNode }) {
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
      footer={footer}
    />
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
