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
  if (current.game && previous.game && current.game !== previous.game) {
    playSounds(getSounds(previous.game, current.game));
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
