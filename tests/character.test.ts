import { describe, expect, it } from 'vitest';
import { makeCareerMove } from '../src/core/career';
import {
  createCharacter,
  getDefaultAppearance,
  getGreyShare,
  getStyleBonus,
  getStyleTier,
  getTraitOptions,
  getWornItems,
  isValidAppearance,
  TRAITS,
} from '../src/core/character';
import { advanceMonth, createInitialState } from '../src/core/engine';
import { GAME_DATA } from '../src/core/gameData';
import {
  buyItem,
  chooseAppearance,
  getItemPrice,
  getPrivateMoves,
  wearItem,
} from '../src/core/lifeActions';
import type { GameState, WardrobeSlot } from '../src/types';
import { PLAYER, quietData, refusal, unwrap } from './fixtures';

const { wardrobe, character } = GAME_DATA;
const { appearance: APPEARANCE } = PLAYER;
const start = (overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialState(123, PLAYER, quietData),
  cash: 20_000,
  unlockedLevel: 7,
  ...overrides,
});
const dress = (outfit: string, others: Partial<Record<WardrobeSlot, string>> = {}) => ({
  ...createCharacter(APPEARANCE, outfit),
  worn: { outfit, coat: null, watch: null, accessory: null, ...others },
});
const itemsOf = (slot: WardrobeSlot, style: number) =>
  wardrobe.items.filter((item) => item.slot === slot && item.style === style);

describe('création du personnage', () => {
  it('garde les traits choisis et part avec la tenue de son profil', () => {
    const state = createInitialState(1, { ...PLAYER, profileId: 'student' });
    expect(state.character).toEqual({
      appearance: APPEARANCE,
      ownedItemIds: ['grey-hoodie'],
      worn: { outfit: 'grey-hoodie', coat: null, watch: null, accessory: null },
    });
    // Le personnage a son propre objet : les traits ne se mélangent pas à l'identité.
    expect(state.player).toEqual({ firstName: 'Camille', profileId: 'student', goalId: 'security' });
  });

  it('accepte toute combinaison de traits du jeu, et aucune autre', () => {
    expect(isValidAppearance(getDefaultAppearance())).toBe(true);
    for (const trait of TRAITS) {
      for (const { id } of getTraitOptions(trait)) {
        expect(isValidAppearance({ ...APPEARANCE, [trait]: id }), `${trait} ${id}`).toBe(true);
      }
      expect(isValidAppearance({ ...APPEARANCE, [trait]: 'unknown' }), trait).toBe(false);
    }
    const invalid = { ...PLAYER, appearance: { ...APPEARANCE, skinId: 'blue' } };
    expect(() => createInitialState(1, invalid, quietData)).toThrow(RangeError);
  });

  it('ne change plus jamais de traits une fois la partie lancée', () => {
    const state = start();
    const other = { ...APPEARANCE, skinId: 'ebony', hairColorId: 'red' };
    expect(chooseAppearance(state, other)).toEqual(refusal('appearance-locked'));
    // Seule une ancienne partie, sans visage, laisse le joueur se dessiner : une seule fois.
    const old = { ...state, character: createCharacter(null, 'white-tee') };
    const invalid = { ...APPEARANCE, beardId: 'unknown' };
    expect(chooseAppearance(old, invalid)).toEqual(refusal('unknown-option'));
    const drawn = unwrap(chooseAppearance(old, APPEARANCE)).state;
    expect(drawn.character.appearance).toEqual(APPEARANCE);
    expect(chooseAppearance(drawn, APPEARANCE)).toEqual(refusal('appearance-locked'));
    // Ni un mois, ni un achat n'y touchent.
    const later = unwrap(advanceMonth(unwrap(buyItem(drawn, 'denim-jacket')).state, quietData)).state;
    expect(later.character.appearance).toEqual(APPEARANCE);
  });

  it('grisonne avec l’âge, sans changer de couleur dans la partie', () => {
    const { fromAge, toAge } = character.greying;
    expect([20, fromAge].map((age) => getGreyShare(age))).toEqual([0, 0]);
    expect(getGreyShare((fromAge + toAge) / 2)).toBeCloseTo(0.5, 10);
    expect([toAge, 99].map((age) => getGreyShare(age))).toEqual([1, 1]);
  });
});

describe('garde-robe', () => {
  it('achète avec le vrai argent du joueur, enfile aussitôt, et fait plaisir une fois', () => {
    const state = start({ morale: 50 });
    const [watch] = itemsOf('watch', 2);
    const price = getItemPrice(watch.id, state);
    const next = unwrap(buyItem(state, watch.id)).state;
    expect(next.cash).toBeCloseTo(state.cash - price, 10);
    // Le portefeuille témoin mène la même vie : il paie la même montre.
    expect(next.ledger.passive.savings).toBeCloseTo(state.ledger.passive.savings - price, 10);
    expect(next.morale).toBe(50 + watch.morale);
    expect(next.character.worn.watch).toBe(watch.id);
    expect(next.character.ownedItemIds).toEqual(['white-tee', watch.id]);
    expect(buyItem(next, watch.id)).toEqual(refusal('already-owned'));
    // Les prix suivent l'inflation.
    const expensive = { ...state, market: { ...state.market, priceLevel: 1.5 } };
    expect(getItemPrice(watch.id, expensive)).toBeCloseTo(price * 1.5, 10);
  });

  it('refuse un achat trop cher, trop tôt ou inconnu', () => {
    const [finest] = [...wardrobe.items].sort((a, b) => b.price - a.price);
    expect(buyItem(start({ cash: finest.price - 1 }), finest.id)).toEqual(
      refusal('insufficient-funds'),
    );
    expect(finest.unlockLevel).toBeGreaterThan(1);
    expect(buyItem(start({ cash: 1e6, unlockedLevel: 1 }), finest.id)).toEqual(
      refusal('locked-asset'),
    );
    expect(buyItem(start(), 'crown')).toEqual(refusal('unknown-option'));
    expect(buyItem(start({ status: 'bankrupt' }), 'denim-jacket')).toEqual(refusal('game-over'));
  });

  it('change de tenue gratuitement, mais ne sort jamais sans', () => {
    const state = unwrap(buyItem(start(), 'denim-jacket')).state;
    const bare = unwrap(wearItem(state, 'coat', null)).state;
    expect(bare.character.worn.coat).toBeNull();
    expect(bare.character.ownedItemIds).toContain('denim-jacket');
    expect(unwrap(wearItem(bare, 'coat', 'denim-jacket')).state).toEqual(state);
    expect(wearItem(state, 'outfit', null)).toEqual(refusal('unknown-option'));
    expect(wearItem(state, 'watch', 'denim-jacket')).toEqual(refusal('unknown-option'));
    const [unowned] = itemsOf('coat', 4);
    expect(wearItem(state, 'coat', unowned.id)).toEqual(refusal('not-owned'));
  });

  it('juge l’allure sur la tenue, que deux belles pièces relèvent d’un cran', () => {
    const [casual] = itemsOf('outfit', 1);
    const [suit] = itemsOf('outfit', 3);
    const [gala] = itemsOf('outfit', 4);
    const [watch] = itemsOf('watch', 4);
    const [accessory] = itemsOf('accessory', 4);
    expect(getStyleTier(dress(casual.id))).toBe(1);
    // Une montre en or sur un tee-shirt ne trompe personne ; deux belles pièces, un peu.
    expect(getStyleTier(dress(casual.id, { watch: watch.id }))).toBe(1);
    expect(getStyleTier(dress(casual.id, { watch: watch.id, accessory: accessory.id }))).toBe(2);
    expect(getStyleTier(dress(suit.id, { watch: watch.id, accessory: accessory.id }))).toBe(4);
    expect(getStyleTier(dress(gala.id, { watch: watch.id, accessory: accessory.id }))).toBe(4);
    expect(getWornItems(dress(suit.id, { watch: watch.id }))).toEqual([suit, watch]);
  });

  it('aide un peu au travail et en amour, jamais plus que la tenue ne le mérite', () => {
    const [casual, , , gala] = [1, 2, 3, 4].map((style) => itemsOf('outfit', style)[0]);
    const plain = start({ character: dress(casual.id) });
    const dressed = start({ character: dress(gala.id) });
    const bonus = getStyleBonus(dressed.character);
    expect(getStyleBonus(plain.character)).toBe(0);
    expect(bonus).toBeGreaterThan(0);
    const chanceToMeet = (state: GameState) =>
      getPrivateMoves(state, quietData).find(({ move }) => move.id === 'meet')!.chance;
    expect(chanceToMeet(dressed) - chanceToMeet(plain)).toBeCloseTo(bonus, 10);

    // Au travail : mêmes tirages, quelques augmentations de plus sur beaucoup de tentatives.
    const countRaises = (state: GameState) =>
      Array.from({ length: 400 }, (_, seed) =>
        unwrap(
          makeCareerMove(
            { ...state, month: 24, randomStates: { ...state.randomStates, life: seed * 7_919 } },
            'ask-raise',
          ),
        ).state.baseSalary > state.baseSalary,
      ).filter(Boolean).length;
    expect(countRaises(dressed)).toBeGreaterThan(countRaises(plain));
  });
});
