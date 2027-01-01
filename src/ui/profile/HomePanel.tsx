import { useState } from 'react';
import { calculateMonthlyPayment } from '../../core/finance';
import { GAME_DATA, requireOnlyAsset } from '../../core/gameData';
import {
  buyHome,
  getHomeOffer,
  getHomePurchaseError,
  getMovingCost,
  getOwnerCharges,
  getRent,
  getRentError,
  rentHome,
  sellHome,
} from '../../core/lifeActions';
import { getHomeEquity, getHomeLoanPayment, livesTogether } from '../../core/privateLife';
import { isAssetUnlocked } from '../../core/unlocks';
import { getMonthlyBalance, getRemainingDebt } from '../../core/wealth';
import { useGameStore } from '../../store/gameStore';
import type { GameState, HomeModel } from '../../types';
import { Facts } from '../components/AssetCard';
import { Button } from '../components/Button';
import { Choices } from '../components/Choices';
import { OptionList } from '../components/OptionList';
import { Refusal } from '../components/Refusal';
import { Render } from '../components/Render';
import { Row } from '../components/Row';
import { SaleConfirmation } from '../components/SaleConfirmation';
import { formatEuros, formatPercent, formatSignedPoints } from '../format';
import { ERROR_MESSAGES } from '../messages';
import { describeNextBalance } from './nextBalance';

const DOWN_PAYMENT_SHARES = [0.1, 0.2, 0.3, 0.5, 1];
const DURATIONS_IN_YEARS = [15, 20, 25];
const { homes } = GAME_DATA.privateLife;
const homeAsset = requireOnlyAsset(GAME_DATA, 'home');

/** Louer, acheter ou vendre son logement. */
export function HomePanel({ game }: { game: GameState }) {
  const { home } = game.privateLife;
  return (
    <>
      <Render name={`home-${home.homeId}`} className="mt-5" />
      {home.purchase ? <OwnedHome game={game} /> : <HomeSearch game={game} />}
    </>
  );
}

function OwnedHome({ game }: { game: GameState }) {
  const act = useGameStore((store) => store.act);
  const { purchase } = game.privateLife.home;
  const preview = sellHome(game);
  const debt = getRemainingDebt(purchase?.loan ?? null);
  return (
    <>
      <Facts
        items={[
          {
            label: purchase && purchase.share < 1 ? 'Valeur de ta moitié' : 'Valeur du logement',
            value: formatEuros(getHomeEquity(game) + debt),
          },
          { label: 'Reste à rembourser', value: formatEuros(debt) },
          { label: 'Mensualité', value: formatEuros(getHomeLoanPayment(game)) },
        ]}
      />
      <p className="mt-5 text-sm text-pretty text-ink-soft">
        Pour déménager, vends d’abord ce logement. En attendant de choisir, tu en loueras un
        équivalent.
      </p>
      <SaleConfirmation
        proceeds={preview.ok ? preview.state.cash - game.cash : null}
        deductions="frais d’agence et remboursement du crédit"
        refusal={preview.ok ? undefined : ERROR_MESSAGES[preview.error]}
        keepLabel="Garder mon logement"
        onConfirm={() => act((state) => sellHome(state))}
      />
    </>
  );
}

/** Un logement que le joueur ne pourra jamais habiter, faute d'âge ou d'études, n'est pas proposé. */
const isProposed = ({ id }: HomeModel, game: GameState): boolean =>
  id === game.privateLife.home.homeId || getRentError(game, id) !== 'home-unavailable';

function HomeSearch({ game }: { game: GameState }) {
  const { home } = game.privateLife;
  const [homeId, setHomeId] = useState(home.homeId);
  // Le logement actuel ne se reloue pas : il ne reste qu'à l'acheter.
  const [mode, setMode] = useState<'rent' | 'buy'>('buy');
  const selected = homes.find(({ id }) => id === homeId);
  const isCurrent = homeId === home.homeId;
  const canBuyOne = isAssetUnlocked(homeAsset, game.unlockedLevel);
  const isForSale = canBuyOne && selected?.purchase !== undefined;

  return (
    <div className="mt-5">
      <OptionList
        legend={'Où veux-tu vivre\u00a0?'}
        options={homes
          .filter((candidate) => isProposed(candidate, game))
          .map(({ id, name, description }) => ({
            value: id,
            name: id === home.homeId ? `${name} · chez toi` : name,
            description,
            aside:
              getRentError(game, id) === 'home-too-small' ? (
                <span className="text-ink-soft">Trop petit</span>
              ) : (
                <>
                  {formatEuros(getRent(game, id))}
                  <span className="block text-xs text-ink-soft">par mois</span>
                </>
              ),
          }))}
        selected={homeId}
        onSelect={(id) => {
          setHomeId(id);
          setMode(id === home.homeId ? 'buy' : 'rent');
        }}
      />
      {!canBuyOne && (
        <p className="mt-4 text-sm text-pretty text-ink-soft">
          Acheter ton logement deviendra possible au niveau {homeAsset.unlockLevel}.
        </p>
      )}
      {selected && isForSale && !isCurrent && (
        <div className="mt-5">
          <Choices
            legend="Tu préfères"
            options={[
              { value: 'rent', label: 'Louer' },
              { value: 'buy', label: 'Acheter' },
            ]}
            selected={mode}
            onSelect={setMode}
          />
        </div>
      )}
      {selected && !isCurrent && <Render name={`home-${homeId}`} className="mt-5" />}
      {selected && !isCurrent && (mode === 'rent' || !isForSale) && (
        <RentForm key={homeId} game={game} home={selected} />
      )}
      {selected && isForSale && mode === 'buy' && (
        <PurchaseForm key={homeId} game={game} home={selected} />
      )}
    </div>
  );
}

function RentForm({ game, home }: { game: GameState; home: HomeModel }) {
  const act = useGameStore((store) => store.act);
  const current = homes.find(({ id }) => id === game.privateLife.home.homeId);
  const error = getRentError(game, home.id);
  const preview = rentHome(game, home.id);
  const moraleChange = home.morale - (current?.morale ?? 0);
  return (
    <div className="mt-5 animate-rise space-y-4 border-t border-line pt-5">
      <dl className="space-y-1.5 text-sm">
        <Row
          label={livesTogether(game.privateLife) ? 'Ta part du loyer' : 'Loyer'}
          value={formatEuros(getRent(game, home.id))}
          isStrong
        />
        <Row label="Déménagement et garantie" value={formatEuros(getMovingCost(game, home.id))} />
        <Row label="Moral habituel" value={formatSignedPoints(moraleChange)} />
        {preview.ok && (
          <Row {...describeNextBalance(game, getMonthlyBalance(preview.state))} isStrong />
        )}
      </dl>
      {error && <Refusal>{ERROR_MESSAGES[error]}</Refusal>}
      <Button
        variant="primary"
        className="w-full"
        disabled={error !== null}
        onClick={() => act((state) => rentHome(state, home.id))}
      >
        Déménager ici
      </Button>
    </div>
  );
}

function PurchaseForm({ game, home }: { game: GameState; home: HomeModel }) {
  const act = useGameStore((store) => store.act);
  const canShare = livesTogether(game.privateLife);
  const [isShared, setIsShared] = useState(canShare);
  const [downPaymentShare, setDownPaymentShare] = useState(DOWN_PAYMENT_SHARES[0]);
  const [years, setYears] = useState(DURATIONS_IN_YEARS[2]);

  const offer = getHomeOffer(game, home.id, isShared);
  const downPayment = offer.price * downPaymentShare;
  const principal = offer.price - downPayment;
  const durationMonths = years * 12;
  const payment = calculateMonthlyPayment({
    principal,
    annualRate: homeAsset.loan.annualRate,
    durationMonths,
  });
  const request = { downPayment, durationMonths, isShared };
  // Le moteur dit si la banque accepterait, sans rien acheter.
  const preview = buyHome(game, home.id, request);
  const error = getHomePurchaseError(game, home.id) ?? (preview.ok ? null : preview.error);

  return (
    <div className="mt-5 animate-rise space-y-5 border-t border-line pt-5">
      {canShare && (
        <Choices
          legend={'Qui achète\u00a0?'}
          options={[
            { value: 'both', label: `Avec ${game.privateLife.partner}` },
            { value: 'alone', label: 'Toi, en entier' },
          ]}
          selected={isShared ? 'both' : 'alone'}
          onSelect={(value) => setIsShared(value === 'both')}
        />
      )}
      <Choices
        legend="Apport"
        term="leverage"
        options={DOWN_PAYMENT_SHARES.map((value) => ({
          value,
          label: value === 1 ? 'Comptant' : formatPercent(value),
        }))}
        selected={downPaymentShare}
        onSelect={setDownPaymentShare}
      />
      {principal > 0 && (
        <Choices
          legend="Durée du crédit"
          options={DURATIONS_IN_YEARS.map((value) => ({ value, label: `${value} ans` }))}
          selected={years}
          onSelect={setYears}
        />
      )}
      <dl className="space-y-1.5 text-sm">
        <Row label={isShared ? 'Ta moitié du prix' : 'Prix'} value={formatEuros(offer.price)} />
        <Row label="Apport" value={formatEuros(downPayment)} />
        <Row label="Frais de notaire" value={formatEuros(offer.notaryFees)} />
        {offer.movingCost > 0 && (
          <Row label="Déménagement" value={formatEuros(offer.movingCost)} />
        )}
        <Row
          label="À payer maintenant"
          value={formatEuros(downPayment + offer.notaryFees + offer.movingCost)}
          isStrong
        />
        {principal > 0 && (
          <Row
            label={`Mensualité (${formatPercent(homeAsset.loan.annualRate)})`}
            value={formatEuros(payment)}
            isStrong
          />
        )}
        <Row label="Charges mensuelles" value={formatEuros(getOwnerCharges(game, home.id))} />
        <Row label="Loyer que tu ne paies plus" value={formatEuros(getRent(game, home.id))} />
        {preview.ok && (
          <Row {...describeNextBalance(game, getMonthlyBalance(preview.state))} isStrong />
        )}
      </dl>
      {error && <Refusal>{ERROR_MESSAGES[error]}</Refusal>}
      <Button
        variant="primary"
        className="w-full"
        disabled={error !== null}
        onClick={() => act((state) => buyHome(state, home.id, request))}
      >
        Acheter ce logement
      </Button>
    </div>
  );
}
