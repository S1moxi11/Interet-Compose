import type {
  Business,
  BusinessAsset,
  BusinessPlan,
  BusinessStage,
  MarketPhase,
} from '../types';
import { monthlyAssetReturn, nextGaussian, type RandomGenerator } from './market';

const interpolate = (start: number, end: number, ratio: number): number =>
  start + (end - start) * ratio;

/** Règles de l'entreprise selon le temps que le joueur y consacre. */
export const getPlan = ({ commitment }: Business, asset: BusinessAsset): BusinessPlan =>
  asset.commitments[commitment];

/** Avancement du lancement : 0 à la création, 1 quand l'activité tourne normalement. */
const getMaturity = ({ monthsActive }: Business, { rampUpMonths }: BusinessPlan): number =>
  Math.min(1, monthsActive / rampUpMonths);

export const isLaunching = (business: Business, asset: BusinessAsset): boolean =>
  getMaturity(business, getPlan(business, asset)) < 1;

const getStage = (
  { monthsActive }: Business,
  { earlyStage, matureStage }: BusinessPlan,
): BusinessStage => (monthsActive < earlyStage.durationMonths ? earlyStage : matureStage);

/** Bénéfice moyen à attendre ce mois-ci, avant les bonnes et mauvaises surprises. */
export function getExpectedProfit(business: Business, asset: BusinessAsset): number {
  const plan = getPlan(business, asset);
  const ratio = interpolate(plan.launchProfitRatio, 1, getMaturity(business, plan));
  return business.normalMonthlyProfit * ratio;
}

/** Prix de vente avant frais et impôt : un multiple du bénéfice annuel, réduit au lancement. */
export function getBusinessValue(business: Business, asset: BusinessAsset): number {
  const plan = getPlan(business, asset);
  const ratio = interpolate(plan.launchValueRatio, 1, getMaturity(business, plan));
  return business.normalMonthlyProfit * 12 * plan.valuationMultiple * ratio;
}

/** Probabilité qu'une entreprise ferme dans les `months` mois qui suivent sa création. */
export function getFailureRisk(
  { earlyStage, matureStage }: Pick<BusinessPlan, 'earlyStage' | 'matureStage'>,
  months: number,
): number {
  const earlyMonths = Math.min(months, earlyStage.durationMonths);
  const survival =
    (1 - earlyStage.monthlyFailureRate) ** earlyMonths *
    (1 - matureStage.monthlyFailureRate) ** (months - earlyMonths);
  return 1 - survival;
}

/** Fait vivre l'entreprise un mois. `business` vaut null si elle a fermé. */
export function advanceBusiness(
  business: Business,
  asset: BusinessAsset,
  phase: MarketPhase,
  random: RandomGenerator,
): { business: Business | null; profit: number } {
  const plan = getPlan(business, asset);
  const stage = getStage(business, plan);
  if (random.next() < stage.monthlyFailureRate) {
    // Responsabilité limitée : le joueur perd sa mise, pas davantage.
    return { business: null, profit: 0 };
  }

  const surprise = business.normalMonthlyProfit * plan.profitVolatility * nextGaussian(random);
  const growth = monthlyAssetReturn(
    {
      annualReturn: stage.annualGrowth,
      annualVolatility: stage.annualVolatility,
      marketSensitivity: asset.marketSensitivity,
    },
    phase,
    random,
  );
  return {
    business: {
      ...business,
      monthsActive: business.monthsActive + 1,
      normalMonthlyProfit: business.normalMonthlyProfit * (1 + growth),
    },
    profit: getExpectedProfit(business, asset) + surprise,
  };
}
