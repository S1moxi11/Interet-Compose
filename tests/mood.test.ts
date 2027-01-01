import { describe, expect, it } from 'vitest';
import { createInitialState } from '../src/core/engine';
import { GAME_DATA } from '../src/core/gameData';
import { getEventMood, getMood, getOutcomeMood, LOW_MORALE } from '../src/core/mood';
import type { Business, EventEffect, GameState } from '../src/types';
import { PLAYER, quietData } from './fixtures';

const start = createInitialState(1, PLAYER, quietData);
const moodOf = (changes: Partial<GameState>) => getMood({ ...start, ...changes }, quietData);
/** Une issue parmi plusieurs : le joueur ne connaît pas encore la suite. */
const outcomeMood = (...effects: EventEffect[]) => getOutcomeMood({ probability: 0.5, effects });
const certainMood = (...effects: EventEffect[]) => getOutcomeMood({ probability: 1, effects });

describe('humeur de tous les jours', () => {
  const crash = { ...start.market, phase: 'crash' as const };
  const holdings = { 'world-etf': { units: 10, costBasis: 1_000 } };

  it('suit le moral', () => {
    expect(moodOf({ morale: 60 })).toBe('serene');
    expect(moodOf({ morale: 80 })).toBe('joyful');
    expect(moodOf({ morale: LOW_MORALE })).toBe('stressed');
    expect(moodOf({ morale: LOW_MORALE + 1 })).toBe('serene');
  });

  it('se crispe à découvert, même avec un très bon moral', () => {
    expect(moodOf({ morale: 95, cash: -1 })).toBe('stressed');
  });

  it('accuse le coup pendant un krach, seulement si le joueur a des titres', () => {
    expect(moodOf({ market: crash })).toBe('serene');
    expect(moodOf({ market: crash, holdings })).toBe('shocked');
    const pea = { openedMonth: 0, deposits: 1_000, costBasis: 1_000, cash: 0, holdings };
    expect(moodOf({ market: crash, pea })).toBe('shocked');
  });

  it('accuse le coup quand une entreprise ferme ou en cas de faillite', () => {
    const lastReport = { failedBusinesses: [{} as Business] } as GameState['lastReport'];
    expect(moodOf({ lastReport })).toBe('shocked');
    expect(moodOf({ status: 'bankrupt', morale: 100 })).toBe('shocked');
  });
});

describe('humeur devant une carte', () => {
  it('dépend du ton de la carte', () => {
    expect(getEventMood('routine')).toBe('thoughtful');
    expect(getEventMood('opportunity')).toBe('joyful');
    expect(getEventMood('crisis')).toBe('shocked');
  });

  it('suit d’abord le moral de l’issue', () => {
    expect(outcomeMood({ morale: 5, cash: -500 })).toBe('joyful');
    expect(outcomeMood({ morale: -3 })).toBe('stressed');
    // Une petite contrariété fait seulement réfléchir, même si elle coûte de l'argent.
    expect(outcomeMood({ morale: -2 })).toBe('thoughtful');
    expect(outcomeMood({ morale: -2, cash: 100 })).toBe('thoughtful');
    expect(outcomeMood({ morale: -2, cash: -100 })).toBe('thoughtful');
    // Un petit plaisir payé n'inquiète pas.
    expect(outcomeMood({ morale: 2, cash: -100 })).toBe('serene');
    expect(outcomeMood({ morale: 2 })).toBe('joyful');
    expect(outcomeMood({ morale: -6 }, { morale: -4 })).toBe('shocked');
  });

  it('puis l’argent', () => {
    expect(outcomeMood()).toBe('serene');
    expect(outcomeMood({ cash: 200 })).toBe('joyful');
    expect(outcomeMood({ monthlyExpenses: 40 })).toBe('thoughtful');
    expect(outcomeMood({ cash: -300, monthlyExpenses: -20 })).toBe('thoughtful');
  });

  it('et ce que l’hôtel y gagne ou y perd', () => {
    expect(outcomeMood({ hotel: { nights: -2 } })).toBe('thoughtful');
    expect(outcomeMood({ hotel: { nights: -9 } })).toBe('stressed');
    expect(outcomeMood({ hotel: { rating: -0.3 } })).toBe('stressed');
    expect(outcomeMood({ hotel: { nights: -2.5, rating: 0.1 } })).toBe('serene');
    expect(outcomeMood({ hotel: { nights: -2.5, rating: 0.2 } })).toBe('joyful');
    expect(outcomeMood({ hotel: { nights: -4, demandRate: 0.1, demandMonths: 12 } })).toBe('joyful');
  });

  it('ne trahit jamais un effet encore caché', () => {
    expect(outcomeMood({ morale: 5 }, { delayMonths: 6, morale: -30 })).toBe('joyful');
    expect(outcomeMood({ delayMonths: 6, cash: -900 })).toBe('serene');
    expect(outcomeMood({ hotel: { nights: -7 } }, { delayMonths: 6, hotel: { nights: 9 } })).toBe(
      'stressed',
    );
  });

  it('se réjouit d’un investissement dont la carte annonçait déjà les gains', () => {
    expect(certainMood({ hotel: { nights: -7 } }, { delayMonths: 12, hotel: { nights: 11 } })).toBe(
      'joyful',
    );
    expect(certainMood({ delayMonths: 6, cash: -900 })).toBe('thoughtful');
  });

  it('montre tous les visages dans les vraies cartes', () => {
    const moods = GAME_DATA.events.flatMap(({ choices }) =>
      choices.flatMap(({ outcomes }) => outcomes.map(getOutcomeMood)),
    );
    for (const mood of ['serene', 'joyful', 'thoughtful', 'stressed', 'shocked']) {
      expect(moods).toContain(mood);
    }
  });
});
