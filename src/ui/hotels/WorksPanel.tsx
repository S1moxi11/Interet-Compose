import { useState } from 'react';
import { startHotelWork } from '../../core/hotelActions';
import {
  getAppeal,
  getDestination,
  getHotelValue,
  getNextCategory,
  getProjectQuote,
  getWorkGain,
  applyWork,
  type HotelContext,
} from '../../core/hotel';
import type { GameState, Hotel, HotelWork } from '../../types';
import { ExpandableRow } from '../components/AssetCard';
import { Choices } from '../components/Choices';
import { Meter } from '../components/Meter';
import { OptionList } from '../components/OptionList';
import { Row } from '../components/Row';
import { SignedValue } from '../components/SignedValue';
import { Slider } from '../components/Slider';
import {
  formatRating,
  formatRooms,
  formatShortEuros,
  formatSignedShortEuros,
} from '../format';
import { DemandShare } from './DemandShare';
import { GroupPayment } from './GroupPayment';
import {
  describeCondition,
  describeWork,
  getAmenityName,
  isWornOut,
} from './hotelText';

interface WorksPanelProps {
  game: GameState;
  hotel: Hotel;
  context: HotelContext;
}

/** Travaux : un seul chantier à la fois par hôtel. */
export function WorksPanel(props: WorksPanelProps) {
  const { hotel, context } = props;
  const { condition, project } = hotel;
  if (project) {
    return <CurrentProject hotel={hotel} />;
  }
  const next = getNextCategory(hotel, context.data);
  const hasMoreAmenities = hotel.amenityIds.length < context.data.amenities.length;
  return (
    <div>
      <div className="mb-2.5 flex justify-between text-sm">
        <span className="font-medium">État de l’hôtel</span>
        <span className="tabular-nums">
          {describeCondition(condition)}, {Math.round(condition * 100)} sur 100
        </span>
      </div>
      <Meter
        label="État de l’hôtel"
        ratio={condition}
        valueText={describeCondition(condition)}
        tone={isWornOut(hotel) ? 'bad' : 'default'}
      />
      <p className="mt-2 text-sm text-pretty text-ink-soft">
        L’état compte beaucoup dans la note. Il baisse avec le temps et le passage des clients.
      </p>
      <div className="-mx-5 mt-6 divide-y divide-line border-y border-line">
        <ExpandableRow title="Rénover" subtitle="Remettre à neuf, ou changer de style" aside={null}>
          <RenovationForm {...props} />
        </ExpandableRow>
        {hasMoreAmenities && (
          <ExpandableRow title="Installer un équipement" subtitle={listAmenities(hotel)} aside={null}>
            <AmenityForm {...props} />
          </ExpandableRow>
        )}
        {hotel.maxRooms > hotel.rooms && (
          <ExpandableRow
            title="Agrandir"
            subtitle={`Place pour ${formatRooms(hotel.maxRooms - hotel.rooms)} de plus`}
            aside={null}
          >
            <ExtensionForm {...props} />
          </ExpandableRow>
        )}
        {next && (
          <ExpandableRow
            title={`Passer en ${next.name}`}
            subtitle="Une autre clientèle, d’autres exigences"
            aside={null}
          >
            <UpgradeForm {...props} />
          </ExpandableRow>
        )}
      </div>
    </div>
  );
}

const listAmenities = ({ amenityIds }: Hotel): string =>
  amenityIds.length === 0
    ? 'Aucun pour l’instant'
    : `Déjà là\u00a0: ${amenityIds.map(getAmenityName).join(', ')}`;

function CurrentProject({ hotel }: { hotel: Hotel }) {
  const { project } = hotel;
  if (!project) {
    return null;
  }
  const { work, cost, totalMonths, monthsLeft, closedShare } = project;
  const closed =
    closedShare === 1
      ? 'Aucune chambre à louer d’ici là.'
      : closedShare > 0
        ? 'La moitié des chambres reste ouverte.'
        : 'L’hôtel reste ouvert, un peu bruyant.';
  return (
    <section>
      <h3 className="font-medium">{describeWork(work, hotel)}</h3>
      <p className="mt-1 mb-4 text-sm text-pretty text-ink-soft">{closed}</p>
      <Meter
        label="Avancement du chantier"
        ratio={1 - monthsLeft / totalMonths}
        valueText={`Encore ${monthsLeft} mois`}
      />
      <dl className="mt-4 space-y-1.5 text-sm">
        <Row label="Fin des travaux" value={`dans ${monthsLeft} mois`} />
        <Row label="Prix payé" value={formatShortEuros(cost)} />
      </dl>
    </section>
  );
}

/** Devis d'un chantier, effet attendu et bouton pour le lancer. */
function WorkOffer({
  game,
  hotel,
  context,
  work,
  submitLabel,
}: WorksPanelProps & { work: HotelWork; submitLabel: string }) {
  const { cost, months } = getProjectQuote(hotel, work, context);
  const gain = getWorkGain(hotel, work, context);
  const valueGain =
    getHotelValue(applyWork(hotel, work), context) - getHotelValue(hotel, context);
  return (
    <div className="mt-5 space-y-4 border-t border-line pt-5">
      <dl className="space-y-1.5 text-sm">
        <Row label="Prix des travaux" value={formatShortEuros(cost)} isStrong />
        <Row label="Durée" value={`${months} mois`} />
        <Row
          label="Bénéfice à terme"
          value={<SignedValue value={gain}>{formatSignedShortEuros(gain)}/an</SignedValue>}
        />
        <Row
          label="Valeur de l’hôtel"
          value={
            <SignedValue value={valueGain}>{formatSignedShortEuros(valueGain)}</SignedValue>
          }
        />
      </dl>
      <GroupPayment
        game={game}
        amount={cost}
        action={(state) => startHotelWork(state, hotel.id, work)}
        submitLabel={submitLabel}
      />
    </div>
  );
}

/** Styles proposés, avec leur succès dans la ville de l'hôtel. */
export function StylePicker({
  destinationId,
  selected,
  context,
  onSelect,
}: {
  destinationId: string;
  selected: string;
  context: HotelContext;
  onSelect: (styleId: string) => void;
}) {
  const { styles, destinations } = context.data;
  const affinities = destinations.find(({ id }) => id === destinationId)?.affinities ?? {};
  return (
    <OptionList
      legend="Style"
      options={styles.map(({ id, name, description, demandRate }) => ({
        value: id,
        name,
        description,
        aside: <DemandShare rate={demandRate + (affinities[id] ?? 0)} />,
      }))}
      selected={selected}
      onSelect={onSelect}
    />
  );
}

function RenovationForm(props: WorksPanelProps) {
  const { hotel, context } = props;
  const [styleId, setStyleId] = useState(hotel.styleId);
  const [pace, setPace] = useState<'closed' | 'phased'>('closed');
  const createWork = (isPhased: boolean): HotelWork => ({ kind: 'renovation', styleId, isPhased });
  const getMonths = (isPhased: boolean) =>
    getProjectQuote(hotel, createWork(isPhased), context).months;
  return (
    <>
      <StylePicker
        destinationId={hotel.destinationId}
        selected={styleId}
        context={context}
        onSelect={setStyleId}
      />
      <div className="mt-6">
        <Choices
          legend="Chantier"
          options={[
            { value: 'closed', label: `Hôtel fermé, ${getMonths(false)} mois` },
            { value: 'phased', label: `Par étages, ${getMonths(true)} mois` },
          ]}
          selected={pace}
          onSelect={setPace}
        />
      </div>
      <WorkOffer {...props} work={createWork(pace === 'phased')} submitLabel="Lancer la rénovation" />
    </>
  );
}

function AmenityForm(props: WorksPanelProps) {
  const { hotel, context } = props;
  const missing = context.data.amenities.filter(({ id }) => !hotel.amenityIds.includes(id));
  const [chosenId, setChosenId] = useState(missing[0].id);
  // L'équipement choisi vient peut-être d'être installé.
  const amenityId = missing.some(({ id }) => id === chosenId) ? chosenId : missing[0].id;
  return (
    <>
      <OptionList
        legend="Équipement"
        options={missing.map(({ id, name, description }) => {
          const gain = getWorkGain(hotel, { kind: 'amenity', amenityId: id }, context);
          return {
            value: id,
            name,
            description,
            aside: <SignedValue value={gain}>{formatSignedShortEuros(gain)}/an</SignedValue>,
          };
        })}
        selected={amenityId}
        onSelect={setChosenId}
      />
      <WorkOffer {...props} work={{ kind: 'amenity', amenityId }} submitLabel="Lancer les travaux" />
    </>
  );
}

function ExtensionForm(props: WorksPanelProps) {
  const { hotel } = props;
  const room = hotel.maxRooms - hotel.rooms;
  const [rooms, setRooms] = useState(room);
  const count = Math.min(rooms, room);
  return (
    <>
      <p className="font-medium">
        {formatRooms(count)} de plus, {hotel.rooms + count} au total
      </p>
      {room > 1 && (
        <Slider
          label="Chambres à construire"
          valueText={formatRooms(count)}
          value={count}
          min={1}
          max={room}
          step={1}
          onChange={setRooms}
        />
      )}
      <WorkOffer {...props} work={{ kind: 'extension', rooms: count }} submitLabel="Lancer l’agrandissement" />
    </>
  );
}

function UpgradeForm(props: WorksPanelProps) {
  const { game, hotel, context } = props;
  const [styleId, setStyleId] = useState(hotel.styleId);
  const next = getNextCategory(hotel, context.data);
  if (!next) {
    return null;
  }
  const appeal = getAppeal(getDestination(context.data, hotel), next.stars);
  const conditions = [
    {
      label: `Note d’au moins ${formatRating(next.minRating)}`,
      isMet: hotel.rating >= next.minRating,
      progress: formatRating(hotel.rating),
    },
    ...(next.minAmenities > 0
      ? [
          {
            label: `Équipements\u00a0: ${next.minAmenities} au moins`,
            isMet: hotel.amenityIds.length >= next.minAmenities,
            progress: `${hotel.amenityIds.length} sur ${next.minAmenities}`,
          },
        ]
      : []),
    ...(next.unlockLevel > game.unlockedLevel
      ? [
          {
            label: `Niveau ${next.unlockLevel}`,
            isMet: false,
            progress: `Niveau ${game.unlockedLevel}`,
          },
        ]
      : []),
  ];
  return (
    <>
      <p className="mb-4 text-sm text-pretty text-ink-soft">
        {describeAppeal(appeal)} Les travaux comprennent une rénovation complète, et l’hôtel ferme
        pendant le chantier.
      </p>
      <dl className="mb-6 space-y-1.5 text-sm">
        {conditions.map(({ label, isMet, progress }) => (
          <Row
            key={label}
            label={label}
            value={<span className={isMet ? 'text-gain' : ''}>{isMet ? 'Rempli' : progress}</span>}
          />
        ))}
      </dl>
      <StylePicker
        destinationId={hotel.destinationId}
        selected={styleId}
        context={context}
        onSelect={setStyleId}
      />
      <WorkOffer
        {...props}
        work={{ kind: 'upgrade', styleId }}
        submitLabel={`Passer en ${next.name}`}
      />
    </>
  );
}

/** Clientèle d'une ville pour une catégorie. */
export function describeAppeal(appeal: number): string {
  if (appeal === 0) return 'Cette ville n’a pas de clientèle pour cette catégorie.';
  if (appeal < 0.9) return 'Peu de voyageurs cherchent cette catégorie ici.';
  return appeal < 1.1
    ? 'La clientèle existe pour cette catégorie.'
    : 'Les voyageurs réclament cette catégorie ici.';
}
