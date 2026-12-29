import { useState } from 'react';
import { requireById } from '../../core/common';
import {
  forecastStandardYear,
  getAppeal,
  getCategory,
  getHotelValue,
  getProjectQuote,
  MAX_NAME_LENGTH,
  type HotelContext,
} from '../../core/hotel';
import {
  buildHotel,
  createBuilding,
  getPlanQuote,
  previewGroup,
} from '../../core/hotelActions';
import type { ActionResult, GameState, HotelGroup, HotelPlan, HotelStars } from '../../types';
import { Choices } from '../components/Choices';
import { Dialog } from '../components/Dialog';
import { OptionCard } from '../components/OptionList';
import { Row } from '../components/Row';
import { SignedValue } from '../components/SignedValue';
import { Slider } from '../components/Slider';
import {
  formatRooms,
  formatShortEuros,
  formatSignedPercent,
  formatSignedShortEuros,
} from '../format';
import { DEFAULT_LOAN, FinancingPicker, toFinancing } from './FinancingPicker';
import { GroupPayment } from './GroupPayment';
import { SeasonBars } from './SeasonBars';
import { describeAppeal, StylePicker } from './WorksPanel';

const FIRST_ROOMS = 30;

interface BuildDrawerProps {
  game: GameState;
  group: HotelGroup;
  context: HotelContext;
  onClose: () => void;
}

/** Hôtel dessiné de zéro : la ville, les étoiles, la taille, le style, puis le financement. */
export function BuildDrawer({ game, group, context, onClose }: BuildDrawerProps) {
  const { data } = context;
  const { roomRange } = data.rules.construction;
  const destinations = data.destinations.filter(({ unlockLevel }) => unlockLevel <= game.unlockedLevel);

  const [destinationId, setDestinationId] = useState(destinations[0].id);
  const [wantedStars, setWantedStars] = useState<HotelStars>(3);
  const [rooms, setRooms] = useState(FIRST_ROOMS);
  const [styleId, setStyleId] = useState(data.styles[0].id);
  const [amenityIds, setAmenityIds] = useState<string[]>([]);
  /** null tant que le joueur n'a rien écrit : le nom proposé suit la ville. */
  const [customName, setCustomName] = useState<string | null>(null);
  const [choice, setChoice] = useState(DEFAULT_LOAN);

  const destination = requireById(data.destinations, destinationId);
  const categories = data.categories.filter(
    ({ stars, unlockLevel }) =>
      unlockLevel <= game.unlockedLevel && getAppeal(destination, stars) > 0,
  );
  // Toutes les villes n'accueillent pas toutes les catégories.
  const { stars } = categories.find((category) => category.stars === wantedStars) ?? categories[0];
  const usedNames = [...group.hotels, ...group.listings].map(({ name }) => name);
  const suggestedName =
    destination.hotelNames.find((name) => !usedNames.includes(name)) ?? destination.name;
  const plan: HotelPlan = {
    name: customName ?? suggestedName,
    destinationId,
    stars,
    rooms,
    styleId,
    amenityIds,
  };
  const building = createBuilding(plan);

  const toggleAmenity = (amenityId: string) =>
    setAmenityIds((current) =>
      current.includes(amenityId)
        ? current.filter((id) => id !== amenityId)
        : [...current, amenityId],
    );

  const quote = getPlanQuote(plan, choice.durationMonths, context);
  const { cost, months } = quote;
  const financing = toFinancing(choice, quote.maxLoan);
  const amount = cost - financing.borrowed;
  const build = (state: GameState): ActionResult => buildHotel(state, plan, financing);
  const value = getHotelValue(building, context);
  const { minAmenities } = getCategory(data, stars);

  return (
    <Dialog
      title="Construire un hôtel"
      // Reste visible pendant que le joueur dessine : chaque choix y montre aussitôt son effet.
      eyebrow={`Chantier ${formatShortEuros(cost)} · Valeur ${formatShortEuros(value)}`}
      onClose={onClose}
      isDrawer
      isWide
    >
      <div className="mt-5 space-y-9">
        <Choices
          legend="Ville"
          options={destinations.map(({ id, name }) => ({ value: id, label: name }))}
          selected={destinationId}
          onSelect={setDestinationId}
        />
        <SeasonBars
          destination={destination}
          trend={context.trends[destinationId] ?? 0}
          month={game.month}
        />
        <div>
          <Choices
            legend="Catégorie"
            options={categories.map((category) => ({ value: category.stars, label: category.name }))}
            selected={stars}
            onSelect={setWantedStars}
          />
          <p className="mt-3 text-sm text-ink-soft">{describeAppeal(getAppeal(destination, stars))}</p>
        </div>
        <div>
          <p className="font-medium">{formatRooms(rooms)}</p>
          <Slider
            label="Nombre de chambres"
            valueText={formatRooms(rooms)}
            value={rooms}
            min={roomRange[0]}
            max={roomRange[1]}
            step={1}
            onChange={setRooms}
          />
          <p className="text-sm text-ink-soft">
            Le terrain garde de la place pour {formatRooms(building.maxRooms - rooms)} de plus.
          </p>
        </div>
        <StylePicker
          destinationId={destinationId}
          selected={styleId}
          context={context}
          onSelect={setStyleId}
        />
        <fieldset>
          <legend className="font-medium">Équipements</legend>
          <p className="mt-1 mb-3 text-sm text-ink-soft">
            {minAmenities > 0
              ? `Il en faut au moins ${minAmenities} pour cette catégorie, tu en as ${amenityIds.length}.`
              : 'Aucun n’est obligatoire pour cette catégorie.'}
          </p>
          <div className="space-y-2">
            {data.amenities.map(({ id, name, description }) => {
              const affinity = destination.affinities[id] ?? 0;
              const { cost: price } = getProjectQuote(
                building,
                { kind: 'amenity', amenityId: id },
                context,
              );
              return (
                <OptionCard
                  key={id}
                  type="checkbox"
                  isChecked={amenityIds.includes(id)}
                  onChange={() => toggleAmenity(id)}
                  name={name}
                  description={description}
                  aside={
                    <>
                      <span className="block font-medium">{formatShortEuros(price)}</span>
                      <SignedValue value={affinity}>{formatSignedPercent(affinity)}</SignedValue>{' '}
                      <span className="text-ink-soft">clients</span>
                    </>
                  }
                />
              );
            })}
          </div>
        </fieldset>
        <label className="block">
          <span className="mb-2 block font-medium">Nom de l’hôtel</span>
          <input
            type="text"
            autoComplete="off"
            maxLength={MAX_NAME_LENGTH}
            value={plan.name}
            onChange={(event) => setCustomName(event.target.value)}
            className="min-h-11 w-full rounded-full border border-line bg-canvas px-5"
          />
        </label>
        <FinancingPicker
          annualProfit={forecastStandardYear(building, context)}
          context={context}
          choice={choice}
          offer={quote}
          groupAfter={previewGroup(game, amount, build)}
          onChange={setChoice}
        />
        <section className="space-y-5 border-t border-line pt-6">
          <dl className="space-y-1.5 text-sm">
            <Row label="Prix du chantier" value={formatShortEuros(cost)} />
            <Row label="Crédit" value={formatShortEuros(-financing.borrowed)} />
            <Row label="À payer par le groupe" value={formatShortEuros(amount)} isStrong />
            <Row label="Ouverture" value={`dans ${months} mois`} />
            <Row
              label="Bénéfice de la première année"
              value={formatShortEuros(forecastStandardYear(building, context))}
            />
            <Row label="Valeur à l’ouverture" value={formatShortEuros(value)} />
            <Row
              label="Valeur créée"
              value={
                <SignedValue value={value - cost}>{formatSignedShortEuros(value - cost)}</SignedValue>
              }
            />
          </dl>
          <p className="text-sm text-pretty text-ink-soft">
            {value < cost &&
              'Terminé, l’hôtel vaudrait moins que le chantier\u00a0: plus de chambres ou une ville plus chère changeraient tout. '}
            Les mensualités commencent tout de suite, les clients seulement à l’ouverture : garde
            de quoi tenir jusque-là.
          </p>
          <GroupPayment
            game={game}
            amount={amount}
            action={build}
            submitLabel="Lancer la construction"
            onDone={onClose}
          />
        </section>
      </div>
    </Dialog>
  );
}
