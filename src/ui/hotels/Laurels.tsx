/** Lauriers du guide, en noir et blanc : la couleur reste réservée aux gains et aux pertes. */
export function Laurels({ count }: { count: number }) {
  if (count === 0) {
    return null;
  }
  return (
    <span
      role="img"
      aria-label={`${count} laurier${count > 1 ? 's' : ''}`}
      title={`${count} laurier${count > 1 ? 's' : ''} du guide`}
      className="inline-flex gap-0.5 align-[-0.1em] text-ink"
    >
      {Array.from({ length: count }, (_, index) => (
        <svg key={index} viewBox="0 0 12 14" aria-hidden="true" className="h-3.5 w-3">
          <path
            d="M6 13.5V6M6 11C3 11 1.5 9.5 1.5 7 4 7 6 8.5 6 11Zm0 0c3 0 4.5-1.5 4.5-4C8 7 6 8.5 6 11Zm0-4.5C4.5 5.5 4 3.5 6 .5c2 3 1.5 5 0 6Z"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
        </svg>
      ))}
    </span>
  );
}
