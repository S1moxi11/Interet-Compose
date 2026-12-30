import { useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { Game } from './Game';
import { Onboarding } from './Onboarding';

/** Création du personnage pour une nouvelle partie, sinon la partie en cours. */
export function App() {
  const game = useGameStore((store) => store.game);
  const sessionNumber = useGameStore((store) => store.sessionNumber);
  const startGame = useGameStore((store) => store.startGame);
  // La partie en cours reste sauvegardée tant que la nouvelle n'a pas commencé.
  const [isStartingOver, setIsStartingOver] = useState(false);

  if (!game || isStartingOver) {
    return (
      <Onboarding
        onStart={(player) => {
          startGame(player);
          setIsStartingOver(false);
          window.scrollTo({ top: 0 });
        }}
        current={game ? { month: game.month, onKeep: () => setIsStartingOver(false) } : undefined}
      />
    );
  }
  return <Game key={sessionNumber} game={game} onRestart={() => setIsStartingOver(true)} />;
}
