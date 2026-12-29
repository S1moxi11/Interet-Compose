import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameState } from '../src/types';

/** localStorage en mémoire : les tests tournent sans navigateur. */
function createMemoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  };
}

/** Recharge le module du store, comme un rechargement de la page. */
async function openGame() {
  vi.resetModules();
  const { useGameStore, SAVE_KEY } = await import('../src/store/gameStore');
  const readSave = (): GameState => JSON.parse(localStorage.getItem(SAVE_KEY)!).state.game;
  return { store: useGameStore, SAVE_KEY, readSave };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

describe('gameStore', () => {
  it('sauvegarde après chaque action et reprend la partie au rechargement', async () => {
    const first = await openGame();
    expect(first.store.getState().nextMonth()).toBeNull();
    expect(first.store.getState().deposit('regulated-savings', 100)).toBeNull();
    const { game } = first.store.getState();
    expect(game.month).toBe(1);
    expect(first.readSave()).toEqual(game);

    const second = await openGame();
    expect(second.store).not.toBe(first.store);
    expect(second.store.getState().game).toEqual(game);
  });

  it('reprend une partie commencée avant l’arrivée de la crypto et des entreprises', async () => {
    const current = await openGame();
    current.store.getState().nextMonth();
    // Recrée la forme exacte d'une sauvegarde de la version 1.
    const { businesses, nextBusinessNumber, history, ...oldGame } = structuredClone(
      current.readSave(),
    );
    delete oldGame.market.prices.crypto;
    const { businessProfit, failedBusinesses, ...oldReport } = oldGame.lastReport!;
    const oldSave = {
      state: { game: { ...oldGame, pendingEventId: null, lastReport: oldReport } },
      version: 1,
    };
    localStorage.setItem(current.SAVE_KEY, JSON.stringify(oldSave));

    const { store, readSave } = await openGame();
    const { game } = store.getState();
    expect(game.month).toBe(1);
    expect(game.cash).toBe(oldGame.cash);
    expect(game.market.prices).toEqual({ ...oldGame.market.prices, crypto: 1_000 });
    expect(game.businesses).toEqual([]);
    expect(game.history).toEqual([]);
    expect(game.lastReport).toMatchObject({ businessProfit: 0, failedBusinesses: [] });
    expect(store.getState().nextMonth()).toBeNull();
    expect(readSave().month).toBe(2);
  });

  it('reprend une partie d’avant les courbes, qui partent alors d’aujourd’hui', async () => {
    const current = await openGame();
    current.store.getState().nextMonth();
    current.store.setState(({ game }) => ({ game: { ...game, pendingEventId: null } }));
    const { history, ...oldGame } = current.readSave();
    localStorage.setItem(
      current.SAVE_KEY,
      JSON.stringify({ state: { game: oldGame }, version: 2 }),
    );

    const { store } = await openGame();
    expect(store.getState().game).toEqual({ ...oldGame, history: [] });
    expect(store.getState().nextMonth()).toBeNull();
    expect(store.getState().game.history.map(({ month }) => month)).toEqual([1]);
  });

  it('recommence une partie neuve et remplace la sauvegarde', async () => {
    const { store, readSave } = await openGame();
    store.getState().nextMonth();
    const oldSeed = store.getState().game.randomStates.market;
    store.getState().restart();
    expect(store.getState().game.month).toBe(0);
    expect(store.getState().game.randomStates.market).not.toBe(oldSeed);
    expect(readSave().month).toBe(0);
  });

  it('renvoie la raison d’un refus sans toucher à la partie', async () => {
    const { store } = await openGame();
    const { game } = store.getState();
    expect(store.getState().buyUnits('world-etf', 100)).toBe('locked-asset');
    expect(store.getState().deposit('regulated-savings', 1e9)).toBe('insufficient-funds');
    expect(store.getState().game).toBe(game);
  });

  it('garde l’issue d’un événement jusqu’à ce que le joueur la ferme', async () => {
    const { store } = await openGame();
    store.setState(({ game }) => ({ game: { ...game, pendingEventId: 'miracle-investment' } }));
    expect(store.getState().nextMonth()).toBe('event-pending');
    expect(store.getState().chooseOption('check')).toBeNull();
    expect(store.getState().resolvedEvent?.title).toBe('Le placement miracle');
    expect(store.getState().game.pendingEventId).toBeNull();
    store.getState().dismissResolvedEvent();
    expect(store.getState().resolvedEvent).toBeNull();
  });

  it.each([
    ['illisible', '{pas du json'],
    ['vide', JSON.stringify({ state: {}, version: 3 })],
    ['sans les prix des actifs', JSON.stringify({ state: { game: { month: 5, cash: 10 } }, version: 3 })],
    ['ancienne et incomplète', JSON.stringify({ state: { game: { month: 5, cash: 10 } }, version: 1 })],
    ['d’une autre version', JSON.stringify({ state: { game: { month: 5 } }, version: 99 })],
  ])('démarre une partie neuve si la sauvegarde est %s', async (_label, content) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    localStorage.setItem('interet-compose-save', content);
    const { store } = await openGame();
    expect(store.getState().game.month).toBe(0);
    expect(store.getState().nextMonth()).toBeNull();
    vi.restoreAllMocks();
  });
});
