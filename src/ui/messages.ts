import type { RequirementProgress } from '../core/unlocks';
import type { ActionError } from '../types';
import { formatEuros, formatRating } from './format';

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
    'La banque refuse\u00a0: tes mensualités dépasseraient la part autorisée de tes revenus. Augmente l’apport ou la durée.',
  'business-limit-reached': 'Tu diriges déjà une entreprise. Vends-la avant d’en créer une autre.',
  'goal-not-reached': 'Atteins d’abord ton objectif actuel.',
  'invalid-name': 'Choisis un nom.',
  'no-hotel-group': 'Fonde d’abord ton groupe hôtelier.',
  'hotel-group-exists': 'Tu diriges déjà un groupe hôtelier.',
  'unknown-hotel': 'Cet hôtel n’est plus disponible.',
  'unknown-option': 'Ce choix n’est pas possible ici.',
  'insufficient-group-funds': 'Il n’y a pas assez d’argent dans la trésorerie du groupe.',
  'loan-too-large': 'La banque ne prête pas autant sur cet hôtel.',
  'price-is-final': 'Le vendeur ne discutera plus le prix.',
  'already-audited': 'Tu connais déjà l’état réel de cet hôtel.',
  'project-in-progress': 'Un chantier est déjà en cours dans cet hôtel.',
  'nothing-to-renovate': 'L’hôtel est comme neuf\u00a0: il n’y a rien à rénover.',
  'no-room-to-extend': 'Le terrain ne permet pas autant de chambres.',
  'no-clientele': 'Cette ville n’a pas de clientèle pour cette catégorie.',
  'missing-amenities': 'Il manque des équipements pour ce classement.',
  'rating-too-low': 'La note des clients est encore trop basse pour ce classement.',
  'already-hired': 'Cette personne travaille déjà pour toi.',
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
    case 'hotelCount':
      return { label: `Diriger ${required} hôtels`, progress: `${current} sur ${required}` };
    case 'hotelRoomCount':
      return { label: `Réunir ${required} chambres`, progress: `${current} sur ${required}` };
    case 'hotelRating':
      return {
        label: `Obtenir ${formatRating(required)} de note moyenne`,
        progress: `${formatRating(current)} sur 10`,
      };
  }
}
