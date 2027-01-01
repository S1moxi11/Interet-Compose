/** Pourquoi une décision est impossible pour l'instant, au-dessus de son bouton grisé. */
export function Refusal({ children }: { children: string }) {
  return (
    <p role="status" className="text-sm font-medium text-pretty text-loss">
      {children}
    </p>
  );
}
