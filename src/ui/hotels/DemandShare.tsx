import { SignedValue } from '../components/SignedValue';
import { formatSignedPercent } from '../format';

/** Clients gagnés ou perdus grâce à un choix : « +5 % de clients », sur deux lignes. */
export function DemandShare({ rate }: { rate: number }) {
  return (
    <>
      <span className="block font-medium">
        <SignedValue value={rate}>{formatSignedPercent(rate)}</SignedValue>
      </span>
      <span className="text-ink-soft">de clients</span>
    </>
  );
}
