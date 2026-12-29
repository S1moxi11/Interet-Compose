import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { useGameStore } from './store/gameStore';
import { App } from './ui/App';
import { getSounds, playSounds } from './ui/sound';

useGameStore.subscribe((current, previous) => {
  if (current.game && previous.game && current.game !== previous.game) {
    playSounds(getSounds(previous.game, current.game));
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
