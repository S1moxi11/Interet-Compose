import { GAME_DATA } from '../src/core/engine';
import type { GameData, Player, StartingProfile } from '../src/types';

/** Salarié sans bonus ni malus : les autres tests ne dépendent pas de l'équilibrage des profils. */
const PLAIN_PROFILE: StartingProfile = {
  id: 'plain',
  name: 'Test',
  age: 22,
  description: 'Test',
  workStatus: 'employee',
  cash: 1_500,
  monthlyIncome: 1_800,
  monthlyExpenses: 1_300,
  morale: 60,
  bonus: 'Aucun',
  malus: 'Aucun',
  effects: [],
};

export const PLAYER: Player = {
  firstName: 'Camille',
  avatarId: 'compass',
  profileId: PLAIN_PROFILE.id,
  goalId: 'security',
};

/** Mêmes actifs que le jeu, sans événement aléatoire ; `effects` sont les effets de départ. */
export const quietDataWith = (profile: Partial<StartingProfile> = {}): GameData => ({
  ...GAME_DATA,
  events: [],
  profiles: [{ ...PLAIN_PROFILE, ...profile }],
});

export const quietData = quietDataWith();
