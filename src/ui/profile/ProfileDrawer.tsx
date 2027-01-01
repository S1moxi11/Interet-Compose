import { useState } from 'react';
import { getAge } from '../../core/common';
import { chooseAppearance } from '../../core/lifeActions';
import { useGameStore } from '../../store/gameStore';
import type { GameState } from '../../types';
import { CharacterPreview, drawAppearance, TraitEditor } from '../character/CharacterEditor';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';
import { PillTabs } from '../components/PillTabs';
import { PrivateLifePanel } from './PrivateLifePanel';
import { WardrobePanel } from './WardrobePanel';

export type ProfileTab = 'life' | 'wardrobe';

const TABS: { value: ProfileTab; label: string }[] = [
  { value: 'life', label: 'Vie privée' },
  { value: 'wardrobe', label: 'Garde-robe' },
];

interface ProfileDrawerProps {
  game: GameState;
  initialTab: ProfileTab;
  onClose: () => void;
}

/** Tiroir du personnage : sa vie privée et sa garde-robe. */
export function ProfileDrawer({ game, initialTab, onClose }: ProfileDrawerProps) {
  const [tab, setTab] = useState(initialTab);
  if (!game.character.appearance) {
    return <FaceDrawer game={game} onClose={onClose} />;
  }
  return (
    <Dialog title={game.player?.firstName ?? 'Ton profil'} onClose={onClose} isDrawer isWide>
      <PillTabs
        label="Parties du profil"
        options={TABS}
        selected={tab}
        onSelect={setTab}
        className="-ml-1 mt-2 mb-6"
      />
      {tab === 'life' ? (
        <PrivateLifePanel game={game} onClose={onClose} />
      ) : (
        <WardrobePanel game={game} />
      )}
    </Dialog>
  );
}

/** Une ancienne partie n'a pas encore de visage : le joueur le dessine une seule fois. */
function FaceDrawer({ game, onClose }: { game: GameState; onClose: () => void }) {
  const act = useGameStore((store) => store.act);
  const [appearance, setAppearance] = useState(drawAppearance);
  const editor = {
    appearance,
    onChange: setAppearance,
    outfitId: game.character.worn.outfit ?? 'white-tee',
    age: getAge(game.month, game.startAge),
  };
  return (
    <Dialog title="Donne-toi un visage" onClose={onClose} isDrawer isWide>
      <p className="mt-2 mb-6 text-sm text-pretty text-ink-soft">
        Ta partie continue là où elle en était. Choisis bien&nbsp;: tes traits ne changeront plus,
        tes vêtements, si.
      </p>
      <div className="space-y-4">
        <CharacterPreview {...editor} />
        <TraitEditor {...editor} />
      </div>
      <Button
        variant="primary"
        className="mt-8 w-full"
        onClick={() => act((state) => chooseAppearance(state, appearance))}
      >
        C’est moi
      </Button>
    </Dialog>
  );
}
