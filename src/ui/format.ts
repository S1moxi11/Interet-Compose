/** La partie commence en janvier 2027, à 22 ans. */
const START_YEAR = 2027;
const START_AGE = 22;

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
const units = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 });
const monthName = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });

/** Remplace le trait d'union par un vrai signe moins, de la même largeur que le +. */
const withMinusSign = (text: string): string => text.replace('-', '−');

export const formatEuros = (amount: number): string => withMinusSign(euros.format(amount));
export const formatSignedEuros = (amount: number): string =>
  withMinusSign(signedEuros.format(amount));
export const formatCents = (amount: number): string => withMinusSign(cents.format(amount));
export const formatPercent = (rate: number): string => withMinusSign(percent.format(rate));
export const formatSignedPercent = (rate: number): string =>
  withMinusSign(signedPercent.format(rate));
export const formatUnits = (count: number): string => units.format(count);

/** « janvier 2027 » pour le mois 0. */
export const formatGameDate = (month: number): string =>
  monthName.format(new Date(START_YEAR, month, 1));

export const getAge = (month: number): number => START_AGE + Math.floor(month / 12);

/** Lit un montant saisi à la française (« 1 250,50 »). Renvoie NaN si ce n'est pas un nombre. */
export function parseAmount(input: string): number {
  const normalized = input.replace(/[\s€]/g, '').replace(',', '.');
  return /^\d+(\.\d*)?$|^\.\d+$/.test(normalized) ? Number(normalized) : NaN;
}

/** Arrondi au centime inférieur, pour proposer un maximum toujours accepté. */
export const floorToCents = (amount: number): number => Math.floor(amount * 100) / 100;
