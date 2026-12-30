import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { useGameStore } from './store/gameStore';
import { App } from './ui/App';
import { getSounds, playSounds } from './ui/sound';

const demoMode = new URLSearchParams(location.search).get('demo');
if (import.meta.env.DEV && demoMode !== null) {
  const { openDemo } = await import('./dev/demo');
  openDemo(demoMode);
}

useGameStore.subscribe((current, previous) => {
  // Ouvrir une autre partie ne s'entend pas : elle n'est pas la suite de la précédente.
  const isSameGame = current.sessionNumber === previous.sessionNumber;
  if (isSameGame && current.game && previous.game && current.game !== previous.game) {
    playSounds(getSounds(previous.game, current.game), current.game.month);
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
