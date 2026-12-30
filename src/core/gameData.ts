import assetsJson from '../data/assets.json';
import careersJson from '../data/careers.json';
import eventsJson from '../data/events.json';
import goalsJson from '../data/goals.json';
import hotelEventsJson from '../data/hotelEvents.json';
import hotelsJson from '../data/hotels.json';
import profilesJson from '../data/profiles.json';
import retirementRules from '../data/retirement.json';
import type {
  AssetDefinition,
  CareerData,
  GameData,
  HotelData,
  LifeEvent,
  LifeGoal,
  MarketAsset,
  StartingProfile,
} from '../types';

/** Contenu officiel du jeu. Les tests peuvent passer leurs propres données aux fonctions. */
export const GAME_DATA: GameData = {
  assets: assetsJson as AssetDefinition[],
  events: [...eventsJson, ...hotelEventsJson] as LifeEvent[],
  profiles: profilesJson as StartingProfile[],
  goals: goalsJson as LifeGoal[],
  careers: careersJson as CareerData,
  retirement: retirementRules,
  // Le JSON décrit des listes là où les types attendent des paires (« roomRange »).
  hotels: hotelsJson as unknown as HotelData,
};

export type AssetOfKind<K extends AssetDefinition['kind']> = Extract<AssetDefinition, { kind: K }>;

export function findAsset<K extends AssetDefinition['kind']>(
  data: GameData,
  assetId: string,
  kind: K,
): AssetOfKind<K> | undefined {
  return data.assets.find(
    (asset): asset is AssetOfKind<K> => asset.id === assetId && asset.kind === kind,
  );
}

/** Comme findAsset, pour un actif déjà détenu : son absence serait une erreur de données. */
export function requireAsset<K extends AssetDefinition['kind']>(
  data: GameData,
  assetId: string,
  kind: K,
): AssetOfKind<K> {
  const asset = findAsset(data, assetId, kind);
  if (!asset) {
    throw new Error(`Unknown ${kind} asset: ${assetId}`);
  }
  return asset;
}

/** Actif dont il n'existe qu'un modèle dans le jeu. */
export function requireOnlyAsset<K extends 'checking' | 'pea' | 'hotelGroup'>(
  data: GameData,
  kind: K,
): AssetOfKind<K> {
  const asset = data.assets.find((candidate): candidate is AssetOfKind<K> => candidate.kind === kind);
  if (!asset) {
    throw new Error(`Game data must define a ${kind} asset`);
  }
  return asset;
}

export const getMarketAssets = (data: GameData): MarketAsset[] =>
  data.assets.filter((asset) => asset.kind === 'security' || asset.kind === 'realEstate');
