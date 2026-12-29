import type { RequirementProgress } from '../core/unlocks';
import type { ActionError } from '../types';
import { formatEuros } from './format';

export const ERROR_MESSAGES: Record<ActionError, string> = {
  'game-over': 'La partie est terminée.',
  'event-pending': 'Réponds d’abord à l’événement en cours.',
  'no-event-pending': 'Cet événement est déjà passé.',
  'unknown-choice': 'Ce choix n’existe pas.',
  'unknown-asset': 'Ce placement n’existe pas.',
  'locked-asset': 'Ce placement est encore verrouillé.',
  'invalid-amount': 'Saisis un montant supérieur à 0.',
  'insufficient-funds': 'Il n’y a pas assez d’argent sur ton compte courant.',
  'insufficient-holdings': 'Tu ne possèdes pas autant.',
  'deposit-cap-exceeded': 'Ce versement dépasserait le plafond du livret.',
  'invalid-loan-duration': 'La banque n’accepte pas cette durée.',
  'down-payment-too-low': 'La banque demande un apport plus élevé.',
  'debt-ratio-exceeded':
    'La banque refuse : tes mensualités dépasseraient la part autorisée de tes revenus. Augmente l’apport ou la durée.',
  'business-limit-reached': 'Tu diriges déjà une entreprise. Vends-la avant d’en créer une autre.',
};

/** Arrondi vers le bas : « 3 sur 3 » n'apparaît que si la condition est remplie. */
const formatProgress = (value: number): string =>
  (Math.floor(value * 10) / 10).toLocaleString('fr-FR');

/** Texte d'une condition de niveau ou d'objectif, avec l'avancement du joueur. */
export function describeRequirement({ metric, required, current }: RequirementProgress): {
  label: string;
  progress: string;
} {
  switch (metric) {
    case 'month':
      return {
        label: `Jouer ${required} mois`,
        progress: `${Math.min(current, required)} sur ${required}`,
      };
    case 'netWorth':
      return {
        label: `Atteindre ${formatEuros(required)} de patrimoine net`,
        progress: formatEuros(current),
      };
    case 'emergencyFundMonths':
      return {
        label: `Épargner ${required} mois de dépenses sur ton livret`,
        progress: `${formatProgress(current)} sur ${required}`,
      };
    case 'yearsOfExpenses':
      return {
        label: `Posséder ${required} ans de dépenses`,
        progress: `${formatProgress(Math.max(0, current))} sur ${required}`,
      };
    case 'propertyCount':
      return {
        label: `Posséder ${required} logements`,
        progress: `${current} sur ${required}`,
      };
  }
}
