import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createInitialState } from '../src/core/engine';
import { GAME_DATA } from '../src/core/gameData';
import type { EventEffect, GameState, PrivateLife } from '../src/types';
import { EventModal, OutcomeModal } from '../src/ui/EventModal';
import { formatEuros } from '../src/ui/format';
import { createOwner, PLAYER } from './fixtures';

const start = createInitialState(7, { ...PLAYER, profileId: 'first-job' });

const showCard = (
  eventId: string,
  changes: Partial<GameState> = {},
  life: Partial<PrivateLife> = {},
): string =>
  renderToStaticMarkup(
    createElement(EventModal, {
      game: {
        ...start,
        cash: 10_000,
        ...changes,
        privateLife: { ...start.privateLife, ...life },
        pendingEventId: eventId,
      },
      onPostpone: () => {},
    }),
  );

const showOutcome = (...effects: EventEffect[]): string =>
  renderToStaticMarkup(
    createElement(OutcomeModal, {
      resolved: {
        title: 'Un test',
        scene: { decor: 'home', prop: 'receipt' },
        outcome: { probability: 1, text: 'Une issue.', effects },
        before: start,
      },
      game: start,
    }),
  );

/** À la tête d'un hôtel, avec une carte en attente. */
const showToOwner = (eventId: string): string => {
  const { privateLife } = start;
  const pending = { pendingEventId: eventId, pendingEventHotelIds: ['hotel-1'] };
  return renderToStaticMarkup(
    createElement(EventModal, {
      game: createOwner({}, { ...pending, privateLife }),
      onPostpone: () => {},
    }),
  );
};

const CITY_CAR = { carId: 'city', sinceMonth: 0, price: 9_000, lease: null };

const count = (markup: string, text: string): number => markup.split(text).length - 1;

describe('fenêtre d’une carte', () => {
  it('ne s’affiche que si un événement attend', () => {
    const game = { ...start, pendingEventId: null };
    expect(renderToStaticMarkup(createElement(EventModal, { game, onPostpone: () => {} }))).toBe('');
  });

  it('ne propose que les choix qui conviennent à la vie du joueur', () => {
    // La carte a une option de rachat par modèle de voiture : une seule concerne le joueur.
    const lease = { monthlyPayment: 190, lastMonth: 0 };
    const car = { carId: 'sedan', sinceMonth: 0, price: 0, lease };
    const card = showCard('lease-return', { cash: 40_000 }, { car });
    expect(count(card, 'Racheter la voiture')).toBe(1);
    expect(card).toContain(formatEuros(-14_000).replace('-', '−'));
  });

  it('appelle chacun par son prénom', () => {
    const life = { love: 'dating', partner: 'Alix', loveSince: 0 } as const;
    const card = showCard('moving-in', {}, life);
    expect(card).toContain('Alix');
    expect(card).not.toMatch(/[{}]/);
  });

  it('montre ce que chaque choix laisse sur le compte', () => {
    const { priceLevel } = start.market;
    const card = showCard('engine-failure', {}, { car: CITY_CAR });
    expect(card).toContain('Il te restera');
    expect(card).toContain(formatEuros(10_000 - 2_200 * priceLevel));
  });

  it('grise un choix trop cher, et dit comment le payer', () => {
    const card = showCard('engine-failure', { cash: 0 }, { car: CITY_CAR });
    expect(card).toContain('Dépasse ton découvert autorisé');
    expect(card).toContain('retirer de l’argent de ton livret');
    expect(card).toContain('disabled=""');
  });

  it('règle les ennuis d’un hôtel avec l’argent du groupe', () => {
    const card = showToOwner('hotel-boiler');
    expect(card).toContain('Trésorerie du groupe');
    expect(card).toContain('Hôtel Canut');
    expect(card).not.toMatch(/[{}]/);
  });
});

describe('fenêtre de l’issue', () => {
  const PROJECTION = 'Projection sur 10\u00a0ans';

  it('projette sur dix ans une dépense qui dure', () => {
    const saving = showOutcome({ monthlyExpenses: -35 });
    expect(saving).toContain(PROJECTION);
    expect(saving).toContain('35 € de moins par mois'.replace(' €', '\u00a0€'));
    expect(saving).toContain('Mis de côté');
    const spending = showOutcome({ monthlyExpenses: 40, morale: 3 });
    expect(spending).toContain('Dépensés');
  });

  it('se tait pour un montant minuscule ou passager', () => {
    expect(showOutcome({ monthlyExpenses: 5 })).not.toContain(PROJECTION);
    expect(showOutcome({ monthlyExpenses: -60, durationMonths: 24 })).not.toContain(PROJECTION);
    expect(showOutcome({ cash: -900 })).not.toContain(PROJECTION);
  });

  it('ne fait pas la leçon après un coup dur, ni pour un chien', () => {
    expect(showOutcome({ monthlyExpenses: 80, morale: -9 })).not.toContain(PROJECTION);
    expect(showOutcome({ life: { hasDog: true }, morale: 6 })).not.toContain(PROJECTION);
  });

  it('garde secrets les effets à venir', () => {
    const outcome = showOutcome({ cash: -100 }, { delayMonths: 8, morale: -20 });
    expect(outcome).toContain('−100');
    expect(outcome).not.toContain('Moral');
  });
});

describe('fenêtres de toutes les cartes', () => {
  it('ont chacune leur scène', () => {
    for (const { id } of GAME_DATA.events) {
      expect(showToOwner(id), id).toContain('aspect-30/13');
    }
  });
});
