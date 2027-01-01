import { useState } from 'react';
import {
  getAutoInvestQuote,
  getAutoInvestTargets,
  setAutoInvest,
  suggestAutoInvestTarget,
} from '../core/autoInvest';
import { GAME_DATA } from '../core/gameData';
import { getMonthlyBalance } from '../core/wealth';
import { useGameStore } from '../store/gameStore';
import type { AutoInvestPlan, AutoInvestTarget, GameState } from '../types';
import {
  describeProjection,
  describeQuote,
  describeTarget,
  getTargetName,
  getTypicalReturn,
} from './autoInvestText';
import { Button } from './components/Button';
import { Choices } from './components/Choices';
import { Dialog } from './components/Dialog';
import { OptionList } from './components/OptionList';
import { Projection } from './components/Projection';
import { formatEuros } from './format';

const { reserveChoices, defaultReserve } = GAME_DATA.wealth.autoInvest;

/** Assez long pour que les intérêts composés se voient. */
const PROJECTED_YEARS = 30;
/** En dessous de cette somme par mois, une projection n'apprend rien. */
const MIN_PROJECTED_AMOUNT = 10;

const getKey = ({ assetId, isInPea }: AutoInvestTarget): string =>
  isInPea ? `${assetId}-pea` : assetId;

interface AutoInvestProps {
  game: GameState;
  onClose: () => void;
}

/** Tiroir du placement automatique : où part l'argent en trop, et combien reste sur le compte. */
export function AutoInvest({ game, onClose }: AutoInvestProps) {
  const act = useGameStore((store) => store.act);
  const current = game.autoInvest;
  const [{ assetId, isInPea }, setTarget] = useState<AutoInvestTarget>(
    () => current ?? suggestAutoInvestTarget(game),
  );
  const [reserveMonths, setReserveMonths] = useState(current?.reserveMonths ?? defaultReserve);
  const plan: AutoInvestPlan = { assetId, isInPea, reserveMonths };
  const targets = getAutoInvestTargets(game);
  const quote = getAutoInvestQuote(game, plan);
  const isUnchanged =
    current !== null &&
    getKey(current) === getKey(plan) &&
    current.reserveMonths === reserveMonths;

  const save = (next: AutoInvestPlan | null) => {
    if (act((state) => setAutoInvest(state, next)) === null) {
      onClose();
    }
  };

  return (
    <Dialog title="Placement automatique" onClose={onClose} isDrawer>
      <p className="mt-2 text-pretty text-ink-soft">
        À chaque fin de mois, ce qui dépasse ta réserve part sur le placement de ton choix.
      </p>
      <div className="mt-6 space-y-6">
        <OptionList
          legend="Où le placer"
          term={targets.length > 1 ? 'regular-investing' : undefined}
          options={targets.map((target) => ({
            value: getKey(target),
            name: getTargetName(target),
            description: describeTarget(target),
          }))}
          selected={getKey(plan)}
          onSelect={(key) => setTarget(targets.find((target) => getKey(target) === key)!)}
        />
        <Choices
          legend="Réserve à garder sur ton compte"
          options={reserveChoices.map((months) => ({
            value: months,
            label: `${months === 0.5 ? '½' : months}\u00a0mois`,
          }))}
          selected={reserveMonths}
          onSelect={setReserveMonths}
        />
      </div>
      <p className="mt-4 text-sm text-pretty tabular-nums" aria-live="polite">
        {describeQuote(quote, plan, game)}
      </p>
      {!quote.isBlocked && <Outlook game={game} target={plan} room={quote.room} />}
      <Button
        variant="primary"
        className="mt-6 w-full"
        disabled={isUnchanged || quote.isBlocked}
        onClick={() => save(plan)}
      >
        {current ? 'Enregistrer' : 'Activer'}
      </Button>
      {current && (
        <Button className="mt-2 w-full" onClick={() => save(null)}>
          Arrêter le placement automatique
        </Button>
      )}
    </Dialog>
  );
}

/** Ce que deviendrait, en trente ans, ce qu'un mois ordinaire laisse au joueur. */
function Outlook({
  game,
  target,
  room,
}: {
  game: GameState;
  target: AutoInvestTarget;
  room: number;
}) {
  const monthlyAmount = Math.floor(getMonthlyBalance(game));
  if (monthlyAmount < MIN_PROJECTED_AMOUNT) {
    return (
      <p className="mt-2 text-sm text-pretty text-ink-soft">
        En ce moment, un mois ordinaire ne te laisse presque rien à placer.
      </p>
    );
  }
  return (
    <Projection
      title={`${formatEuros(monthlyAmount)} par mois`}
      monthlyAmount={monthlyAmount}
      years={PROJECTED_YEARS}
      annualRate={getTypicalReturn(target)}
      maxDeposits={room}
      savedLabel="Mis de côté"
      investedLabel="Avec ce placement"
      note={describeProjection(target, monthlyAmount, room, PROJECTED_YEARS)}
    />
  );
}
