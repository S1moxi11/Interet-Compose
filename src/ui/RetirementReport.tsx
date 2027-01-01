import type { ReactNode } from 'react';
import { getAge } from '../core/common';
import { GAME_DATA } from '../core/gameData';
import { getOwnSavings, getSustainableIncome } from '../core/retirement';
import type { GameState, RetirementReport as Report } from '../types';
import { Facts } from './components/AssetCard';
import { Button } from './components/Button';
import { Dialog } from './components/Dialog';
import { Meter } from './components/Meter';
import { Notice } from './components/Notice';
import { Row } from './components/Row';
import { SignedValue } from './components/SignedValue';
import {
  capitalize,
  formatEuros,
  formatGameDate,
  formatShortEuros,
  formatSignedShortEuros,
} from './format';
import {
  describeComparison,
  describeCosts,
  describeIndependence,
  describeScope,
  describeSources,
} from './retirementText';

const getAssetName = (assetId: string): string =>
  GAME_DATA.assets.find(({ id }) => id === assetId)?.name ?? '';

interface ReportProps {
  game: GameState;
  report: Report;
}

/** Propose le bilan, sans interrompre la partie. */
export function RetirementNotice({ game, report, onOpen }: ReportProps & { onOpen: () => void }) {
  return (
    <Notice
      title={`${getAge(report.month, game.startAge)} ans, l’heure du bilan`}
      tone="neutral"
      action={
        // Un filet détache le bouton de cette carte, du même gris que lui.
        <Button className="ring-1 ring-ink-soft/50 ring-inset" onClick={onOpen}>
          Lire mon bilan
        </Button>
      }
    >
      Ce que tes choix ont rapporté, ce qu’ils ont coûté, et ce qu’aurait donné une vie sans y
      penser. Ta partie continue ensuite comme avant.
    </Notice>
  );
}

/** Bilan complet de la partie, figé au mois de la retraite. */
export function RetirementReport({ game, report, onClose }: ReportProps & { onClose: () => void }) {
  const { month, netWorth, passiveNetWorth, gains, taxes, fees, loanInterest } = report;
  const ownSavings = getOwnSavings(report);
  const { savingsAssetId, securityAssetId, reserveMonths } = GAME_DATA.retirement.passive;
  return (
    <Dialog
      title="Ton bilan de retraite"
      eyebrow={`${capitalize(formatGameDate(month))}, à ${getAge(month, game.startAge)} ans`}
      onClose={onClose}
      isDrawer
      isWide
    >
      <section className="mt-6">
        <h3 className="text-sm text-ink-soft">Patrimoine net</h3>
        <p
          className={`mt-1 text-[2.75rem] leading-none font-semibold tracking-[-0.04em] tabular-nums ${netWorth < 0 ? 'text-loss' : ''}`}
        >
          {formatShortEuros(netWorth)}
        </p>
        <Facts
          items={[
            {
              label: 'Peut verser par mois',
              term: 'four-percent-rule',
              value: formatEuros(getSustainableIncome(report)),
            },
            { label: 'Tes dépenses par mois', value: formatEuros(report.monthlyExpenses) },
          ]}
        />
        <Lesson>{describeIndependence(report)}</Lesson>
      </section>

      <Section title="Toi, face à la stratégie la plus simple">
        <p className="mb-5 text-sm text-pretty text-ink-soft">
          La même vie, avec {reserveMonths} mois de dépenses en «&nbsp;{getAssetName(savingsAssetId)}
          &nbsp;» et tout le reste en «&nbsp;{getAssetName(securityAssetId)}&nbsp;», sans jamais rien
          changer.
        </p>
        <Bars
          items={[createWealthBar('Toi', netWorth), createWealthBar('Livret et ETF', passiveNetWorth)]}
        />
        <Lesson>{describeComparison(report)}</Lesson>
      </Section>

      {gains.length > 0 && (
        <Section title="Ce qui a rapporté, ce qui a coûté">
          <Bars
            items={gains.map(({ assetId, amount }) => ({
              label: getAssetName(assetId),
              amount,
              text: <SignedValue value={amount}>{formatSignedShortEuros(amount)}</SignedValue>,
              tone: amount > 0 ? 'good' : 'bad',
            }))}
          />
          <Lesson>
            Frais, impôts et inflation déduits. Ce que tu possèdes encore compte avant l’impôt de
            vente.
          </Lesson>
        </Section>
      )}

      <Section title="D’où vient ton patrimoine">
        <dl className="space-y-1.5 text-sm">
          <Row label="Mis de côté par toi" value={formatShortEuros(ownSavings)} />
          <Row
            label="Ajouté par tes placements"
            value={formatSignedShortEuros(netWorth - ownSavings)}
          />
        </dl>
        <Lesson>{describeSources(report)}</Lesson>
      </Section>

      <Section title="Ce que tu as payé en chemin">
        <dl className="space-y-1.5 text-sm">
          <Row label="Impôts" value={formatShortEuros(taxes)} />
          <Row label="Frais" value={formatShortEuros(fees)} />
          <Row label="Intérêts de crédit" value={formatShortEuros(loanInterest)} />
          <Row label="Total" value={formatShortEuros(taxes + fees + loanInterest)} isStrong />
        </dl>
        <Lesson>{describeCosts(report)}</Lesson>
      </Section>

      <p className="mt-8 border-t border-line pt-6 text-xs text-pretty text-ink-soft">
        {describeScope(report)}
      </p>
      <Button variant="primary" className="mt-6 w-full" onClick={onClose}>
        Continuer ma partie
      </Button>
    </Dialog>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 border-t border-line pt-6">
      <h3 className="mb-4 font-medium">{title}</h3>
      {children}
    </section>
  );
}

const Lesson = ({ children }: { children: ReactNode }) => (
  <p className="mt-4 text-sm text-pretty text-ink-soft">{children}</p>
);

interface Bar {
  label: string;
  amount: number;
  text: ReactNode;
  tone?: 'good' | 'bad';
}

/** Un patrimoine négatif est une dette : sa barre ne doit pas passer pour une fortune. */
const createWealthBar = (label: string, amount: number): Bar => ({
  label,
  amount,
  text: <span className={amount < 0 ? 'text-loss' : ''}>{formatShortEuros(amount)}</span>,
  tone: amount < 0 ? 'bad' : undefined,
});

/** Montants comparés d'un coup d'œil, à la même échelle. */
function Bars({ items }: { items: Bar[] }) {
  const longest = Math.max(1, ...items.map(({ amount }) => Math.abs(amount)));
  return (
    <ul className="space-y-4">
      {items.map(({ label, amount, text, tone }) => (
        <li key={label}>
          <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
            <span>{label}</span>
            <span className="shrink-0 font-medium tabular-nums">{text}</span>
          </div>
          <Meter
            label={label}
            ratio={Math.abs(amount) / longest}
            valueText={formatShortEuros(amount)}
            tone={tone}
          />
        </li>
      ))}
    </ul>
  );
}
