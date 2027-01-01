import { Component, lazy, Suspense, type ReactNode } from 'react';
import type { EventSceneProps } from './EventScene';
import type { LifeSceneProps } from './LifeScene';

// Les dessins pèsent lourd : ils se chargent à part, juste après l'écran principal.
const EventScene = lazy(() =>
  import('./EventScene').then((module) => ({ default: module.EventScene })),
);
const LifeScene = lazy(() =>
  import('./LifeScene').then((module) => ({ default: module.LifeScene })),
);

/** À appeler dès que la partie s'affiche : la première carte s'ouvre alors sans attendre. */
export const preloadScenes = (): void => {
  import('./EventScene').catch(() => undefined);
};

/** Un dessin n'est qu'un décor : s'il manque ou se trompe, la partie continue sans lui. */
class Decoration extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
  state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  render() {
    return this.state.hasFailed ? null : <Suspense fallback={null}>{this.props.children}</Suspense>;
  }
}

/** Cadre commun, sur toute la largeur d'une fenêtre ou d'une carte. */
const Frame = ({ children }: { children: ReactNode }) => (
  <div className="aspect-30/13 overflow-hidden bg-linear-to-b from-ink-soft/30 to-ink-soft/10">
    <Decoration>{children}</Decoration>
  </div>
);

/** Scène d'une carte ou d'une démarche. */
export const SceneBanner = (props: EventSceneProps) => (
  <Frame>
    <EventScene {...props} />
  </Frame>
);

/** Portrait de la vie du joueur. */
export const LifeBanner = (props: LifeSceneProps) => (
  <Frame>
    <LifeScene {...props} />
  </Frame>
);
