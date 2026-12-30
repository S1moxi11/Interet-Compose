import { useState } from 'react';
import { GAME_DATA } from '../../core/gameData';
import { MAX_NAME_LENGTH } from '../../core/hotel';
import { foundHotelGroup, getStarterBudget } from '../../core/hotelActions';
import { useGameStore } from '../../store/gameStore';
import type { GameState } from '../../types';
import { AmountForm } from '../components/AmountForm';
import { CARD } from '../components/BudgetCard';
import { MonthNews } from '../components/MonthNews';
import { formatEuros, formatWholePercent } from '../format';

/** Un ordre de grandeur, pas un devis : arrondi aux 5 000 € supérieurs. */
const roundBudget = (amount: number): number => Math.ceil(amount / 5_000) * 5_000;

const PROMISES = [
  {
    title: 'Une société à part',
    text: 'Elle a sa trésorerie, ses crédits et ses impôts. En cas d’échec, tu perds ce que tu y as mis, jamais le reste.',
  },
  {
    title: 'Des choix qui se voient',
    text: 'Prix, équipe, travaux, style\u00a0: chaque décision change la note des clients, et la note remplit les chambres.',
  },
  {
    title: 'Un empire à bâtir',
    text: 'Paris, Megève, Lisbonne, Kyoto. Les villes et les palaces s’ouvrent à mesure que ta réputation grandit.',
  },
];

const { bankPatienceMonths, loan } = GAME_DATA.hotels.rules;

/** Après la liquidation d'un premier groupe, ce qu'il faut en retenir remplace les promesses. */
const LESSONS = [
  {
    title: 'La dette ne baisse pas avec les prix',
    text: 'En récession, un hôtel perd environ un tiers de sa valeur. Son crédit, lui, reste entier.',
  },
  {
    title: 'La banque prévient avant d’agir',
    text: `Au-delà de ${formatWholePercent(loan.maxDebtShare)} de dette, elle patiente ${bankPatienceMonths} mois. C’est le moment d’apporter de l’argent, ou de vendre toi-même au vrai prix.`,
  },
  {
    title: 'La prudence se choisit à l’achat',
    text: 'Le crédit «\u00a0Prudent\u00a0» et quelques mois de trésorerie traversent presque toutes les crises.',
  },
];

/** Créer le groupe et y placer un premier apport : à la première visite, ou après un échec. */
export function FoundationForm({ game }: { game: GameState }) {
  const act = useGameStore((store) => store.act);
  const [name, setName] = useState(game.player ? `Maison ${game.player.firstName}` : '');
  const budget = roundBudget(getStarterBudget(game));
  const hasFailedBefore = game.journal.some(({ kind }) => kind === 'group-failed');

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-8 space-y-4 empty:hidden">
        <MonthNews game={game} />
      </div>
      <h2 className="text-4xl font-semibold tracking-[-0.03em] text-balance">
        {hasFailedBefore ? 'On recommence\u00a0?' : 'Et si tu ouvrais un hôtel\u00a0?'}
      </h2>
      <dl className="mt-8 space-y-5">
        {(hasFailedBefore ? LESSONS : PROMISES).map(({ title, text }) => (
          <div key={title}>
            <dt className="font-medium">{title}</dt>
            <dd className="mt-0.5 text-pretty text-ink-soft">{text}</dd>
          </div>
        ))}
      </dl>

      <section className={`mt-8 ${CARD}`}>
        <label className="block">
          <span className="mb-2 block font-medium">Nom du groupe</span>
          <input
            type="text"
            autoComplete="off"
            maxLength={MAX_NAME_LENGTH}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="min-h-11 w-full rounded-full border border-line bg-canvas px-5 text-lg"
          />
        </label>
        <AmountForm
          label="Ton premier apport"
          submitLabel="Fonder mon groupe"
          max={Math.max(0, game.cash)}
          maxLabel="Disponible sur ton compte"
          onSubmit={(amount) => {
            const error = act((state) => foundHotelGroup(state, name, amount));
            if (!error) {
              window.scrollTo({ top: 0 });
            }
            return error;
          }}
        />
        <p className="mt-4 text-sm text-pretty text-ink-soft">
          Pour une première auberge, compte environ {formatEuros(budget)} d’apport&nbsp;: la banque
          prête le reste. Garde de quoi rénover. Tu pourras apporter plus d’argent à tout moment.
        </p>
      </section>
    </div>
  );
}
