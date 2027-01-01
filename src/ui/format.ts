/** La partie commence en janvier 2027. */
const START_YEAR = 2027;

// signDisplay « negative » et « exceptZero » évitent d'afficher « -0 € » pour -0,30 €.
const euros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
  signDisplay: 'negative',
});
const signedEuros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
  signDisplay: 'exceptZero',
});
const cents = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  signDisplay: 'negative',
});
const compactEuros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  notation: 'compact',
  maximumSignificantDigits: 3,
  signDisplay: 'negative',
});
const percent = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  maximumFractionDigits: 1,
  signDisplay: 'negative',
});
const wholePercent = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  maximumFractionDigits: 0,
  signDisplay: 'negative',
});
const signedPercent = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});
const signedWholePercent = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  maximumFractionDigits: 0,
  signDisplay: 'exceptZero',
});
const signedCents = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  signDisplay: 'exceptZero',
});
const units = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 });
const rating = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const shortMonthName = new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric' });
const monthOnly = new Intl.DateTimeFormat('fr-FR', { month: 'long' });
const shortMonthOnly = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
const monthName = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });

/**
 * Remplace le trait d'union par un vrai signe moins, de la même largeur que le +, et l'espace fine
 * des milliers, absente de la police du jeu, par une espace insécable normale.
 */
const polish = (text: string): string => text.replace('-', '−').replaceAll('\u202f', '\u00a0');

export const formatEuros = (amount: number): string => polish(euros.format(amount));
export const formatSignedEuros = (amount: number): string =>
  polish(signedEuros.format(amount));

/** À partir d'un million, « 1,24 M€ » : les très grands montants restent lisibles d'un coup d'œil. */
export const formatShortEuros = (amount: number): string =>
  Math.abs(amount) < 1e6
    ? formatEuros(amount)
    : polish(compactEuros.format(amount)).replace(/\s€/, '€');
export const formatSignedShortEuros = (amount: number): string =>
  Math.abs(amount) < 1e6
    ? formatSignedEuros(amount)
    : `${amount > 0 ? '+' : ''}${formatShortEuros(amount)}`;

export const formatCents = (amount: number): string => polish(cents.format(amount));
export const formatSignedCents = (amount: number): string =>
  polish(signedCents.format(amount));
export const formatPercent = (rate: number): string => polish(percent.format(rate));
export const formatWholePercent = (rate: number): string => polish(wholePercent.format(rate));
/** Au-delà de 1 000 %, les décimales n'apportent plus rien. */
export const formatSignedPercent = (rate: number): string =>
  polish((Math.abs(rate) < 10 ? signedPercent : signedWholePercent).format(rate));

/** Note sur 10, arrondie vers le bas : 8,49 ne s'affiche pas « 8,5 » avant de les valoir. */
export const formatRating = (value: number): string =>
  rating.format(Math.floor(value * 10 + 1e-9) / 10);
export const formatSignedRating = (change: number): string => {
  const rounded = Math.round(change * 100) / 100;
  const text = Math.abs(rounded).toLocaleString('fr-FR');
  return rounded === 0 ? '0' : `${rounded > 0 ? '+' : '−'}${text}`;
};
/** Points gagnés ou perdus : « +3 », « −5 », « 0 ». */
export const formatSignedPoints = (points: number): string =>
  points === 0 ? '0' : `${points > 0 ? '+' : '−'}${Math.abs(points)}`;
export const formatUnits = (count: number): string => polish(units.format(count));

/** « 7 chambres », sans coupure possible entre le nombre et le mot. */
export const formatRooms = (count: number): string =>
  `${count}\u00a0chambre${count > 1 ? 's' : ''}`;

/** « janvier 2027 » pour le mois 0. */
export const formatGameDate = (month: number): string =>
  monthName.format(new Date(START_YEAR, month, 1));

/** « de Marc », mais « d’Inès ». */
export const formatOf = (name: string): string =>
  /^[aeiouyàâéèêëîïôöù]/i.test(name) ? `d’${name}` : `de ${name}`;

/** « de janvier 2027 », mais « d’avril 2027 ». */
export const formatOfGameDate = (month: number): string => formatOf(formatGameDate(month));

/** « janv. 2027 » pour le mois 0. */
export const formatShortDate = (month: number): string =>
  shortMonthName.format(new Date(START_YEAR, month, 1));

/** « janvier » pour le mois 0. */
export const formatMonthName = (month: number): string =>
  monthOnly.format(new Date(START_YEAR, month, 1));

/** « janv. » pour le mois 0. */
export const formatShortMonthName = (month: number): string =>
  shortMonthOnly.format(new Date(START_YEAR, month, 1));

/** « 3 ans et 4 mois », « 1 an », « 8 mois ». */
export function formatDuration(months: number): string {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts = [
    years > 0 && `${years}\u00a0an${years > 1 ? 's' : ''}`,
    (rest > 0 || years === 0) && `${rest}\u00a0mois`,
  ];
  return parts.filter(Boolean).join(' et ');
}

export const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export const getYear = (month: number): number => START_YEAR + Math.floor(month / 12);

/** Lit un montant saisi à la française (« 1 250,50 »). Renvoie NaN si ce n'est pas un nombre. */
export function parseAmount(input: string): number {
  const normalized = input.replace(/[\s€]/g, '').replace(',', '.');
  return /^\d+(\.\d*)?$|^\.\d+$/.test(normalized) ? Number(normalized) : NaN;
}

/** Arrondi au centime inférieur, pour proposer un maximum toujours accepté. */
export const floorToCents = (amount: number): number => Math.floor(amount * 100) / 100;
