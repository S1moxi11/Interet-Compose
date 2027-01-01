import { useState } from 'react';
import { GAME_DATA } from '../../core/gameData';
import {
  changeCar,
  getCarDealCost,
  getCarDealError,
  getCarSettlement,
  giveUpCar,
  type CarDeal,
} from '../../core/lifeActions';
import { getCarValue } from '../../core/privateLife';
import { getMonthlyBalance } from '../../core/wealth';
import { useGameStore } from '../../store/gameStore';
import type { CarModel, GameState } from '../../types';
import { Facts } from '../components/AssetCard';
import { Button } from '../components/Button';
import { Choices } from '../components/Choices';
import { OptionList } from '../components/OptionList';
import { Refusal } from '../components/Refusal';
import { Render } from '../components/Render';
import { Row } from '../components/Row';
import { SaleConfirmation } from '../components/SaleConfirmation';
import { formatDuration, formatEuros, formatSignedPoints } from '../format';
import { ERROR_MESSAGES } from '../messages';
import { describeNextBalance } from './nextBalance';

const { cars, carRules } = GAME_DATA.privateLife;

/** Acheter, louer ou rendre une voiture. */
export function CarPanel({ game }: { game: GameState }) {
  const [carId, setCarId] = useState('');
  const { priceLevel } = game.market;
  const selected = cars.find(({ id }) => id === carId);
  return (
    <>
      {game.privateLife.car && <CurrentCar game={game} />}
      <div className="mt-6">
        <OptionList
          legend={game.privateLife.car ? 'La remplacer' : 'En prendre une'}
          options={cars.map(({ id, name, description, price }) => ({
            value: id,
            name,
            description,
            aside: formatEuros(price * priceLevel),
          }))}
          selected={carId}
          onSelect={setCarId}
        />
      </div>
      {selected && (
        <>
          <Render name={`car-${carId}`} className="mt-5" />
          <DealForm key={carId} game={game} model={selected} onDone={() => setCarId('')} />
        </>
      )}
    </>
  );
}

function CurrentCar({ game }: { game: GameState }) {
  const act = useGameStore((store) => store.act);
  const { car } = game.privateLife;
  const model = cars.find(({ id }) => id === car?.carId);
  if (!car || !model) {
    return null;
  }
  const { lease } = car;
  const preview = giveUpCar(game);
  return (
    <>
      <Render name={`car-${car.carId}`} className="mt-5" />
      <Facts
        items={[
          lease
            ? { label: 'Loyer de la voiture', value: `${formatEuros(lease.monthlyPayment)}/mois` }
            : { label: 'Valeur de reprise', value: formatEuros(getCarValue(car, game.month)) },
          {
            label: 'Essence, assurance, entretien',
            value: `${formatEuros(model.monthlyCost * game.market.priceLevel)}/mois`,
          },
          ...(lease
            ? [
                {
                  label: 'Fin de la location',
                  value: `dans ${formatDuration(Math.max(1, lease.lastMonth - game.month))}`,
                },
              ]
            : []),
        ]}
      />
      <SaleConfirmation
        proceeds={preview.ok ? getCarSettlement(game) : null}
        deductions={lease ? 'pénalité de rupture' : 'décote'}
        refusal={preview.ok ? undefined : ERROR_MESSAGES[preview.error]}
        keepLabel="La garder"
        wording={
          lease
            ? { open: 'Rompre la location', confirm: 'Rendre les clés', subject: 'le départ' }
            : undefined
        }
        onConfirm={() => act((state) => giveUpCar(state))}
      />
    </>
  );
}

interface DealFormProps {
  game: GameState;
  model: CarModel;
  onDone: () => void;
}

function DealForm({ game, model, onDone }: DealFormProps) {
  const act = useGameStore((store) => store.act);
  const [deal, setDeal] = useState<CarDeal>('buy');
  const { priceLevel } = game.market;
  const settlement = getCarSettlement(game);
  const cost = getCarDealCost(game, model.id, deal);
  const error = getCarDealError(game, model.id, deal);
  const preview = changeCar(game, model.id, deal);
  const current = cars.find(({ id }) => id === game.privateLife.car?.carId);
  return (
    <div className="mt-5 animate-rise space-y-5 border-t border-line pt-5">
      <Choices
        legend="Comment la payer"
        options={[
          { value: 'buy', label: 'Acheter' },
          { value: 'lease', label: `Louer ${carRules.leaseMonths / 12} ans` },
        ]}
        selected={deal}
        onSelect={setDeal}
      />
      <dl className="space-y-1.5 text-sm">
        {deal === 'buy' ? (
          <Row label="Prix" value={formatEuros(model.price * priceLevel)} />
        ) : (
          <Row label="Loyer mensuel" value={formatEuros(model.leasePayment * priceLevel)} />
        )}
        {settlement !== 0 && (
          <Row
            label={settlement > 0 ? 'Reprise de l’ancienne' : 'Rupture de la location'}
            value={formatEuros(-settlement)}
          />
        )}
        <Row
          label={cost >= 0 ? 'À payer maintenant' : 'Tu reçois maintenant'}
          value={formatEuros(Math.abs(cost))}
          isStrong
        />
        <Row
          label="Essence, assurance, entretien"
          value={`${formatEuros(model.monthlyCost * priceLevel)}/mois`}
        />
        <Row
          label="Moral habituel"
          value={formatSignedPoints(model.morale - (current?.morale ?? 0))}
        />
        {preview.ok && (
          <Row {...describeNextBalance(game, getMonthlyBalance(preview.state))} isStrong />
        )}
      </dl>
      {deal === 'buy' && (
        <p className="text-sm text-pretty text-ink-soft">
          Une voiture neuve perd un cinquième de sa valeur la première année.
        </p>
      )}
      {error && (
        <Refusal>
          {/* Contrairement à un bailleur, le loueur de voitures ne regarde que les revenus. */}
          {error === 'income-too-low'
            ? 'Dossier refusé\u00a0: il faut gagner au moins trois fois ce loyer.'
            : ERROR_MESSAGES[error]}
        </Refusal>
      )}
      <Button
        variant="primary"
        className="w-full"
        disabled={error !== null}
        onClick={() => {
          if (act((state) => changeCar(state, model.id, deal)) === null) {
            onDone();
          }
        }}
      >
        {deal === 'buy' ? 'Acheter cette voiture' : 'Signer la location'}
      </Button>
    </div>
  );
}
