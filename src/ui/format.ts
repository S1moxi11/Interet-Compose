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
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 });
const signedPercent = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});
const signedCents = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  signDisplay: 'exceptZero',
});
const units = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 });
const shortMonthName = new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric' });
const monthOnly = new Intl.DateTimeFormat('fr-FR', { month: 'long' });
const monthName = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });

/**
 * Remplace le trait d'union par un vrai signe moins, de la même largeur que le +, et l'espace fine
 * des milliers, absente de la police du jeu, par une espace insécable normale.
 */
const polish = (text: string): string => text.replace('-', '−').replaceAll('\u202f', '\u00a0');

export const formatEuros = (amount: number): string => polish(euros.format(amount));
export const formatSignedEuros = (amount: number): string =>
  polish(signedEuros.format(amount));
export const formatCents = (amount: number): string => polish(cents.format(amount));
export const formatSignedCents = (amount: number): string =>
  polish(signedCents.format(amount));
export const formatPercent = (rate: number): string => polish(percent.format(rate));
export const formatSignedPercent = (rate: number): string =>
  polish(signedPercent.format(rate));
export const formatUnits = (count: number): string => polish(units.format(count));

/** « janvier 2027 » pour le mois 0. */
export const formatGameDate = (month: number): string =>
  monthName.format(new Date(START_YEAR, month, 1));

/** « janv. 2027 » pour le mois 0. */
export const formatShortDate = (month: number): string =>
  shortMonthName.format(new Date(START_YEAR, month, 1));

/** « janvier » pour le mois 0. */
export const formatMonthName = (month: number): string =>
  monthOnly.format(new Date(START_YEAR, month, 1));

export const getYear = (month: number): number => START_YEAR + Math.floor(month / 12);

export const getAge = (month: number, startAge: number): number =>
  startAge + Math.floor(month / 12);

/** Lit un montant saisi à la française (« 1 250,50 »). Renvoie NaN si ce n'est pas un nombre. */
export function parseAmount(input: string): number {
  const normalized = input.replace(/[\s€]/g, '').replace(',', '.');
  return /^\d+(\.\d*)?$|^\.\d+$/.test(normalized) ? Number(normalized) : NaN;
}

/** Arrondi au centime inférieur, pour proposer un maximum toujours accepté. */
export const floorToCents = (amount: number): number => Math.floor(amount * 100) / 100;
