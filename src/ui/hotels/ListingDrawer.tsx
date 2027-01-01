import { useState } from 'react';
import { requireById } from '../../core/common';
import {
  forecastStandardYear,
  getDestination,
  getNormalAnnualProfit,
  getProjectQuote,
  type HotelContext,
} from '../../core/hotel';
import {
  auditListing,
  buyHotel,
  getPurchaseQuote,
  negotiateListing,
  previewGroup,
} from '../../core/hotelActions';
import {
  DISCOUNTS,
  getAuditCost,
  getEstimatedValue,
  getKnownBuilding,
  getNegotiationOdds,
  hasExposedFlaw,
} from '../../core/hotelMarket';
import type { ActionResult, GameState, HotelListing } from '../../types';
import { Facts } from '../components/AssetCard';
import { Choices } from '../components/Choices';
import { Dialog } from '../components/Dialog';
import { Render } from '../components/Render';
import { Row } from '../components/Row';
import {
  formatPercent,
  formatRating,
  formatRooms,
  formatShortEuros,
  formatWholePercent,
} from '../format';
import { getHotelRender } from '../renders';
import { DecisionButton } from './DecisionButton';
import { DEFAULT_LOAN, FinancingPicker, toFinancing } from './FinancingPicker';
import { GroupPayment } from './GroupPayment';
import {
  describeCondition,
  describePlace,
  getAmenityName,
  getStyleName,
} from './hotelText';
import { SeasonBars } from './SeasonBars';

interface ListingDrawerProps {
  game: GameState;
  listing: HotelListing;
  context: HotelContext;
  onClose: () => void;
}

/** Dossier d'un hôtel à vendre : le lieu, les murs, le prix, puis le financement. */
export function ListingDrawer({ game, listing, context, onClose }: ListingDrawerProps) {
  const { data } = context;
  const seller = requireById(data.sellers, listing.sellerId);
  const monthsLeft = listing.lastMonth - game.month + 1;
  return (
    <Dialog
      title={listing.name}
      eyebrow={`${describePlace(listing)} · ${formatRooms(listing.rooms)}`}
      onClose={onClose}
      isDrawer
      isWide
    >
      <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">
        {formatShortEuros(listing.price)}
      </p>
      <p className="mt-1 text-sm text-ink-soft">
        {monthsLeft > 1 ? `Encore ${monthsLeft} mois en vente` : 'Dernier mois en vente'}
      </p>
      <Render name={getHotelRender(listing.stars)} className="mt-5" />
      <p className="mt-5 text-pretty">{seller.story}</p>
      <HotelFacts listing={listing} context={context} />

      <div className="mt-9 space-y-9">
        <Audit game={game} listing={listing} context={context} />
        <SeasonBars
          destination={getDestination(data, listing)}
          trend={context.trends[listing.destinationId] ?? 0}
          month={game.month}
        />
        <Negotiation game={game} listing={listing} context={context} />
        <Purchase game={game} listing={listing} context={context} />
      </div>
    </Dialog>
  );
}

type SectionProps = Omit<ListingDrawerProps, 'onClose'>;

function HotelFacts({ listing, context }: Pick<SectionProps, 'listing' | 'context'>) {
  const profit = forecastStandardYear(getKnownBuilding(listing), context);
  const { price, fees } = getPurchaseQuote(listing, DEFAULT_LOAN.durationMonths, context);
  const { amenityIds, rooms, maxRooms } = listing;
  return (
    <Facts
      items={[
        { label: 'Valeur estimée', value: formatShortEuros(getEstimatedValue(listing, context)) },
        { label: 'Bénéfice actuel', value: `${formatShortEuros(profit)}/an` },
        { label: 'Rendement, frais compris', value: formatPercent(profit / (price + fees)) },
        { label: 'Note des clients', value: formatRating(listing.rating) },
        {
          label: 'Bénéfice avec une bonne note',
          value: `${formatShortEuros(getNormalAnnualProfit(listing, context))}/an`,
        },
        { label: 'Style', value: getStyleName(listing.styleId) },
        {
          label: 'Agrandissement',
          value: maxRooms > rooms ? `Jusqu’à ${formatRooms(maxRooms)}` : 'Impossible',
        },
        {
          label: 'Équipements',
          value: amenityIds.length > 0 ? amenityIds.map(getAmenityName).join(', ') : 'Aucun',
        },
      ]}
    />
  );
}

/** État des lieux : la parole du vendeur, ou celle d'un expert. */
function Audit({ game, listing, context }: SectionProps) {
  const { condition } = getKnownBuilding(listing);
  const { cost } = getProjectQuote(
    getKnownBuilding(listing),
    { kind: 'renovation', styleId: listing.styleId, isPhased: false },
    context,
  );
  const auditCost = getAuditCost(listing, context);
  return (
    <section>
      <h3 className="font-medium">État des lieux</h3>
      <dl className="mt-3 space-y-1.5 text-sm">
        <Row
          label={listing.isAudited ? 'Selon l’expert' : 'Selon le vendeur'}
          value={`${describeCondition(condition)}, ${Math.round(condition * 100)} sur 100`}
          isStrong
        />
        <Row label="Remise à neuf" value={formatShortEuros(cost)} />
      </dl>
      <p className="mt-3 mb-4 text-sm text-pretty text-ink-soft">
        {!listing.isAudited
          ? 'Un vendeur sur deux embellit la réalité. Un expert te dit la vérité, et un défaut caché aide à négocier.'
          : hasExposedFlaw(listing)
            ? `Le vendeur annonçait ${Math.round(listing.claimedCondition * 100)} sur 100. De quoi faire baisser le prix.`
            : 'Le vendeur disait vrai.'}
      </p>
      {!listing.isAudited && (
        <DecisionButton
          game={game}
          variant="outline"
          action={(state) => auditListing(state, listing.id)}
        >
          Envoyer un expert, {formatShortEuros(auditCost)}
        </DecisionButton>
      )}
    </section>
  );
}

function describeOdds(odds: number): string {
  if (odds >= 0.7) return 'Il devrait accepter';
  if (odds >= 0.4) return 'Une chance sur deux';
  return odds >= 0.15 ? 'Peu probable' : 'Presque aucune chance';
}

/** Une seule demande de remise par annonce. */
function Negotiation({ game, listing, context }: SectionProps) {
  const [discount, setDiscount] = useState<number>(DISCOUNTS[1]);
  const { negotiation } = listing;
  if (negotiation) {
    const share = formatWholePercent(negotiation.discount);
    return (
      <section>
        <h3 className="font-medium">Négociation</h3>
        <p className="mt-2 text-sm text-pretty" role="status">
          {negotiation.isAccepted ? (
            <>
              <span className="font-medium text-gain">Remise de {share} acceptée.</span> Le prix est
              désormais ferme.
            </>
          ) : (
            <>
              <span className="font-medium text-loss">Remise de {share} refusée.</span> Le vendeur
              ne discutera plus.
            </>
          )}
        </p>
      </section>
    );
  }
  const odds = getNegotiationOdds(listing, discount, game.month, context);
  return (
    <section>
      <Choices
        legend="Négocier"
        options={DISCOUNTS.map((value) => ({ value, label: `−${formatWholePercent(value)}` }))}
        selected={discount}
        onSelect={setDiscount}
      />
      <p className="mt-3 mb-4 text-sm text-pretty text-ink-soft">
        <span className="font-medium text-ink">
          {describeOdds(odds)} ({formatWholePercent(odds)}).
        </span>{' '}
        Tu n’as qu’un essai : ensuite, le prix ne bouge plus.
      </p>
      <DecisionButton
        game={game}
        variant="outline"
        action={(state) => negotiateListing(state, listing.id, discount)}
      >
        Proposer {formatShortEuros(listing.price * (1 - discount))}
      </DecisionButton>
    </section>
  );
}

function Purchase({ game, listing, context }: SectionProps) {
  const [choice, setChoice] = useState(DEFAULT_LOAN);
  const offer = getPurchaseQuote(listing, choice.durationMonths, context);
  const { price, fees, maxLoan } = offer;
  const financing = toFinancing(choice, maxLoan);
  const amount = price + fees - financing.borrowed;
  const buy = (state: GameState): ActionResult => buyHotel(state, listing.id, financing);
  return (
    <section className="space-y-6">
      <FinancingPicker
        annualProfit={forecastStandardYear(getKnownBuilding(listing), context)}
        context={context}
        choice={choice}
        offer={offer}
        groupAfter={previewGroup(game, amount, buy)}
        onChange={setChoice}
      />
      <dl className="space-y-1.5 border-t border-line pt-5 text-sm">
        <Row label="Prix" value={formatShortEuros(price)} />
        <Row label="Frais de notaire et taxes" value={formatShortEuros(fees)} />
        <Row label="Crédit" value={formatShortEuros(-financing.borrowed)} />
        <Row label="À payer par le groupe" value={formatShortEuros(amount)} isStrong />
      </dl>
      <GroupPayment game={game} amount={amount} action={buy} submitLabel="Acheter cet hôtel" />
    </section>
  );
}
