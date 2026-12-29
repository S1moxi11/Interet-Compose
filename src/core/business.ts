import type { Business, BusinessAsset, BusinessStage, MarketPhase } from '../types';
import { monthlyAssetReturn, nextGaussian, type RandomGenerator } from './market';

const interpolate = (start: number, end: number, ratio: number): number =>
  start + (end - start) * ratio;

/** Avancement du lancement : 0 à la création, 1 quand l'activité tourne normalement. */
const getMaturity = (business: Business, asset: BusinessAsset): number =>
  Math.min(1, business.monthsActive / asset.rampUpMonths);

const getStage = (business: Business, asset: BusinessAsset): BusinessStage =>
  business.monthsActive < asset.earlyStage.durationMonths ? asset.earlyStage : asset.matureStage;

/** Bénéfice moyen à attendre ce mois-ci, avant les bonnes et mauvaises surprises. */
export function getExpectedProfit(business: Business, asset: BusinessAsset): number {
  const ratio = interpolate(asset.launchProfitRatio, 1, getMaturity(business, asset));
  return business.normalMonthlyProfit * ratio;
}

/** Prix de vente avant frais et impôt : un multiple du bénéfice annuel, réduit au lancement. */
export function getBusinessValue(business: Business, asset: BusinessAsset): number {
  const ratio = interpolate(asset.launchValueRatio, 1, getMaturity(business, asset));
  return business.normalMonthlyProfit * 12 * asset.valuationMultiple * ratio;
}

/** Probabilité qu'une entreprise ferme dans les `months` mois qui suivent sa création. */
export function getFailureRisk(asset: BusinessAsset, months: number): number {
  const earlyMonths = Math.min(months, asset.earlyStage.durationMonths);
  const survival =
    (1 - asset.earlyStage.monthlyFailureRate) ** earlyMonths *
    (1 - asset.matureStage.monthlyFailureRate) ** (months - earlyMonths);
  return 1 - survival;
}

/** Fait vivre l'entreprise un mois. `business` vaut null si elle a fermé. */
export function advanceBusiness(
  business: Business,
  asset: BusinessAsset,
  phase: MarketPhase,
  random: RandomGenerator,
): { business: Business | null; profit: number } {
  const stage = getStage(business, asset);
  if (random.next() < stage.monthlyFailureRate) {
    // Responsabilité limitée : le joueur perd sa mise, pas davantage.
    return { business: null, profit: 0 };
  }

  const surprise = business.normalMonthlyProfit * asset.profitVolatility * nextGaussian(random);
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
