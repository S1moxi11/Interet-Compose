import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Point d'entrée minimal requis par Vite : l'interface viendra dans src/ui/.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <h1>Intérêt Composé</h1>
  </StrictMode>,
);
