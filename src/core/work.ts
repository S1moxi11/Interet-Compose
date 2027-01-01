import type { GameData, GameState, WorkStatus } from '../types';
import { getPlan, isLaunching } from './business';
import { clamp, sum } from './common';
import { GAME_DATA, requireAsset } from './gameData';
import { getPrivateMorale } from './privateLife';

// Vie professionnelle du moment : temps de travail, revenus, et ce que la banque en retient.

/** Sans événement, le moral revient lentement vers ce niveau, que la vie privée déplace. */
export const MORALE_BASELINE = 60;
const BASELINE_RANGE = { min: 25, max: 85 };

/** Les banques ne comptent que 70 % des loyers dans les revenus d'un emprunteur. */
const RENT_SHARE_IN_DEBT_RATIO = 0.7;

/**
 * Régularité des revenus du travail et part que la banque accepte de compter pour un crédit.
 * Avec une volatilité de 0,35, huit mois sur dix se situent entre 60 % et 147 % de la moyenne.
 */
export const WORK_RULES: Record<WorkStatus, { incomeVolatility: number; bankableShare: number }> =
  {
    student: { incomeVolatility: 0, bankableShare: 0 },
    employee: { incomeVolatility: 0, bankableShare: 1 },
    freelance: { incomeVolatility: 0.35, bankableShare: 0.7 },
    // Sans salaire ni bilans solides, une jeune entreprise ne rassure pas la banque.
    founder: { incomeVolatility: 0, bankableShare: 0 },
  };

/** Part de son travail que le joueur assure en ce moment : une maladie ou un congé la réduisent. */
export const getWorkCapacity = ({ modifiers }: GameState): number =>
  modifiers.reduce((capacity, { salaryRate }) => capacity * (1 + salaryRate), 1);

/** Ce que l'entreprise du joueur lui laisse de son salaire, et le moral qu'elle lui donne. */
function getBusinessLife(
  { businesses }: GameState,
  data: GameData,
): { salaryShare: number; moraleBaseline: number } {
  const [business] = businesses;
  if (!business) {
    return { salaryShare: 1, moraleBaseline: MORALE_BASELINE };
  }
  const asset = requireAsset(data, business.assetId, 'business');
  const { launchSalaryShare, salaryShare, launchMorale, morale } = getPlan(business, asset);
  return isLaunching(business, asset)
    ? { salaryShare: launchSalaryShare, moraleBaseline: launchMorale }
    : { salaryShare, moraleBaseline: morale };
}

/** Moral habituel du joueur : son travail en donne le niveau, sa vie privée le déplace. */
export const getMoraleBaseline = (state: GameState, data: GameData = GAME_DATA): number =>
  clamp(
    getBusinessLife(state, data).moraleBaseline + getPrivateMorale(state, data),
    BASELINE_RANGE.min,
    BASELINE_RANGE.max,
  );

/** Part de son salaire que le joueur touche : son entreprise peut lui prendre du temps de travail. */
export const getSalaryShare = (state: GameState, data: GameData = GAME_DATA): number =>
  getBusinessLife(state, data).salaryShare;

/**
 * Revenus du travail attendus le mois prochain, avant impôt et variations temporaires comprises.
 * Pour un indépendant, c'est une moyenne : le montant réel est tiré au sort chaque mois.
 */
export const getMonthlySalary = (state: GameState, data: GameData = GAME_DATA): number =>
  state.baseSalary * getWorkCapacity(state) * getSalaryShare(state, data);

/** Revenus que la banque accepte de compter : le salaire sûr, et 70 % des loyers de ces biens. */
export function getBankableIncome(
  state: GameState,
  data: GameData = GAME_DATA,
  rentedAssetIds: string[] = state.properties.map(({ assetId }) => assetId),
): number {
  const rents = rentedAssetIds.map(
    (id) => requireAsset(data, id, 'realEstate').monthlyRent * state.market.priceLevel,
  );
  return (
    getMonthlySalary(state, data) * WORK_RULES[state.workStatus].bankableShare +
    sum(rents) * RENT_SHARE_IN_DEBT_RATIO
  );
}
