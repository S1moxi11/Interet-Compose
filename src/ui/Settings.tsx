import type { ReactNode } from 'react';
import type { GameState } from '../types';
import { Button } from './components/Button';
import { Dialog } from './components/Dialog';
import { SaveImport } from './components/SaveImport';
import { downloadSave } from './saveFile';

interface SettingsProps {
  game: GameState;
  onRestart: () => void;
  onClose: () => void;
}

/** Tiroir des réglages : mettre sa partie à l'abri, la reprendre ailleurs, ou recommencer. */
export function Settings({ game, onRestart, onClose }: SettingsProps) {
  return (
    <Dialog title="Réglages" onClose={onClose} isDrawer>
      <Section
        title="Ta partie"
        text="Elle s’enregistre toute seule dans ce navigateur. Un fichier la met à l’abri, et permet de la continuer sur un autre appareil."
      >
        <Button className="mb-2 w-full" onClick={() => downloadSave(game)}>
          Exporter ma partie
        </Button>
        <SaveImport current={game} />
      </Section>
      <Section
        title="Nouvelle partie"
        text="Ta partie actuelle reste en place jusqu’à ce que la nouvelle commence."
      >
        <Button className="w-full" onClick={onRestart}>
          Recommencer
        </Button>
      </Section>
    </Dialog>
  );
}

function Section({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h3 className="font-medium">{title}</h3>
      <p className="mt-1 mb-4 text-sm text-pretty text-ink-soft">{text}</p>
      {children}
    </section>
  );
}
