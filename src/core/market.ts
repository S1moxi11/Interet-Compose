import type { MarketAsset, MarketPhase, MarketState } from '../types';
import { inflateCost } from './finance';

// ---------------------------------------------------------------------------
// Hasard contrôlé
// ---------------------------------------------------------------------------

export interface RandomGenerator {
  /** Nombre uniforme dans [0, 1[. */
  next(): number;
  /** État à sauvegarder pour reprendre la suite exactement au même endroit. */
  getState(): number;
}

/** Générateur mulberry32 : la même graine donne toujours la même suite. */
export function createRandom(seed: number): RandomGenerator {
  let state = seed >>> 0;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let mixed = Math.imul(state ^ (state >>> 15), state | 1);
      mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
    },
    getState: () => state,
  };
}

/** Tirage d'une loi normale centrée réduite (méthode de Box-Muller). */
export function nextGaussian(random: RandomGenerator): number {
  const radius = Math.sqrt(-2 * Math.log(1 - random.next()));
  return radius * Math.cos(2 * Math.PI * random.next());
}

// ---------------------------------------------------------------------------
// Cycles économiques
// ---------------------------------------------------------------------------

interface PhaseProfile {
  /** Écart mensuel (en logarithme) par rapport à la tendance de long terme. */
  monthlyShock: number;
  volatilityMultiplier: number;
  /** Inflation annuelle vers laquelle l'économie converge pendant cette phase. */
  targetInflation: number;
  /** Probabilité mensuelle de passer à une autre phase. */
  transitions: Partial<Record<MarketPhase, number>>;
}

/**
 * Durées moyennes : expansion 50 mois, krach 2,5 mois, récession 10 mois, reprise 12 mois.
 * Les écarts se compensent sur un cycle complet :
 * 50 × 0,00168 + 0,4 × 2,5 × (−0,12) + 0,6 × 10 × (−0,01) + 12 × 0,008 = 0.
 * Le rendement de long terme d'un actif reste donc celui annoncé dans assets.json.
 */
const PHASE_PROFILES: Record<MarketPhase, PhaseProfile> = {
  expansion: {
    monthlyShock: 0.00168,
    volatilityMultiplier: 1,
    targetInflation: 0.025,
    transitions: { crash: 0.008, recession: 0.012 },
  },
  crash: {
    monthlyShock: -0.12,
    volatilityMultiplier: 1.5,
    targetInflation: 0.01,
    transitions: { recovery: 0.4 },
  },
  recession: {
    monthlyShock: -0.01,
    volatilityMultiplier: 1.3,
    targetInflation: 0.012,
    transitions: { recovery: 0.1 },
  },
  recovery: {
    monthlyShock: 0.008,
    volatilityMultiplier: 1,
    targetInflation: 0.02,
    transitions: { expansion: 1 / 12 },
  },
};

/** Part de l'écart à l'inflation cible rattrapée chaque mois. */
const INFLATION_ADJUSTMENT_SPEED = 0.08;
const INITIAL_INFLATION = 0.022;

export function nextPhase(phase: MarketPhase, random: RandomGenerator): MarketPhase {
  const draw = random.next();
  let threshold = 0;
  for (const [candidate, probability] of Object.entries(PHASE_PROFILES[phase].transitions)) {
    threshold += probability;
    if (draw < threshold) {
      return candidate as MarketPhase;
    }
  }
  return phase;
}

/**
 * Rendement d'un actif sur un mois (0.02 = +2 %).
 * Le tirage est log-normal : un prix ne peut jamais devenir nul ou négatif,
 * et sans hasard ni cycle on retrouve exactement (1 + rendement annuel)^(1/12) − 1.
 */
export function monthlyAssetReturn(
  asset: Pick<MarketAsset, 'annualReturn' | 'annualVolatility' | 'marketSensitivity'>,
  phase: MarketPhase,
  random: RandomGenerator,
): number {
  const { monthlyShock, volatilityMultiplier } = PHASE_PROFILES[phase];
  const trend = Math.log1p(asset.annualReturn) / 12;
  const cycle = asset.marketSensitivity * monthlyShock;
  // La volatilité croît avec la racine carrée du temps, d'où la division par √12.
  const monthlyVolatility = (asset.annualVolatility / Math.sqrt(12)) * volatilityMultiplier;
  return Math.expm1(trend + cycle + monthlyVolatility * nextGaussian(random));
}

export function createMarket(assets: MarketAsset[]): MarketState {
  return {
    phase: 'expansion',
    annualInflation: INITIAL_INFLATION,
    priceLevel: 1,
    prices: Object.fromEntries(assets.map((asset) => [asset.id, asset.initialPrice])),
  };
}

/** Fait avancer l'économie d'un mois : phase, inflation, puis prix de tous les actifs. */
export function advanceMarket(
  market: MarketState,
  assets: MarketAsset[],
  random: RandomGenerator,
): MarketState {
  const phase = nextPhase(market.phase, random);
  const { targetInflation } = PHASE_PROFILES[phase];
  const annualInflation =
    market.annualInflation +
    (targetInflation - market.annualInflation) * INFLATION_ADJUSTMENT_SPEED;

  return {
    phase,
    annualInflation,
    priceLevel: inflateCost(market.priceLevel, annualInflation, 1),
    prices: Object.fromEntries(
      assets.map((asset) => [
        asset.id,
        market.prices[asset.id] * (1 + monthlyAssetReturn(asset, phase, random)),
      ]),
    ),
  };
}
