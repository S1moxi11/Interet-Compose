import { describe, expect, it } from 'vitest';
import { TRAITS, getTraitOptions } from '../src/core/character';
import { GAME_DATA } from '../src/core/gameData';
import type { StyleTier, WardrobeSlot } from '../src/types';
import { expectCleanText, expectValidEffect, ids, isRate } from './dataChecks';

// Vie privée, personnage et garde-robe : TypeScript ne vérifie pas le contenu de leurs JSON.

const { privateLife, character, wardrobe, events, profiles, assets } = GAME_DATA;
const { couple, family, homes, renting, cars, carRules, lifestyles, dog, moves } = privateLife;

const isSorted = (values: number[]) =>
  values.every((value, index) => index === 0 || value >= values[index - 1]);

describe('privateLife.json', () => {
  it('donne un identifiant et des textes propres à chaque logement, voiture et train de vie', () => {
    for (const list of [homes, cars, lifestyles, moves]) {
      expect(new Set(ids(list)).size).toBe(list.length);
      for (const { id, name, description } of list) {
        expectCleanText(name, id);
        expectCleanText(description, id);
        expect(name.length, id).toBeLessThanOrEqual(32);
        expect(description.length, id).toBeLessThanOrEqual(150);
      }
    }
  });

  it('propose assez de prénoms pour toute une vie, chacun utilisable par n’importe qui', () => {
    expect(new Set(couple.names).size).toBe(couple.names.length);
    expect(new Set(family.names).size).toBe(family.names.length);
    expect(couple.names.length).toBeGreaterThanOrEqual(12);
    // Assez pour une fratrie complète, même quand des adultes portent déjà les mêmes prénoms.
    expect(family.names.length).toBeGreaterThanOrEqual(family.maxChildren + 8);
  });

  it('va du toit le moins cher au plus beau, sans logement parfait', () => {
    const tenants = homes.filter(({ tenure }) => tenure === 'tenant');
    expect(ids(homes)).toEqual([
      ...['parents', 'student-room', 'flatshare', 'studio'],
      ...['apartment', 'cottage', 'house', 'penthouse'],
    ]);
    for (const { id, capacity, monthlyRent, purchase, tenure } of homes) {
      expect(capacity, id).toBeGreaterThanOrEqual(1);
      expect(monthlyRent, id).toBeGreaterThan(0);
      // Seul un logement que l'on loue vraiment peut s'acheter.
      expect(purchase !== undefined, id).toBe(tenure === 'tenant');
      if (purchase) {
        // Ni cadeau ni piège : le loyer annuel, charges déduites, fait 3 à 5 % du prix.
        const yieldRate = ((monthlyRent - purchase.monthlyCharges) * 12) / purchase.price;
        expect(yieldRate, id).toBeGreaterThan(0.026);
        expect(yieldRate, id).toBeLessThan(0.05);
      }
    }
    // Plus cher rend plus heureux, à surface égale : le reste est affaire de goût.
    const [studio, apartment, , house, penthouse] = tenants;
    expect(isSorted([studio, apartment, house, penthouse].map(({ morale }) => morale))).toBe(true);
    // Une famille nombreuse trouve toujours où se loger.
    const largest = Math.max(...homes.map(({ capacity }) => capacity));
    expect(largest).toBeGreaterThanOrEqual(3 + family.maxChildren);
  });

  it('fait payer la voiture, le confort et les enfants à leur juste prix', () => {
    expect(isSorted(cars.map(({ price }) => price))).toBe(true);
    expect(isSorted(cars.map(({ monthlyCost }) => monthlyCost))).toBe(true);
    expect(isSorted(cars.map(({ morale }) => morale))).toBe(true);
    for (const { id, price, leasePayment } of cars) {
      // Louer quatre ans coûte plus que la valeur perdue par la même voiture achetée.
      const lost = 1 - (1 - carRules.firstYearLoss) * (1 - carRules.annualLoss) ** 3;
      expect(leasePayment * carRules.leaseMonths, id).toBeGreaterThan(price * lost);
    }
    expect(isRate(carRules.firstYearLoss) && isRate(carRules.annualLoss)).toBe(true);
    expect(isRate(carRules.leaseExitShare)).toBe(true);

    expect(isSorted(lifestyles.map(({ dailyFactor }) => dailyFactor))).toBe(true);
    expect(isSorted(lifestyles.map(({ morale }) => morale))).toBe(true);
    expect(lifestyles.find(({ id }) => id === 'balanced')).toMatchObject({
      dailyFactor: 1,
      morale: 0,
    });

    expect(family.costs.at(-1)?.untilAge).toBe(family.adultAge);
    expect(isSorted(family.costs.map(({ untilAge }) => untilAge))).toBe(true);
    expect(family.soloCostRate).toBeGreaterThan(1);
    expect(dog.monthlyCost).toBeGreaterThan(0);
    expect(isRate(couple.housingShare) && isRate(couple.dailyShare)).toBe(true);
    expect(renting.incomeMultiple).toBe(3);
  });

  it('programme des cartes qui existent', () => {
    for (const { eventId, minMonths, maxMonths } of family.milestones) {
      expect(ids(events)).toContain(eventId);
      expect(minMonths).toBeLessThanOrEqual(maxMonths);
    }
    expect(ids(events)).toContain(carRules.returnEventId);
  });

  it.each(moves.map((move) => [move.id, move] as const))('la démarche %s est valide', (_id, move) => {
    expect(move.chance).toBeGreaterThan(0);
    expect(move.chance).toBeLessThanOrEqual(1);
    expect(move.failures.length > 0).toBe(move.chance < 1);
    expect(Number.isInteger(move.cooldownMonths) && move.cooldownMonths > 0).toBe(true);
    for (const outcomes of [move.successes, move.failures].filter(({ length }) => length > 0)) {
      expect(outcomes.reduce((sum, { probability }) => sum + probability, 0)).toBeCloseTo(1, 10);
      for (const { text, effects, followUps = [] } of outcomes) {
        expectCleanText(text, move.id);
        effects.forEach(expectValidEffect);
        for (const { eventId } of followUps) {
          expect(ids(events), move.id).toContain(eventId);
        }
      }
    }
  });

  it('installe chaque profil dans un logement, une voiture et une tenue qui existent', () => {
    for (const { id, homeId, carId, outfitId, monthlyExpenses } of profiles) {
      const home = homes.find((candidate) => candidate.id === homeId);
      const car = cars.find((candidate) => candidate.id === carId);
      expect(home, id).toBeDefined();
      expect(car !== undefined, id).toBe(carId !== null);
      expect(wardrobe.items.find((item) => item.id === outfitId), id).toMatchObject({
        slot: 'outfit',
        unlockLevel: 1,
      });
      // Une fois le toit et la voiture payés, il reste de quoi vivre.
      const daily = monthlyExpenses - home!.monthlyRent - (car?.monthlyCost ?? 0);
      expect(daily, id).toBeGreaterThan(550);
    }
  });

  it('laisse la résidence principale suivre le prix de l’immobilier', () => {
    const [home] = assets.filter((asset) => asset.kind === 'home');
    expect(home.unlockLevel).toBe(3);
    expect(home.notaryFeeRate).toBeGreaterThan(home.resaleFeeRate);
  });
});

describe('character.json', () => {
  it('propose plusieurs choix pour chaque trait, avec les couleurs à dessiner', () => {
    for (const trait of TRAITS) {
      const options = getTraitOptions(trait);
      expect(options.length, trait).toBeGreaterThanOrEqual(3);
      expect(new Set(ids(options)).size, trait).toBe(options.length);
      for (const { id, name } of options) {
        expectCleanText(name, `${trait} ${id}`);
      }
    }
    const colors = [character.skins, character.hairColors, character.eyeColors].flat();
    for (const { id, colors: shades } of colors) {
      expect(shades?.length, id).toBeGreaterThanOrEqual(1);
      expect(shades?.every((shade) => /^#[0-9A-F]{6}$/i.test(shade)), id).toBe(true);
    }
  });

  it('grisonne lentement, entre la quarantaine et la vieillesse', () => {
    const { fromAge, toAge, color } = character.greying;
    expect(fromAge).toBeGreaterThanOrEqual(40);
    expect(toAge - fromAge).toBeGreaterThanOrEqual(20);
    expect(color).toMatch(/^#[0-9A-F]{6}$/i);
  });
});

describe('wardrobe.json', () => {
  const { items, chanceBonus } = wardrobe;
  const inSlot = (slot: WardrobeSlot) => items.filter((item) => item.slot === slot);

  it('décrit chaque vêtement, son prix et ses couleurs', () => {
    expect(new Set(ids(items)).size).toBe(items.length);
    for (const { id, name, description, price, morale, colors } of items) {
      expectCleanText(name, id);
      expectCleanText(description, id);
      expect(name.length, id).toBeLessThanOrEqual(32);
      expect(description.length, id).toBeLessThanOrEqual(110);
      expect(price, id).toBeGreaterThanOrEqual(0);
      // Un plaisir, jamais un remède : aucun achat ne remonte un moral en berne à lui seul.
      expect(morale, id).toBeGreaterThanOrEqual(0);
      expect(morale, id).toBeLessThanOrEqual(6);
      expect(colors.every((color) => /^#[0-9A-F]{6}$/i.test(color)), id).toBe(true);
    }
  });

  it('va du décontracté à l’exception, pour chaque emplacement', () => {
    expect(new Set(inSlot('outfit').map(({ style }) => style))).toEqual(new Set([1, 2, 3, 4]));
    for (const slot of ['outfit', 'coat', 'watch', 'accessory'] as const) {
      expect(inSlot(slot).length, slot).toBeGreaterThanOrEqual(4);
      // Plus chic coûte plus cher, en moyenne.
      const priceOf = (style: StyleTier) => {
        const prices = inSlot(slot).flatMap((item) => (item.style === style ? item.price : []));
        return prices.reduce((total, price) => total + price, 0) / prices.length;
      };
      const styles = [...new Set(inSlot(slot).map(({ style }) => style))].sort();
      expect(isSorted(styles.map(priceOf)), slot).toBe(true);
    }
  });

  it('ouvre de nouvelles pièces au fil des niveaux', () => {
    const levels = items.map(({ unlockLevel }) => unlockLevel);
    expect(levels.filter((level) => level === 1).length).toBeGreaterThanOrEqual(8);
    expect(Math.max(...levels)).toBeGreaterThanOrEqual(5);
  });

  it('aide un peu, jamais beaucoup, à convaincre les autres', () => {
    const bonuses = Object.values(chanceBonus);
    expect(bonuses[0]).toBe(0);
    expect(isSorted(bonuses)).toBe(true);
    expect(Math.max(...bonuses)).toBeLessThanOrEqual(0.05);
  });
});
