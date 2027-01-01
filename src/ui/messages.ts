import { FLAT_TAX_RATE } from '../core/finance';
import type { RequirementProgress } from '../core/unlocks';
import { getDeductibleLosses } from '../core/wealth';
import type { ActionError, GameState, SecurityAsset } from '../types';
import { formatCents, formatEuros, formatPercent, formatRating } from './format';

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
  'deposit-cap-exceeded': 'Ce versement dépasserait le plafond autorisé.',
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
  'pea-exists': 'Tu as déjà un PEA ouvert.',
  'no-pea': 'Ouvre d’abord un PEA.',
  'pea-too-young': 'Avant ses cinq ans, un retrait fermerait ton PEA.',
  'not-listed': 'Un PEA n’accepte que des titres cotés en bourse.',
  'too-soon': 'Il est encore trop tôt pour retenter ta chance.',
  'home-too-small': 'Ce logement est trop petit pour ton foyer.',
  'home-unavailable': 'Ce logement n’est pas pour toi en ce moment.',
  'income-too-low':
    'Dossier refusé\u00a0: il faut gagner au moins trois fois ce loyer, ou avoir une solide épargne.',
  'car-required': 'Impossible de vivre ici sans voiture.',
  abroad: 'Cela attendra ton retour de l’étranger.',
  'already-owned': 'Tu l’as déjà.',
  'not-owned': 'Tu n’en as pas.',
  'sell-home-first': 'Vends d’abord ton logement actuel.',
  'partner-required': 'Il faut vivre à deux pour acheter à deux.',
  'appearance-locked': 'Tes traits ne changent plus une fois la partie commencée.',
};

/** Risque d'un titre en un mot, d'après l'ampleur de ses variations. */
export function getRiskLabel(volatility: number): string {
  if (volatility < 0.08) return 'Modéré';
  if (volatility < 0.2) return 'Élevé';
  return volatility < 0.5 ? 'Très élevé' : 'Extrême';
}

/** Ce qu'une vente retire du prix : sans gain, il n'y a pas d'impôt. */
export const describeDeductions = (before: GameState, after: GameState): string =>
  after.ledger.taxes > before.ledger.taxes ? 'frais et impôt sur le gain' : 'frais';

/** Perte que cette opération permettra de déduire ; négative si elle en utilise. */
const getNewLoss = (before: GameState, after: GameState): number =>
  getDeductibleLosses(after) - getDeductibleLosses(before);

const getCostBasis = (state: GameState, assetId: string): number =>
  state.holdings[assetId]?.costBasis ?? 0;

/** Ce que donnerait une vente de titres, et son effet sur les pertes reportées. */
export function describeSecuritySale(
  before: GameState,
  after: GameState,
  asset: SecurityAsset,
): string {
  const received = after.cash - before.cash;
  const sale = `Tu recevras ${formatCents(received)}, ${describeDeductions(before, after)} déduits.`;
  const newLoss = getNewLoss(before, after);
  if (newLoss >= 1) {
    return `${sale} Ta perte de ${formatEuros(newLoss)} se déduira de tes prochains gains en bourse.`;
  }
  if (newLoss <= -1) {
    return `${sale} Tes pertes passées effacent l’impôt sur ${formatEuros(-newLoss)} de gain.`;
  }
  const soldCostBasis = getCostBasis(before, asset.id) - getCostBasis(after, asset.id);
  return !asset.isListed && soldCostBasis - received >= 1
    ? `${sale} Cette perte ne réduira pas tes impôts\u00a0: seules celles de la bourse se déduisent.`
    : sale;
}

/** Ce qu'il faut savoir avant de fermer un PEA. */
export function describePeaClosing(before: GameState, after: GameState, isMature: boolean): string {
  const newLoss = getNewLoss(before, after);
  if (newLoss >= 1) {
    return `Ta perte de ${formatEuros(newLoss)} se déduira de tes prochains gains en bourse, mais un nouveau plan repartirait pour cinq ans.`;
  }
  return isMature
    ? 'Un nouveau plan repartirait pour cinq ans\u00a0: un simple retrait suffit souvent.'
    : `Le gain serait imposé à ${formatPercent(FLAT_TAX_RATE)}, et un nouveau plan repartirait pour cinq ans.`;
}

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
