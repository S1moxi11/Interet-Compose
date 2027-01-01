import type {
  ActionError,
  ActionResult,
  ActiveLoan,
  Appearance,
  EventChoiceResult,
  EventOutcome,
  GameData,
  GameState,
  PrivateMove,
  WardrobeSlot,
} from '../types';
import { getExpectedProfit } from './business';
import { canBeEmpty, getStyleBonus, isValidAppearance } from './character';
import { clamp, clampMorale, fail, pickWeighted, remember, requireById, succeed, sum } from './common';
import { applyOutcome, fitsSituation, getImmediateCash } from './events';
import { GAME_DATA, requireAsset, requireOnlyAsset } from './gameData';
import { recordFlow, recordLifeCash } from './ledger';
import { applyLifeEffect, moveTo, sellResidence, takeCar } from './lifeEffects';
import { createRandom } from './market';
import { getLoanPayments, requestMortgage } from './mortgage';
import {
  fitsPlace,
  getCarModel,
  getCarValue,
  getHomeError,
  getHomeModel,
  getHomePrice,
  hasRoom,
  livesTogether,
} from './privateLife';
import { getPurchaseError, isAssetUnlocked } from './unlocks';
import { getHomeProceeds, getMonthlyBalance } from './wealth';
import { getBankableIncome, getMonthlySalary, MORALE_BASELINE } from './work';

// Décisions du joueur pour sa vie privée : logement, voiture, train de vie, démarches, garde-robe.

/** Un bon moral rend plus convaincant. */
const CHANCE_PER_MORALE_POINT = 0.003;
const CHANCE_RANGE = { min: 0.1, max: 0.95 };

/** Une grande décision se prend chez soi, et pas au milieu d'un événement. */
function getDecisionError({
  status,
  pendingEventId,
  privateLife,
}: GameState): ActionError | null {
  if (status === 'bankrupt') return 'game-over';
  if (pendingEventId !== null) return 'event-pending';
  if (privateLife.abroadUntil !== null) return 'abroad';
  return null;
}

/** Dépense de vie : le portefeuille témoin, qui mène la même vie, la paie aussi. */
const spend = (state: GameState, amount: number): GameState => ({
  ...state,
  cash: state.cash - amount,
  ledger: recordLifeCash(state.ledger, -amount),
});

const canPay = ({ cash }: GameState, amount: number): boolean =>
  amount <= 0 || amount <= Math.max(0, cash);

/** Revenus que regarde un propriétaire ou un loueur : travail, loyers et entreprise. */
function getDeclaredIncome(state: GameState, data: GameData = GAME_DATA): number {
  const rents = state.properties.map(
    ({ assetId }) =>
      requireAsset(data, assetId, 'realEstate').monthlyRent * state.market.priceLevel,
  );
  const profits = state.businesses.map((business) =>
    Math.max(0, getExpectedProfit(business, requireAsset(data, business.assetId, 'business'))),
  );
  return getMonthlySalary(state, data) + sum(rents) + sum(profits);
}

// ---------------------------------------------------------------------------
// Louer un logement
// ---------------------------------------------------------------------------

const getHousingShare = ({ privateLife }: GameState, data: GameData): number =>
  livesTogether(privateLife) ? data.privateLife.couple.housingShare : 1;

/** Part du joueur dans le loyer d'un logement, aux prix du jour. */
export const getRent = (state: GameState, homeId: string, data: GameData = GAME_DATA): number =>
  getHomeModel(homeId, data).monthlyRent * getHousingShare(state, data) * state.market.priceLevel;

/** Part du joueur dans les charges d'un logement acheté, aux prix du jour. */
export const getOwnerCharges = (
  state: GameState,
  homeId: string,
  data: GameData = GAME_DATA,
): number =>
  (getHomeModel(homeId, data).purchase?.monthlyCharges ?? 0) *
  getHousingShare(state, data) *
  state.market.priceLevel;

/** Camion, dépôt de garantie et agence. */
export function getMovingCost(
  state: GameState,
  homeId: string,
  data: GameData = GAME_DATA,
): number {
  const { movingCost, movingRentMonths } = data.privateLife.renting;
  return movingCost * state.market.priceLevel + movingRentMonths * getRent(state, homeId, data);
}

/** Vrai si un propriétaire accepterait le dossier du joueur. */
function isTrustedTenant(state: GameState, homeId: string, data: GameData): boolean {
  if (getHomeModel(homeId, data).tenure === 'family') {
    return true;
  }
  const { incomeMultiple, reserveMonths } = data.privateLife.renting;
  const rent = getRent(state, homeId, data);
  const reserve = state.cash + sum(Object.values(state.savings));
  return (
    getDeclaredIncome(state, data) >= rent * incomeMultiple || reserve >= rent * reserveMonths
  );
}

/** Raison pour laquelle le joueur ne peut pas louer ce logement aujourd'hui ; null s'il le peut. */
export function getRentError(
  state: GameState,
  homeId: string,
  data: GameData = GAME_DATA,
): ActionError | null {
  const { home } = state.privateLife;
  const error = getDecisionError(state);
  if (error) return error;
  if (!data.privateLife.homes.some(({ id }) => id === homeId)) return 'unknown-option';
  if (home.purchase) return 'sell-home-first';
  if (home.homeId === homeId) return 'already-owned';
  const homeError = getHomeError(state, homeId, data);
  if (homeError) return homeError;
  if (!isTrustedTenant(state, homeId, data)) return 'income-too-low';
  return canPay(state, getMovingCost(state, homeId, data)) ? null : 'insufficient-funds';
}

export function rentHome(
  state: GameState,
  homeId: string,
  data: GameData = GAME_DATA,
): ActionResult {
  const error = getRentError(state, homeId, data);
  if (error) {
    return fail(error);
  }
  const paid = spend(state, getMovingCost(state, homeId, data));
  return succeed(remember(moveTo(paid, homeId), { kind: 'moved', homeId }));
}

// ---------------------------------------------------------------------------
// Acheter son logement
// ---------------------------------------------------------------------------

export interface HomeLoanRequest {
  /** Apport du joueur, pour sa part du logement. */
  downPayment: number;
  durationMonths: number;
  /** Achat à deux : chacun paie et possède la moitié. */
  isShared: boolean;
}

/** Ce que coûterait l'achat d'un logement, pour la part du joueur. */
export interface HomeOffer {
  price: number;
  notaryFees: number;
  movingCost: number;
  minDownPayment: number;
}

export function getHomeOffer(
  state: GameState,
  homeId: string,
  isShared: boolean,
  data: GameData = GAME_DATA,
): HomeOffer {
  const { notaryFeeRate, loan } = requireOnlyAsset(data, 'home');
  const price = getHomePrice(homeId, state.market, data) * (isShared ? 0.5 : 1);
  return {
    price,
    notaryFees: price * notaryFeeRate,
    movingCost:
      state.privateLife.home.homeId === homeId ? 0 : getMovingCost(state, homeId, data),
    minDownPayment: price * loan.minDownPaymentRate,
  };
}

/** Raison pour laquelle ce logement ne peut pas être acheté, quel que soit le crédit demandé. */
export function getHomePurchaseError(
  state: GameState,
  homeId: string,
  data: GameData = GAME_DATA,
): ActionError | null {
  const { home } = state.privateLife;
  const error = getDecisionError(state);
  if (error) return error;
  const model = data.privateLife.homes.find(({ id }) => id === homeId);
  if (!model?.purchase) return 'home-unavailable';
  if (!isAssetUnlocked(requireOnlyAsset(data, 'home'), state.unlockedLevel)) return 'locked-asset';
  if (home.purchase) return 'sell-home-first';
  return getHomeError(state, homeId, data, home.homeId === homeId);
}

/**
 * Achète la résidence principale, seul ou à deux. La banque compte alors aussi les revenus de
 * l'autre, mais le joueur ne paie et ne possède que sa moitié.
 */
export function buyHome(
  state: GameState,
  homeId: string,
  { downPayment, durationMonths, isShared }: HomeLoanRequest,
  data: GameData = GAME_DATA,
): ActionResult {
  const purchaseError = getHomePurchaseError(state, homeId, data);
  if (purchaseError) {
    return fail(purchaseError);
  }
  if (isShared && !livesTogether(state.privateLife)) {
    return fail('partner-required');
  }
  const asset = requireOnlyAsset(data, 'home');
  const { price, notaryFees, movingCost } = getHomeOffer(state, homeId, isShared, data);
  if (!Number.isFinite(downPayment) || downPayment < 0 || downPayment > price) {
    return fail('invalid-amount');
  }
  const error = getPurchaseError(state, asset, downPayment + notaryFees + movingCost);
  if (error) {
    return fail(error);
  }

  // La banque étudie le projet entier, avec les revenus de tous ceux qui le paient.
  const share = isShared ? 0.5 : 1;
  const partnerIncome = isShared
    ? data.privateLife.couple.partnerIncome * state.market.priceLevel
    : 0;
  const request = requestMortgage(asset.loan, {
    price: price / share,
    downPayment: downPayment / share,
    durationMonths,
    otherPayments: getLoanPayments(state),
    income: getBankableIncome(state, data) + partnerIncome,
  });
  if (request.error) {
    return fail(request.error);
  }
  const borrowed = price - downPayment;
  const loan: ActiveLoan | null = request.loan && {
    ...request.loan,
    terms: { ...request.loan.terms, principal: borrowed },
  };
  const paid = downPayment + notaryFees;
  const moved = moveTo(spend(state, movingCost), homeId, {
    share,
    costBasis: price + notaryFees,
    loan,
  });
  const bought = recordFlow({ ...moved, cash: moved.cash - paid }, asset.id, -paid, {
    fees: notaryFees,
  });
  return succeed(
    remember(bought, { kind: 'purchase', assetId: asset.id, amount: price, borrowed }),
  );
}

/** Vend la résidence principale. Le joueur loue un logement équivalent en attendant de choisir. */
export function sellHome(state: GameState, data: GameData = GAME_DATA): ActionResult {
  const error = getDecisionError(state);
  if (error) {
    return fail(error);
  }
  if (!state.privateLife.home.purchase) {
    return fail('not-owned');
  }
  const { net } = getHomeProceeds(state, data);
  return net < 0 && !canPay(state, -net)
    ? fail('insufficient-funds')
    : succeed(sellResidence(state, data));
}

// ---------------------------------------------------------------------------
// Voiture
// ---------------------------------------------------------------------------

/** Ce que rapporte la reprise de la voiture actuelle, ou ce que coûte la fin de sa location. */
export function getCarSettlement(
  { privateLife: { car }, month }: Pick<GameState, 'privateLife' | 'month'>,
  data: GameData = GAME_DATA,
): number {
  if (!car) {
    return 0;
  }
  if (!car.lease) {
    return getCarValue(car, month, data);
  }
  const { leaseExitShare } = data.privateLife.carRules;
  const monthsLeft = Math.max(0, car.lease.lastMonth - month);
  return 0 - car.lease.monthlyPayment * monthsLeft * leaseExitShare;
}

export type CarDeal = 'buy' | 'lease';

/** À payer aujourd'hui pour changer de voiture, reprise déduite ; négatif si l'opération rapporte. */
export function getCarDealCost(
  state: GameState,
  carId: string,
  deal: CarDeal,
  data: GameData = GAME_DATA,
): number {
  const price = deal === 'buy' ? getCarModel(carId, data).price * state.market.priceLevel : 0;
  return price - getCarSettlement(state, data);
}

export function getCarDealError(
  state: GameState,
  carId: string,
  deal: CarDeal,
  data: GameData = GAME_DATA,
): ActionError | null {
  const error = getDecisionError(state);
  if (error) return error;
  const model = data.privateLife.cars.find(({ id }) => id === carId);
  if (!model) return 'unknown-option';
  const monthlyPayment = model.leasePayment * state.market.priceLevel;
  const { incomeMultiple } = data.privateLife.renting;
  if (deal === 'lease' && getDeclaredIncome(state, data) < monthlyPayment * incomeMultiple) {
    return 'income-too-low';
  }
  return canPay(state, getCarDealCost(state, carId, deal, data)) ? null : 'insufficient-funds';
}

/** Achète ou loue une voiture. L'ancienne est reprise, ou sa location rompue. */
export function changeCar(
  state: GameState,
  carId: string,
  deal: CarDeal,
  data: GameData = GAME_DATA,
): ActionResult {
  const error = getCarDealError(state, carId, deal, data);
  if (error) {
    return fail(error);
  }
  const { price, leasePayment } = getCarModel(carId, data);
  const paid = spend(state, getCarDealCost(state, carId, deal, data));
  const next = takeCar(
    paid,
    deal === 'lease' ? { id: carId, leasePayment } : { id: carId, price },
    data,
  );
  return succeed(remember(next, { kind: 'car', carId, isLeased: deal === 'lease' }));
}

/** Revend sa voiture, ou rompt sa location, sans la remplacer. */
export function giveUpCar(state: GameState, data: GameData = GAME_DATA): ActionResult {
  const { car, home } = state.privateLife;
  const error = getDecisionError(state);
  if (error) {
    return fail(error);
  }
  if (!car) {
    return fail('not-owned');
  }
  if (getHomeModel(home.homeId, data).needsCar) {
    return fail('car-required');
  }
  const settlement = getCarSettlement(state, data);
  if (!canPay(state, -settlement)) {
    return fail('insufficient-funds');
  }
  const paid = spend(state, -settlement);
  return succeed({ ...paid, privateLife: { ...paid.privateLife, car: null } });
}

// ---------------------------------------------------------------------------
// Train de vie et démarches
// ---------------------------------------------------------------------------

export function chooseLifestyle(
  state: GameState,
  lifestyleId: string,
  data: GameData = GAME_DATA,
): ActionResult {
  if (state.status === 'bankrupt') {
    return fail('game-over');
  }
  if (!data.privateLife.lifestyles.some(({ id }) => id === lifestyleId)) {
    return fail('unknown-option');
  }
  return succeed({ ...state, privateLife: { ...state.privateLife, lifestyleId } });
}

/** Démarche ouverte au joueur, avec tout ce qu'il doit savoir avant de se décider. */
export interface PrivateMoveOption {
  move: PrivateMove;
  /** Mois d'attente avant la prochaine tentative ; 0 = possible maintenant. */
  monthsLeft: number;
  cost: number;
  chance: number;
  /** Vrai s'il manque une chambre pour accueillir quelqu'un de plus. */
  isMissingRoom: boolean;
  /** Ce qu'il restera chaque mois si la démarche aboutit ; null si elle ne change pas le budget. */
  nextBalance: number | null;
}

/** La démarche aboutit : la vie qu'elle donne au joueur, sans rien d'autre. */
function getNextBalance(
  { successes, leadsTo }: PrivateMove,
  state: GameState,
  data: GameData,
): number | null {
  const changes = [leadsTo, ...successes[0].effects.map(({ life }) => life)];
  const next = changes.reduce<GameState>(
    (current, life) => (life ? applyLifeEffect(current, life, data) : current),
    state,
  );
  const balance = getMonthlyBalance(next, data);
  return Math.abs(balance - getMonthlyBalance(state, data)) < 1 ? null : balance;
}

function getMoveChance({ chance, usesStyle }: PrivateMove, state: GameState, data: GameData) {
  if (chance === 1) {
    return 1;
  }
  return clamp(
    chance +
      (state.morale - MORALE_BASELINE) * CHANCE_PER_MORALE_POINT +
      (usesStyle ? getStyleBonus(state.character, data) : 0),
    CHANCE_RANGE.min,
    CHANCE_RANGE.max,
  );
}

/** Démarches qui ont un sens dans la vie actuelle du joueur. */
export const getPrivateMoves = (
  state: GameState,
  data: GameData = GAME_DATA,
): PrivateMoveOption[] =>
  data.privateLife.moves
    .filter(
      ({ conditions }) => fitsSituation(conditions, state, data) && fitsPlace(conditions, state),
    )
    .map((move) => {
      const lastTry = state.privateLife.moveHistory[move.id];
      return {
        move,
        monthsLeft:
          lastTry === undefined ? 0 : Math.max(0, lastTry + move.cooldownMonths - state.month),
        cost: (move.cost ?? 0) * state.market.priceLevel,
        chance: getMoveChance(move, state, data),
        isMissingRoom: (move.needsRoom ?? false) && !hasRoom(state, data),
        nextBalance: getNextBalance(move, state, data),
      };
    });

/** Tente une démarche. L'issue se raconte comme celle d'un événement. */
export function makePrivateMove(
  state: GameState,
  moveId: string,
  data: GameData = GAME_DATA,
): EventChoiceResult {
  const decisionError = getDecisionError(state);
  if (decisionError) {
    return fail(decisionError);
  }
  const option = getPrivateMoves(state, data).find(({ move }) => move.id === moveId);
  if (!option) {
    return fail('unknown-option');
  }
  const { move, monthsLeft, cost, chance, isMissingRoom } = option;
  if (isMissingRoom) {
    return fail('home-too-small');
  }
  if (monthsLeft > 0) {
    return fail('too-soon');
  }
  if (!canPay(state, cost)) {
    return fail('insufficient-funds');
  }
  const random = createRandom(state.randomStates.life);
  const drawn = pickWeighted(
    random.next() < chance ? move.successes : move.failures,
    ({ probability }) => probability,
    random,
  );
  const outcome: EventOutcome = move.cost
    ? { ...drawn, effects: [{ cash: -move.cost }, ...drawn.effects] }
    : drawn;
  const { moveHistory } = state.privateLife;
  const result = applyOutcome(
    {
      ...state,
      privateLife: {
        ...state.privateLife,
        moveHistory: { ...moveHistory, [move.id]: state.month },
      },
    },
    outcome,
    random,
    data,
  );
  const { ledger } = result.state;
  return {
    ok: true,
    state: { ...result.state, ledger: recordLifeCash(ledger, getImmediateCash(outcome, state)) },
    outcome: result.outcome,
  };
}

// ---------------------------------------------------------------------------
// Personnage et garde-robe
// ---------------------------------------------------------------------------

/** Dessine le personnage d'une ancienne partie. Ensuite, ses traits ne changent plus. */
export function chooseAppearance(
  state: GameState,
  appearance: Appearance,
  data: GameData = GAME_DATA,
): ActionResult {
  if (state.character.appearance) {
    return fail('appearance-locked');
  }
  return isValidAppearance(appearance, data)
    ? succeed({ ...state, character: { ...state.character, appearance } })
    : fail('unknown-option');
}

export const getItemPrice = (
  itemId: string,
  { market }: Pick<GameState, 'market'>,
  data: GameData = GAME_DATA,
): number => requireById(data.wardrobe.items, itemId).price * market.priceLevel;

/** Achète un vêtement et l'enfile. Il n'a aucune valeur de revente : c'est un plaisir. */
export function buyItem(
  state: GameState,
  itemId: string,
  data: GameData = GAME_DATA,
): ActionResult {
  if (state.status === 'bankrupt') {
    return fail('game-over');
  }
  const item = data.wardrobe.items.find(({ id }) => id === itemId);
  if (!item) {
    return fail('unknown-option');
  }
  const { ownedItemIds } = state.character;
  if (ownedItemIds.includes(itemId)) {
    return fail('already-owned');
  }
  if (state.unlockedLevel < item.unlockLevel) {
    return fail('locked-asset');
  }
  const price = getItemPrice(itemId, state, data);
  if (!canPay(state, price)) {
    return fail('insufficient-funds');
  }
  const paid = spend(state, price);
  return succeed({
    ...paid,
    morale: clampMorale(state.morale + item.morale),
    character: {
      ...state.character,
      ownedItemIds: [...ownedItemIds, itemId],
      worn: { ...state.character.worn, [item.slot]: itemId },
    },
  });
}

/** Porte un vêtement de sa garde-robe, ou retire un accessoire avec null. */
export function wearItem(
  state: GameState,
  slot: WardrobeSlot,
  itemId: string | null,
  data: GameData = GAME_DATA,
): ActionResult {
  const { ownedItemIds, worn } = state.character;
  if (itemId === null) {
    return canBeEmpty(slot)
      ? succeed({ ...state, character: { ...state.character, worn: { ...worn, [slot]: null } } })
      : fail('unknown-option');
  }
  const item = data.wardrobe.items.find(({ id }) => id === itemId);
  if (item?.slot !== slot) {
    return fail('unknown-option');
  }
  if (!ownedItemIds.includes(itemId)) {
    return fail('not-owned');
  }
  return succeed({
    ...state,
    character: { ...state.character, worn: { ...worn, [slot]: itemId } },
  });
}
