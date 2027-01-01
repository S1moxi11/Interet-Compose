import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getAutoInvestQuote } from '../src/core/autoInvest';
import { advanceMonth, createInitialState } from '../src/core/engine';
import { GAME_DATA } from '../src/core/gameData';
import { getLivingCost } from '../src/core/wealth';
import type { AutoInvestPlan, AutoInvestTarget, GameState } from '../src/types';
import { AutoInvest } from '../src/ui/AutoInvest';
import {
  describeAutoInvest,
  describeProjection,
  describeQuote,
  describeTarget,
  getTargetName,
  getTypicalReturn,
} from '../src/ui/autoInvestText';
import { Dashboard } from '../src/ui/Dashboard';
import { PLAYER, unwrap } from './fixtures';

const SAVINGS: AutoInvestTarget = { assetId: 'regulated-savings', isInPea: false };
const ETF: AutoInvestTarget = { assetId: 'world-etf', isInPea: false };
const PEA_ETF: AutoInvestTarget = { assetId: 'world-etf', isInPea: true };
const CRYPTO: AutoInvestTarget = { assetId: 'crypto', isInPea: false };
const plan = (target: AutoInvestTarget, reserveMonths = 1): AutoInvestPlan => ({
  ...target,
  reserveMonths,
});

const start = createInitialState(7, { ...PLAYER, profileId: 'first-job' });
/** Un mois de dépenses de ce joueur, tel que le mesure la réserve. */
const MONTH = getLivingCost(start);
const game = (changes: Partial<GameState> = {}): GameState => ({
  ...start,
  cash: 5_000,
  unlockedLevel: 4,
  ...changes,
});
const withPea = (deposits: number): GameState['pea'] => ({
  openedMonth: 0,
  deposits,
  costBasis: deposits,
  cash: 0,
  holdings: {},
});
const FULL_SAVINGS = { [SAVINGS.assetId]: 30_000 };

/** Remplace les espaces insécables de l'affichage, pour comparer les phrases sans les taper. */
const plain = (text: string): string => text.replace(/[\u00a0\u202f]/g, ' ');
/** Texte d'un écran, sans ses balises. */
const show = (element: Parameters<typeof renderToStaticMarkup>[0]): string =>
  plain(renderToStaticMarkup(element))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

describe('ligne du budget', () => {
  const describeRow = (state: GameState) => {
    const { value, subtitle } = describeAutoInvest(state);
    return [plain(value), plain(subtitle)];
  };

  it('invite à l’activer, et chiffre l’argent qui dort vraiment', () => {
    expect(describeRow(game({ cash: 3 * MONTH }))).toEqual([
      'Activer',
      'L’argent en trop se place tout seul',
    ]);
    expect(describeRow(game({ cash: 42_000 }))).toEqual([
      'Activer',
      '42 000 € dorment sur ton compte courant',
    ]);
  });

  it('annonce la somme qui partira et sa destination', () => {
    const cash = MONTH + 700.9;
    expect(describeRow(game({ cash, autoInvest: plan(ETF) }))).toEqual([
      '700 €',
      'ETF Monde, à la fin du mois',
    ]);
    const pea = { autoInvest: plan(PEA_ETF), pea: withPea(1_000) };
    expect(describeRow(game({ cash, ...pea }))[1]).toBe('ETF Monde (PEA), à la fin du mois');
  });

  it('dit quand il n’a rien à placer, et quand il est en pause', () => {
    expect(describeRow(game({ cash: 200, autoInvest: plan(SAVINGS) }))).toEqual([
      'Actif',
      'Livret réglementé. Rien à placer ce mois-ci',
    ]);
    expect(describeRow(game({ savings: FULL_SAVINGS, autoInvest: plan(SAVINGS) }))).toEqual([
      'En pause',
      'Ton livret a atteint son plafond',
    ]);
    const inPea = { autoInvest: plan(PEA_ETF) };
    expect(describeRow(game({ ...inPea, pea: withPea(150_000) }))).toEqual([
      'En pause',
      'Ton PEA a atteint son plafond',
    ]);
    expect(describeRow(game({ ...inPea, pea: null }))).toEqual([
      'En pause',
      'Ton PEA est fermé',
    ]);
  });
});

describe('destinations', () => {
  it('disent ce qu’elles rapportent et à quel prix', () => {
    const tell = (target: AutoInvestTarget) => plain(describeTarget(target));
    expect(tell(SAVINGS)).toBe('1,7 %/an garanti, jusqu’à 22 950 €.');
    expect(tell(ETF)).toMatch(/^\d(,\d)? %\/an en général, risque \S+\.$/);
    expect(tell(PEA_ETF)).toBe(`${tell(ETF)} Gains imposés à 18,6 % après cinq ans.`);
    expect(tell(CRYPTO)).toContain('en général');
  });

  it('gardent le même rendement dans le PEA qu’en dehors', () => {
    expect(getTypicalReturn(PEA_ETF)).toBe(getTypicalReturn(ETF));
    expect(getTypicalReturn(SAVINGS)).toBeGreaterThan(0);
    expect(getTypicalReturn(ETF)).toBeGreaterThan(getTypicalReturn(SAVINGS));
    expect(getTargetName(PEA_ETF)).toBe('ETF Monde (PEA)');
  });
});

describe('phrase du mois', () => {
  const tell = (state: GameState, choice: AutoInvestPlan) =>
    plain(describeQuote(getAutoInvestQuote(state, choice), choice, state));

  it('donne ce qui part et ce qui reste, sans perdre un euro', () => {
    const state = game({ cash: 2 * MONTH + 800 });
    const { amount } = getAutoInvestQuote(state, plan(ETF));
    const [moved, kept] = tell(state, plan(ETF)).match(/\d[\d ]*(?= €)/g)!;
    expect(Number(moved.replaceAll(' ', ''))).toBe(amount);
    expect(Number(moved.replaceAll(' ', '')) + Number(kept.replaceAll(' ', ''))).toBeCloseTo(
      state.cash,
      -1,
    );
  });

  it('explique pourquoi rien ne part', () => {
    expect(tell(game({ cash: 300 }), plan(ETF, 2))).toMatch(
      /^Rien ne partira ce mois-ci : ton compte ne dépasse pas \d[\d ]* €\.$/,
    );
    expect(tell(game({ savings: FULL_SAVINGS }), plan(SAVINGS))).toBe(
      'Ton livret a atteint son plafond : choisis une autre destination.',
    );
  });
});

describe('hypothèses de la projection', () => {
  const tell = (target: AutoInvestTarget, room = Infinity) =>
    plain(describeProjection(target, 500, room, 30));

  it('ne promettent jamais un rendement variable', () => {
    expect(tell(SAVINGS)).toBe(
      'Ce que te laisse un mois ordinaire, à 1,7 % par an, avant inflation.',
    );
    expect(tell(ETF)).toMatch(/, à \d(,\d)? % par an en général, avant impôt et inflation\.$/);
  });

  it('préviennent quand le plafond arrive avant la fin', () => {
    expect(tell(SAVINGS, 9_000)).toMatch(
      /avant inflation\. Plafond atteint en 1 an et 6 mois : ensuite, l’argent dort\.$/,
    );
    expect(tell(SAVINGS, 500 * 360)).not.toContain('Plafond');
  });
});

describe('tiroir du placement automatique', () => {
  const open = (state: GameState) =>
    show(createElement(AutoInvest, { game: state, onClose: () => {} }));

  it('ne propose au départ que le livret, prêt à activer', () => {
    const drawer = open(start);
    expect(drawer).toContain('Livret réglementé');
    expect(drawer).not.toContain('ETF Monde');
    expect(drawer).toContain('Activer');
    expect(drawer).not.toContain('Arrêter');
    expect(drawer).toContain('Mis de côté');
  });

  it('montre tous les placements du niveau, et le PEA seulement s’il est ouvert', () => {
    expect(open(game())).toContain('ETF Monde');
    expect(open(game())).not.toContain('ETF Monde (PEA)');
    expect(open(game({ pea: withPea(1_000) }))).toContain('ETF Monde (PEA)');
    // Un bien immobilier, une entreprise ou un hôtel ne s'achètent pas par petits morceaux.
    expect(open(game({ unlockedLevel: 7 }))).not.toMatch(/Studio|entreprise|hôtelier/);
  });

  it('permet de l’arrêter une fois en route, et refuse une destination pleine', () => {
    const running = open(game({ autoInvest: plan(ETF) }));
    expect(running).toContain('Enregistrer');
    expect(running).toContain('Arrêter le placement automatique');
    const full = open(game({ savings: FULL_SAVINGS, autoInvest: plan(SAVINGS) }));
    expect(full).toContain('choisis une autre destination');
    expect(full).not.toContain('Avec ce placement');
  });

  it('ne fait pas rêver un joueur à qui il ne reste rien', () => {
    const broke = open(game({ baseSalary: 1_000 }));
    expect(broke).toContain('un mois ordinaire ne te laisse presque rien à placer');
    expect(broke).not.toContain('Avec ce placement');
  });

  it('s’affiche proprement pour chaque destination et chaque réserve', () => {
    for (const target of [SAVINGS, ETF, PEA_ETF, CRYPTO]) {
      for (const reserveMonths of GAME_DATA.wealth.autoInvest.reserveChoices) {
        const state = game({ pea: withPea(100), autoInvest: plan(target, reserveMonths) });
        expect(open(state)).not.toMatch(/NaN|undefined|Infinity|\[object|[{}]/);
      }
    }
  });
});

describe('tableau de bord', () => {
  const look = (state: GameState) =>
    show(
      createElement(Dashboard, {
        game: state,
        history: state.history,
        onOpenHotels: () => {},
        onOpenProfile: () => {},
        onOpenAutoInvest: () => {},
      }),
    );
  const CHEAP_SHARES = 'ton placement automatique achète plus de parts';

  it('propose le placement automatique dès le premier mois', () => {
    expect(look(start)).toContain(
      'Placement automatique Activer L’argent en trop se place tout seul',
    );
  });

  it('dit ce qui vient d’être placé', () => {
    const state = unwrap(advanceMonth(game({ autoInvest: plan(ETF) }))).state;
    const { amount } = state.lastReport!.autoInvested!;
    expect(amount).toBe(Math.floor(5_000 - MONTH));
    expect(look(state)).toMatch(/\d € placés automatiquement : ETF Monde\./);
  });

  it('prévient quand il se met en pause, et propose la suite', () => {
    const paused = game({ savings: FULL_SAVINGS, autoInvest: plan(SAVINGS) });
    expect(look(paused)).toContain('Placement automatique en pause');
    expect(look(paused)).toContain('Choisir la suite');
    expect(look(game({ autoInvest: plan(SAVINGS) }))).not.toContain('Choisir la suite');
  });

  it('propose de viser plus loin quand un niveau ouvre la bourse, une seule fois', () => {
    const levelUp: Partial<GameState> = {
      unlockedLevel: 2,
      savings: { [SAVINGS.assetId]: 4 * MONTH },
      journal: [...start.journal, { month: 10, kind: 'level-up', level: 2 }],
      month: 10,
    };
    const AIM_HIGHER = 'ton placement automatique peut viser plus loin. Choisir la suite';
    expect(look(game({ ...levelUp, autoInvest: plan(SAVINGS) }))).toContain(AIM_HIGHER);
    // Rien à proposer sans placement automatique, une fois le choix fait, ou le mois suivant.
    for (const changes of [
      { autoInvest: null },
      { autoInvest: plan(ETF) },
      { autoInvest: plan(SAVINGS), month: 11 },
    ]) {
      const dashboard = look(game({ ...levelUp, ...changes }));
      expect(dashboard).not.toContain('viser plus loin');
      expect(dashboard).not.toContain('Choisir la suite');
    }
  });

  it('rappelle dans un krach qu’il achète à bas prix, seulement si c’est vrai', () => {
    const crash = { market: { ...start.market, phase: 'crash' as const } };
    expect(look(game({ ...crash, autoInvest: plan(ETF) }))).toContain(CHEAP_SHARES);
    const others: Partial<GameState>[] = [
      { autoInvest: null },
      { autoInvest: plan(SAVINGS) },
      { autoInvest: plan(ETF), cash: 100 },
      { autoInvest: plan(PEA_ETF), pea: withPea(150_000) },
    ];
    for (const changes of others) {
      const dashboard = look(game({ ...crash, ...changes }));
      expect(dashboard).toContain('Krach en bourse');
      expect(dashboard).not.toContain(CHEAP_SHARES);
    }
  });
});
