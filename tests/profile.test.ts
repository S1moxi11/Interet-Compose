import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createInitialState } from '../src/core/engine';
import { GAME_DATA } from '../src/core/gameData';
import type { GameState, PrivateLife, UnlockLevel } from '../src/types';
import { PrivateLifePanel } from '../src/ui/profile/PrivateLifePanel';
import { ProfileCard } from '../src/ui/profile/ProfileCard';
import {
  describeCar,
  describeChildAge,
  describeHome,
  describeHousehold,
  describeLifestyle,
  describeLove,
} from '../src/ui/profile/profileText';
import { getMonthlyBalance } from '../src/core/wealth';
import { CarPanel } from '../src/ui/profile/CarPanel';
import { HomePanel } from '../src/ui/profile/HomePanel';
import { describeNextBalance } from '../src/ui/profile/nextBalance';
import { ProjectsPanel } from '../src/ui/profile/ProjectsPanel';
import { WardrobePanel } from '../src/ui/profile/WardrobePanel';
import { PLAYER } from './fixtures';

const MONTH = 120;
const newGame = createInitialState(7, { ...PLAYER, profileId: 'first-job' });

const createGame = (
  privateLife: Partial<PrivateLife> = {},
  overrides: Partial<GameState> = {},
): GameState => ({
  ...newGame,
  month: MONTH,
  cash: 40_000,
  unlockedLevel: 4,
  ...overrides,
  privateLife: { ...newGame.privateLife, ...privateLife },
});

const COUPLE: Partial<PrivateLife> = { love: 'cohabiting', partner: 'Sacha', loveSince: 60 };
const OWNED = (share: number): PrivateLife['home'] => ({
  homeId: 'house',
  sinceMonth: 80,
  purchase: {
    share,
    costBasis: 170_000,
    loan: {
      terms: { principal: 150_000, annualRate: 0.035, durationMonths: 300 },
      monthsPaid: 40,
    },
  },
});

describe('textes de la vie privée', () => {
  it('décrit le cœur du joueur sans supposer de genre', () => {
    const love = (life: Partial<PrivateLife>) => describeLove(createGame(life).privateLife);
    expect(love({})).toBe('Célibataire');
    expect(love({ ...COUPLE, love: 'dating' })).toBe('En couple avec Sacha');
    expect(love(COUPLE)).toBe('Vie à deux avec Sacha');
    expect(love({ ...COUPLE, love: 'married' })).toBe('Alliance au doigt avec Sacha');
  });

  it('dit comment le joueur est logé', () => {
    const home = (homeId: string): PrivateLife['home'] => ({
      homeId,
      sinceMonth: 0,
      purchase: null,
    });
    expect(describeHome(createGame({ home: home('studio') }))).toBe('Studio, en location');
    expect(describeHome(createGame({ home: home('parents') }))).toBe('Chez tes parents');
    expect(describeHome(createGame({ home: OWNED(1) }))).toBe('Maison en ville, à toi');
    expect(describeHome(createGame({ ...COUPLE, home: OWNED(0.5) }))).toBe(
      'Maison en ville, à vous deux',
    );
    expect(describeHome(createGame({ abroadUntil: 126 }))).toBe('À Montréal jusqu’en juil. 2037');
  });

  it('dit comment le joueur se déplace', () => {
    expect(describeCar(createGame({ car: null }))).toBe('Sans voiture');
    const car = { carId: 'city', sinceMonth: 100, price: 9_500, lease: null };
    expect(describeCar(createGame({ car }))).toBe('Citadine, à toi');
    const lease = { monthlyPayment: 225, lastMonth: 148 };
    expect(describeCar(createGame({ car: { ...car, lease } }))).toBe('Citadine, en location');
  });

  it('nomme chaque train de vie', () => {
    const names = GAME_DATA.privateLife.lifestyles.map(({ id }) =>
      describeLifestyle(createGame({ lifestyleId: id })),
    );
    expect(names).toEqual(GAME_DATA.privateLife.lifestyles.map(({ name }) => name));
  });

  it('compte l’âge d’un enfant en mois, puis en années', () => {
    const ageAfter = (months: number) =>
      describeChildAge({ firstName: 'Lina', birthMonth: MONTH - months }, MONTH);
    expect([0, 1, 11, 12, 23, 24].map(ageAfter)).toEqual([
      'premier mois',
      '1 mois',
      '11 mois',
      '1 an',
      '1 an',
      '2 ans',
    ]);
  });

  it('résume le foyer : naissance attendue, histoire récente ou ancienne', () => {
    expect(describeHousehold(createGame())).toMatch(/^Personne à prévenir/);
    expect(describeHousehold(createGame({ ...COUPLE, loveSince: MONTH - 3 }))).toBe(
      'Toi et Sacha, c’est tout récent.',
    );
    expect(describeHousehold(createGame(COUPLE))).toBe('Toi et Sacha, depuis 2032.');
    expect(describeHousehold(createGame({ ...COUPLE, expectedBirth: 124 }))).toMatch(
      /^Un enfant arrive en mai 2037\./,
    );
  });
});

/** Des vies très différentes, dont les plus délicates à afficher. */
const LIVES: Record<string, GameState> = {
  'nouvelle partie': newGame,
  'étudiant fauché': {
    ...createInitialState(3, { ...PLAYER, profileId: 'student' }),
    cash: -200,
  },
  'famille et voiture louée': createGame({
    ...COUPLE,
    love: 'married',
    children: [
      { firstName: 'Nour', birthMonth: 40 },
      { firstName: 'Robin', birthMonth: MONTH },
    ],
    dogSince: 90,
    home: { homeId: 'house', sinceMonth: 80, purchase: null },
    car: {
      carId: 'sedan',
      sinceMonth: 100,
      price: 24_000,
      lease: { monthlyPayment: 390, lastMonth: 148 },
    },
    lifestyleId: 'lavish',
  }),
  'propriétaire à deux': createGame({ ...COUPLE, home: OWNED(0.5), expectedBirth: 124 }),
  'propriétaire sans crédit': createGame({
    home: { ...OWNED(1), purchase: { share: 1, costBasis: 170_000, loan: null } },
    car: { carId: 'premium', sinceMonth: 20, price: 62_000, lease: null },
  }),
  'à l’étranger': createGame({ abroadUntil: 126 }),
  'enfant parti de la maison': createGame(
    { children: [{ firstName: 'Lina', birthMonth: 10 }] },
    { month: 320 },
  ),
  'événement en attente': createGame({}, { pendingEventId: 'fridge' }),
  'partie finie': createGame({}, { status: 'bankrupt', cash: -9_000 }),
  'ancienne partie sans visage': createGame(
    {},
    { player: null, character: { ...newGame.character, appearance: null } },
  ),
};

describe('écrans du profil', () => {
  const ignore = () => {};
  const SCREENS = {
    carte: (game: GameState) => createElement(ProfileCard, { game, onOpenProfile: ignore }),
    'vie privée': (game: GameState) => createElement(PrivateLifePanel, { game, onClose: ignore }),
    logement: (game: GameState) => createElement(HomePanel, { game }),
    voiture: (game: GameState) => createElement(CarPanel, { game }),
    projets: (game: GameState) => createElement(ProjectsPanel, { game, onDone: ignore }),
    'garde-robe': (game: GameState) => createElement(WardrobePanel, { game }),
  };

  for (const [life, game] of Object.entries(LIVES)) {
    it(`s’affichent sans trou : ${life}`, () => {
      for (const [name, render] of Object.entries(SCREENS)) {
        const markup = renderToStaticMarkup(render(game));
        expect(markup, name).not.toMatch(/NaN|undefined|null|Infinity|\[object/);
        // Un visage à dessiner d'abord : la garde-robe attend.
        expect(markup.length, name).toBeGreaterThan(
          name === 'garde-robe' && game.character.appearance === null ? -1 : 50,
        );
      }
    });
  }

  it('proposent de dessiner un visage à une ancienne partie, et la garde-robe aux autres', () => {
    const card = (life: string) => renderToStaticMarkup(SCREENS.carte(LIVES[life]));
    expect(card('ancienne partie sans visage')).toContain('Me dessiner');
    expect(card('ancienne partie sans visage')).not.toContain('Garde-robe');
    expect(card('nouvelle partie')).toContain('Garde-robe');
  });

  it('montrent toute la famille, et le budget poste par poste', () => {
    const markup = renderToStaticMarkup(SCREENS['vie privée'](LIVES['famille et voiture louée']));
    for (const text of ['Sacha', 'Nour', 'Robin', 'Ton chien', 'Loyer', 'Voiture', 'Enfants']) {
      expect(markup).toContain(text);
    }
    expect(renderToStaticMarkup(SCREENS['vie privée'](newGame))).not.toContain('Enfants</');
  });

  it('préviennent quand une décision doit attendre', () => {
    const life = (name: string) => renderToStaticMarkup(SCREENS['vie privée'](LIVES[name]));
    expect(life('à l’étranger')).toContain('Tu vis à l’étranger');
    expect(life('événement en attente')).toContain('Un événement attend ta réponse');
    expect(life('nouvelle partie')).not.toContain('attend');
  });

  it('disent si le budget tiendra, sans compter sur la couleur', () => {
    const game = createGame();
    const show = (next: number) => {
      const { label, value } = describeNextBalance(game, next);
      return `${label} ${renderToStaticMarkup(value)}`.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    };
    const today = Math.round(getMonthlyBalance(game));
    expect(show(120.4)).toBe(`Il te restera par mois 120 € ${today} € aujourd’hui `);
    expect(show(-80)).toContain('Il te manquera par mois 80 €');
    // Pas de « -0 € » ni de fausse alerte pour quelques centimes.
    expect(show(-0.3)).toContain('Il te restera par mois 0 €');
  });

  it('proposent d’acheter le logement actuel dès que l’achat est débloqué', () => {
    const home = { homeId: 'apartment', sinceMonth: 0, purchase: null };
    const markup = (unlockedLevel: UnlockLevel) =>
      renderToStaticMarkup(SCREENS.logement(createGame({ home }, { unlockedLevel })));
    expect(markup(4)).toContain('Acheter ce logement');
    expect(markup(1)).not.toContain('Acheter ce logement');
    expect(markup(1)).toContain('deviendra possible au niveau 3');
  });
});
