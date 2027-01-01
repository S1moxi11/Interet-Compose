import { GAME_DATA } from '../../core/gameData';
import { chooseLifestyle } from '../../core/lifeActions';
import { getExpenseBreakdown, getHomeLoanPayment } from '../../core/privateLife';
import { useGameStore } from '../../store/gameStore';
import type { GameState } from '../../types';
import { ExpandableRow } from '../components/AssetCard';
import { Notice } from '../components/Notice';
import { OptionList } from '../components/OptionList';
import { formatEuros, formatShortDate, formatSignedPoints } from '../format';
import { CarPanel } from './CarPanel';
import { Family } from './Family';
import { HomePanel } from './HomePanel';
import { LifeBudget } from './LifeBudget';
import { describeCar, describeHome, describeLifestyle, describeLove } from './profileText';
import { ProjectsPanel } from './ProjectsPanel';

const perMonth = (amount: number) => (
  <span className="shrink-0 text-sm tabular-nums">
    {amount > 0 ? `${formatEuros(amount)}/mois` : 'Gratuit'}
  </span>
);

interface PrivateLifePanelProps {
  game: GameState;
  onClose: () => void;
}

/** Le foyer, ce qu'il coûte, et de quoi le faire évoluer. */
export function PrivateLifePanel({ game, onClose }: PrivateLifePanelProps) {
  const costs = getExpenseBreakdown(game);
  const { privateLife, pendingEventId } = game;
  const isAway = privateLife.abroadUntil !== null;
  return (
    <>
      <Family game={game} />
      <LifeBudget game={game} />
      {(isAway || pendingEventId) && (
        <div className="mt-6">
          <Notice
            title={isAway ? 'Tu vis à l’étranger' : 'Un événement attend ta réponse'}
            tone="neutral"
          >
            {privateLife.abroadUntil !== null
              ? `Tes décisions de vie privée attendront ton retour, en ${formatShortDate(privateLife.abroadUntil)}.`
              : 'Réponds-lui d’abord\u00a0: tes grandes décisions attendront bien une minute.'}
          </Notice>
        </div>
      )}
      <div className="mt-8 divide-y divide-line rounded-3xl border border-line">
        <ExpandableRow title="Projets" subtitle={describeLove(privateLife)} aside={null}>
          <ProjectsPanel game={game} onDone={onClose} />
        </ExpandableRow>
        <ExpandableRow
          title="Logement"
          subtitle={describeHome(game)}
          aside={perMonth(costs.housing + getHomeLoanPayment(game))}
        >
          {/* Un autre logement change toutes les options : le formulaire repart de zéro. */}
          <HomePanel key={`${privateLife.home.homeId}-${privateLife.home.sinceMonth}`} game={game} />
        </ExpandableRow>
        <ExpandableRow
          title="Voiture"
          subtitle={describeCar(game)}
          aside={privateLife.car && perMonth(costs.car)}
        >
          <CarPanel game={game} />
        </ExpandableRow>
        <ExpandableRow
          title="Train de vie"
          subtitle={describeLifestyle(game)}
          aside={perMonth(costs.daily)}
        >
          <LifestylePicker game={game} dailyCost={costs.daily} />
        </ExpandableRow>
      </div>
    </>
  );
}

function LifestylePicker({ game, dailyCost }: { game: GameState; dailyCost: number }) {
  const act = useGameStore((store) => store.act);
  const { lifestyles } = GAME_DATA.privateLife;
  const { lifestyleId } = game.privateLife;
  const currentFactor = lifestyles.find(({ id }) => id === lifestyleId)?.dailyFactor ?? 1;
  return (
    <div className="mt-5">
      <OptionList
        legend="Ton quotidien"
        options={lifestyles.map(({ id, name, description, dailyFactor, morale }) => ({
          value: id,
          name,
          description,
          aside: (
            <>
              {formatEuros((dailyCost / currentFactor) * dailyFactor)}
              <span className="block text-xs text-ink-soft">moral {formatSignedPoints(morale)}</span>
            </>
          ),
        }))}
        selected={lifestyleId}
        onSelect={(id) => act((state) => chooseLifestyle(state, id))}
      />
    </div>
  );
}
