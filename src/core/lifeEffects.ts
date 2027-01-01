import type {
  Car,
  GameData,
  GameState,
  HomePurchase,
  LifeEffect,
  LoveStatus,
  PrivateLife,
  ScheduledEvent,
} from '../types';
import { remember, requireById } from './common';
import { GAME_DATA, requireOnlyAsset } from './gameData';
import { recordFlow } from './ledger';
import { createRandom, type RandomGenerator } from './market';
import { getLoanPayments } from './mortgage';
import { getHomeError, getHomeLoanPayment, getHomePrice, livesTogether } from './privateLife';
import { getHomeProceeds, getRemainingDebt, getSaleResult } from './wealth';
import { getBankableIncome } from './work';

// Ce qui change dans la vie privée : couple, enfants, logement, voiture.
// Quoi qu'il arrive, le foyer finit toujours dans un logement qui lui convient.

/** Premier logement où chercher quand le joueur doit se reloger. */
const FALLBACK_HOME = 'studio';

/** Hasard tiré à part, propre au mois en cours : il ne décale aucune autre suite de la partie. */
const createSideRandom = ({ randomStates, month }: GameState): RandomGenerator =>
  createRandom((randomStates.market ^ (month * 0x9e3779b1)) >>> 0);

const updateLife = (state: GameState, changes: Partial<PrivateLife>): GameState => ({
  ...state,
  privateLife: { ...state.privateLife, ...changes },
});

/** Prénom que personne ne porte encore dans la partie. */
function pickFirstName(state: GameState, names: string[]): string {
  const { player, privateLife } = state;
  const { partner, pastPartners, children } = privateLife;
  const present = [player?.firstName, partner, ...children.map(({ firstName }) => firstName)];
  const isFree = (taken: (string | null | undefined)[]) => (name: string) => !taken.includes(name);
  const unused = names.filter(isFree([...present, ...pastPartners]));
  const candidates = unused.length > 0 ? unused : names.filter(isFree(present));
  return candidates[Math.floor(createSideRandom(state).next() * candidates.length)];
}

// ---------------------------------------------------------------------------
// Logement
// ---------------------------------------------------------------------------

/** Logement voulu ou, s'il ne convient pas au foyer, le premier de la liste qui convient. */
function findSuitableHome(state: GameState, wishedId: string, data: GameData): string {
  const { homes } = data.privateLife;
  const wished = homes.indexOf(requireById(homes, wishedId));
  const suitable = homes
    .slice(wished)
    .find(({ id }) => getHomeError(state, id, data) === null);
  return suitable?.id ?? homes.reduce((a, b) => (b.capacity > a.capacity ? b : a)).id;
}

export const moveTo = (
  state: GameState,
  homeId: string,
  purchase: HomePurchase | null = null,
): GameState => updateLife(state, { home: { homeId, sinceMonth: state.month, purchase } });

/** Vend la résidence principale et solde son crédit. Le joueur y reste comme locataire. */
export function sellResidence(state: GameState, data: GameData): GameState {
  const { home } = state.privateLife;
  if (!home.purchase) {
    return state;
  }
  const { id: assetId } = requireOnlyAsset(data, 'home');
  const { net, fees, tax } = getHomeProceeds(state, data);
  const sold = recordFlow(
    {
      ...updateLife(state, { home: { ...home, purchase: null } }),
      cash: state.cash + net,
    },
    assetId,
    net,
    { fees, taxes: tax },
  );
  return remember(sold, {
    kind: 'sale',
    assetId,
    gain: getSaleResult(state, sold)?.gain ?? 0,
  });
}

/** Prix de la moitié de l'autre : ce qu'elle vaut, moins sa dette que le joueur reprend, et les frais. */
export function getBuyOutCost(
  { privateLife, market }: GameState,
  data: GameData = GAME_DATA,
): { cost: number; fees: number } {
  const { homeId, purchase } = privateLife.home;
  if (!purchase || purchase.share === 1) {
    return { cost: 0, fees: 0 };
  }
  const { share, loan } = purchase;
  const value = getHomePrice(homeId, market, data) * (1 - share);
  const debt = (getRemainingDebt(loan) * (1 - share)) / share;
  const fees = value * requireOnlyAsset(data, 'home').buyOutFeeRate;
  return { cost: Math.max(0, value - debt) + fees, fees };
}

/** Vrai si la banque accepte que le joueur reprenne seul le crédit du logement acheté à deux. */
export function canBuyOut(state: GameState, data: GameData = GAME_DATA): boolean {
  const { purchase } = state.privateLife.home;
  if (!purchase || purchase.share === 1) {
    return false;
  }
  const otherHalf = (getHomeLoanPayment(state) * (1 - purchase.share)) / purchase.share;
  const { maxDebtRatio } = requireOnlyAsset(data, 'home').loan;
  return (
    otherHalf === 0 ||
    getLoanPayments(state) + otherHalf <= getBankableIncome(state, data) * maxDebtRatio
  );
}

function buyOutPartner(state: GameState, data: GameData): GameState {
  const { home } = state.privateLife;
  if (!home.purchase || home.purchase.share === 1) {
    return state;
  }
  const { share, costBasis, loan } = home.purchase;
  const { cost, fees } = getBuyOutCost(state, data);
  const otherShare = getHomePrice(home.homeId, state.market, data) * (1 - share);
  const purchase: HomePurchase = {
    share: 1,
    costBasis: costBasis + otherShare + fees,
    loan: loan && {
      ...loan,
      terms: { ...loan.terms, principal: loan.terms.principal / share },
    },
  };
  return recordFlow(
    { ...updateLife(state, { home: { ...home, purchase } }), cash: state.cash - cost },
    requireOnlyAsset(data, 'home').id,
    -cost,
    { fees },
  );
}

/** Reloge le foyer si sa vie a changé au point que son logement ne lui convient plus. */
function keepSuitableHome(state: GameState, data: GameData): GameState {
  const { purchase, homeId } = state.privateLife.home;
  const isShared = purchase !== null && purchase.share < 1;
  const next = isShared && !livesTogether(state.privateLife) ? sellResidence(state, data) : state;
  return getHomeError(next, homeId, data, true) === null
    ? next
    : moveTo(sellResidence(next, data), findSuitableHome(next, FALLBACK_HOME, data));
}

function applyMove(
  state: GameState,
  { id, onlyFrom, orBigger = false }: NonNullable<LifeEffect['home']>,
  data: GameData,
): GameState {
  if (onlyFrom !== undefined && state.privateLife.home.homeId !== onlyFrom) {
    return state;
  }
  return moveTo(sellResidence(state, data), orBigger ? findSuitableHome(state, id, data) : id);
}

// ---------------------------------------------------------------------------
// Couple, enfants et voiture
// ---------------------------------------------------------------------------

function changeLove(state: GameState, love: LoveStatus, data: GameData): GameState {
  const { partner, pastPartners } = state.privateLife;
  if (love === state.privateLife.love) {
    return state;
  }
  return updateLife(state, {
    love,
    loveSince: state.month,
    partner:
      love === 'single' ? null : (partner ?? pickFirstName(state, data.privateLife.couple.names)),
    pastPartners: love === 'single' && partner ? [...pastPartners, partner] : pastPartners,
  });
}

/** Donne une voiture au joueur. Une location programme la carte de son dernier mois. */
export function takeCar(
  state: GameState,
  { id, price = 0, leasePayment }: NonNullable<LifeEffect['car']>,
  data: GameData,
): GameState {
  const { month, market } = state;
  const { leaseMonths, returnEventId } = data.privateLife.carRules;
  const lastMonth = month + leaseMonths;
  const isLeased = leasePayment !== undefined;
  const car: Car = {
    carId: id,
    sinceMonth: month,
    price: isLeased ? 0 : price * market.priceLevel,
    lease: isLeased
      ? { monthlyPayment: leasePayment * market.priceLevel, lastMonth }
      : null,
  };
  const leaseReturn: ScheduledEvent = { dueMonth: lastMonth, eventId: returnEventId, hotelIds: [] };
  return {
    ...updateLife(state, { car }),
    scheduledEvents: isLeased ? [...state.scheduledEvents, leaseReturn] : state.scheduledEvents,
  };
}

/** Fait naître l'enfant attendu : il reçoit un prénom, et sa vie programme ses propres cartes. */
export function welcomeChild(state: GameState, data: GameData): GameState {
  const { privateLife, month } = state;
  if (privateLife.expectedBirth === null || privateLife.expectedBirth > month) {
    return state;
  }
  const { names, milestones } = data.privateLife.family;
  const firstName = pickFirstName(state, names);
  const random = createSideRandom(state);
  const stories = milestones.map(
    ({ eventId, minMonths, maxMonths }): ScheduledEvent => ({
      dueMonth: month + minMonths + Math.floor(random.next() * (maxMonths - minMonths + 1)),
      eventId,
      hotelIds: [],
      child: firstName,
    }),
  );
  const born = updateLife(state, {
    expectedBirth: null,
    children: [...privateLife.children, { firstName, birthMonth: month }],
  });
  return remember(
    { ...born, scheduledEvents: [...state.scheduledEvents, ...stories] },
    { kind: 'birth', child: firstName },
  );
}

/** Applique à la vie privée ce qu'un événement ou une démarche y change. */
export function applyLifeEffect(
  state: GameState,
  { love, home, buyOut, car, hasDog, expectsChild, father, abroadMonths }: LifeEffect,
  data: GameData,
): GameState {
  const { month } = state;
  let next = buyOut ? buyOutPartner(state, data) : state;
  if (love) {
    next = changeLove(next, love, data);
  }
  if (car !== undefined) {
    next = car ? takeCar(next, car, data) : updateLife(next, { car: null });
  }
  if (hasDog !== undefined) {
    next = updateLife(next, { dogSince: hasDog ? month : null });
  }
  if (expectsChild) {
    next = updateLife(next, { expectedBirth: month + data.privateLife.family.waitMonths });
  }
  if (father) {
    next = updateLife(next, { father });
  }
  if (abroadMonths !== undefined) {
    next = updateLife(next, { abroadUntil: abroadMonths > 0 ? month + abroadMonths : null });
  }
  return keepSuitableHome(home ? applyMove(next, home, data) : next, data);
}
