import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { useGameStore } from './store/gameStore';
import { App } from './ui/App';
import { getSounds, playSounds } from './ui/sound';

const search = new URLSearchParams(location.search);
const demoMode = search.get('demo');
if (import.meta.env.DEV && demoMode !== null) {
  const { openDemo } = await import('./dev/demo');
  openDemo(demoMode);
}
// La planche des dessins remplace le jeu, pendant le développement seulement.
const Screen =
  import.meta.env.DEV && search.has('gallery') ? (await import('./dev/Gallery')).Gallery : App;

useGameStore.subscribe((current, previous) => {
  // Ouvrir une autre partie ne s'entend pas : elle n'est pas la suite de la précédente.
  const isSameGame = current.sessionNumber === previous.sessionNumber;
  if (isSameGame && current.game && previous.game && current.game !== previous.game) {
    playSounds(getSounds(previous.game, current.game), current.game.month);
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Screen />
  </StrictMode>,
);
