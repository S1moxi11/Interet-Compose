import { useState } from 'react';
import { getExpectedProfit } from '../../core/business';
import { getCareerOptions, type CareerOption } from '../../core/career';
import { requireAsset, GAME_DATA } from '../../core/gameData';
import { LOW_MORALE } from '../../core/mood';
import { getMonthlyExpenses } from '../../core/wealth';
import { getMonthlySalary } from '../../core/work';
import { useGameStore } from '../../store/gameStore';
import type { ActionError, GameState } from '../../types';
import { describeCareerGain, describeWaiting, describeWork } from '../careerText';
import { formatEuros, formatPercent, formatWholePercent } from '../format';
import { ERROR_MESSAGES } from '../messages';
import { Facts } from './AssetCard';
import { CARD } from './BudgetCard';
import { Button } from './Button';
import { Label, type Term } from './Explain';
import { Meter } from './Meter';
import { OptionList } from './OptionList';

/** Moral, revenus, coût de la vie, et de quoi faire avancer sa carrière. */
export function SituationCard({ game }: { game: GameState }) {
  const morale = Math.round(game.morale);
  const isLow = morale <= LOW_MORALE;
  const work = describeWork(game);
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
        <Fact {...describeIncome(game)} />
        <Fact label="Coût de la vie" value={formatEuros(getMonthlyExpenses(game))} />
        <Fact
          label="Inflation"
          term="inflation"
          value={`${formatPercent(game.market.annualInflation)}/an`}
        />
      </dl>
      <p className={`mt-4 text-sm text-pretty ${work.isLate ? '' : 'text-ink-soft'}`}>{work.text}</p>
      {/* Le métier change les démarches possibles : le formulaire repart de zéro avec lui. */}
      <Career key={game.workStatus} options={getCareerOptions(game)} />
    </section>
  );
}

function describeIncome(game: GameState): { label: string; value: string } {
  const [business] = game.businesses;
  if (game.workStatus === 'founder' && business) {
    const asset = requireAsset(GAME_DATA, business.assetId, 'business');
    return { label: 'Bénéfice', value: formatEuros(getExpectedProfit(business, asset)) };
  }
  return {
    label: game.workStatus === 'freelance' ? 'Revenu moyen' : 'Revenu',
    value: formatEuros(getMonthlySalary(game)),
  };
}

function Fact({ label, term, value }: { label: string; term?: Term; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-soft">
        <Label text={label} term={term} />
      </dt>
      <dd className="mt-0.5 font-medium tabular-nums">{value}</dd>
    </div>
  );
}

/** Démarches professionnelles : le joueur voit ses chances et ce qu'il risque avant d'essayer. */
function Career({ options }: { options: CareerOption[] }) {
  const pursueCareer = useGameStore((store) => store.pursueCareer);
  const [isOpen, setIsOpen] = useState(false);
  const [moveId, setMoveId] = useState('');
  const [error, setError] = useState<ActionError | null>(null);
  const available = options.filter(({ monthsLeft }) => monthsLeft === 0);
  const selected = available.find(({ move }) => move.id === moveId);
  const waiting = describeWaiting(options);

  return (
    <>
      <Button
        variant={isOpen ? 'selected' : 'outline'}
        className="mt-4 w-full"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        {isOpen ? 'Fermer' : 'Faire avancer ma carrière'}
      </Button>
      {isOpen && (
        <div className="mt-5 animate-rise">
          {available.length > 0 && (
            <OptionList
              legend={'Que veux-tu tenter\u00a0?'}
              options={available.map(({ move }) => ({
                value: move.id,
                name: move.name,
                description: move.description,
              }))}
              selected={moveId}
              onSelect={(id) => {
                setMoveId(id);
                setError(null);
              }}
            />
          )}
          {selected && (
            <Facts
              items={[
                { label: 'Si ça marche', value: describeCareerGain(selected) },
                { label: 'Chances de réussite', value: formatWholePercent(selected.chance) },
                {
                  label: 'Coût',
                  value: selected.cost > 0 ? formatEuros(selected.cost) : 'Gratuit',
                },
              ]}
            />
          )}
          {waiting && <p className="mt-4 text-sm text-pretty text-ink-soft">{waiting}</p>}
          {error && (
            <p role="alert" className="mt-4 text-sm font-medium text-loss">
              {ERROR_MESSAGES[error]}
            </p>
          )}
          {available.length > 0 && (
            <Button
              className="mt-5 w-full"
              disabled={!selected}
              onClick={() => {
                const refusal = pursueCareer(moveId);
                setError(refusal);
                if (!refusal) {
                  setIsOpen(false);
                  setMoveId('');
                }
              }}
            >
              Tenter ma chance
            </Button>
          )}
        </div>
      )}
    </>
  );
}
