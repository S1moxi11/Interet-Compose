import { getMood } from '../../core/mood';
import type { GameState } from '../../types';
import { PlayerPortrait } from '../character/Portrait';
import { CARD } from '../components/BudgetCard';
import { Button } from '../components/Button';
import { LifeBanner } from '../scenes/SceneBanner';
import type { ProfileTab } from './ProfileDrawer';
import { describeCar, describeHome, describeLove } from './profileText';

interface ProfileCardProps {
  game: GameState;
  onOpenProfile: (tab: ProfileTab) => void;
}

/** La vie du joueur sur le tableau de bord : une image et trois lignes. */
export function ProfileCard({ game, onOpenProfile }: ProfileCardProps) {
  if (game.character.appearance === null) {
    return <FacelessCard game={game} onDraw={() => onOpenProfile('life')} />;
  }
  return (
    <section className={`overflow-hidden ${CARD}`}>
      <h2 className="sr-only">Ta vie privée</h2>
      <div className="-mx-5 -mt-5 mb-5 sm:-mx-6 sm:-mt-6">
        <LifeBanner game={game} mood={getMood(game)} />
      </div>
      <p className="font-medium text-pretty">{describeLove(game.privateLife)}</p>
      <p className="mt-1 text-sm text-pretty text-ink-soft">{describeHome(game)}</p>
      <p className="mt-0.5 text-sm text-pretty text-ink-soft">{describeCar(game)}</p>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button onClick={() => onOpenProfile('life')}>Vie privée</Button>
        <Button onClick={() => onOpenProfile('wardrobe')}>Garde-robe</Button>
      </div>
    </section>
  );
}

/** Une ancienne partie, dont le joueur n'a pas encore dessiné son visage. */
function FacelessCard({ game, onDraw }: { game: GameState; onDraw: () => void }) {
  return (
    <section className={CARD}>
      <h2 className="sr-only">Ta vie privée</h2>
      <div className="flex items-center gap-5">
        <PlayerPortrait game={game} className="size-28 rounded-2xl sm:size-32" />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-pretty">Et si tu te donnais un visage&nbsp;?</p>
          <p className="mt-1.5 text-sm text-pretty text-ink-soft">
            Ton personnage vivra tes hauts et tes bas avec toi.
          </p>
        </div>
      </div>
      <Button className="mt-5 w-full" onClick={onDraw}>
        Me dessiner
      </Button>
    </section>
  );
}
