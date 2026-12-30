import { dismissTalent, getHiringCost, hireTalent } from '../../core/hotelActions';
import { ALL_YEAR, forecastMonths, type HotelContext } from '../../core/hotel';
import { getOpenedHotels, getTalentCost, getTalentGain } from '../../core/hotelGroup';
import { sum } from '../../core/common';
import type { GameState, HotelGroup, HotelTalent } from '../../types';
import { AssetList, ExpandableRow, Facts } from '../components/AssetCard';
import { LockedRow } from '../components/LockedRow';
import { SignedValue } from '../components/SignedValue';
import { formatOf, formatShortEuros, formatSignedShortEuros } from '../format';
import { DecisionButton } from './DecisionButton';
import { ListSection } from './HotelLists';

interface HeadquartersProps {
  game: GameState;
  group: HotelGroup;
  context: HotelContext;
}

/** Équipe de direction : des talents qui profitent à tous les hôtels. */
export function Headquarters({ game, group, context }: HeadquartersProps) {
  const { rules, talents } = context.data;
  if (game.unlockedLevel < rules.headquartersLevel) {
    return (
      <LockedRow
        title="Équipe de direction"
        description="Directrice des revenus, chef exécutif, directeur des travaux\u00a0: des talents qui améliorent tous tes hôtels à la fois."
        level={rules.headquartersLevel}
        game={game}
      />
    );
  }
  const monthlyRevenue =
    sum(
      getOpenedHotels(group).map(
        (hotel) => forecastMonths({ ...hotel, project: null }, ALL_YEAR, context).revenue,
      ),
    ) / 12;
  return (
    <ListSection title="Équipe de direction">
      <AssetList>
        {talents.map((talent) => (
          <TalentRow
            key={talent.id}
            talent={talent}
            isHired={group.talentIds.includes(talent.id)}
            annualCost={getTalentCost(talent, monthlyRevenue, context.priceLevel) * 12}
            game={game}
            group={group}
            context={context}
          />
        ))}
      </AssetList>
    </ListSection>
  );
}

interface TalentRowProps {
  talent: HotelTalent;
  isHired: boolean;
  annualCost: number;
  game: GameState;
  group: HotelGroup;
  context: HotelContext;
}

function TalentRow({ talent, isHired, annualCost, game, group, context }: TalentRowProps) {
  const { id, name, role, description } = talent;
  return (
    <ExpandableRow
      title={name}
      subtitle={role}
      aside={
        <span className="shrink-0 text-right text-sm tabular-nums">
          {isHired ? (
            <span className="font-medium">Dans l’équipe</span>
          ) : (
            <span className="text-ink-soft">{formatShortEuros(annualCost)}/an</span>
          )}
        </span>
      }
    >
      <p className="text-pretty">{description}</p>
      <TalentFacts
        talent={talent}
        isHired={isHired}
        annualCost={annualCost}
        group={group}
        context={context}
      />
      <p className="mt-3 mb-5 text-sm text-ink-soft">
        Le coût et les effets grandissent avec ton groupe.
      </p>
      <DecisionButton
        game={game}
        variant={isHired ? 'outline' : 'primary'}
        action={(state) => (isHired ? dismissTalent(state, id) : hireTalent(state, id))}
      >
        {isHired ? `Se séparer ${formatOf(name)}` : `Recruter ${name}`}
      </DecisionButton>
    </ExpandableRow>
  );
}

/** Coût et gain d'un talent. À part, car le gain ne se calcule que si la fiche est ouverte. */
function TalentFacts({
  talent,
  isHired,
  annualCost,
  group,
  context,
}: Pick<TalentRowProps, 'talent' | 'isHired' | 'annualCost' | 'group' | 'context'>) {
  const gain = getTalentGain(group, talent.id, context.priceLevel, context.data);
  const items = [
    { label: 'Coût avec son équipe', value: `${formatShortEuros(annualCost)}/an` },
    // Les économies sur les chantiers et les crédits dépendent des projets à venir.
    ...(Math.abs(gain) >= 1
      ? [
          {
            label: 'Gain estimé',
            value: <SignedValue value={gain}>{formatSignedShortEuros(gain)}/an</SignedValue>,
          },
        ]
      : []),
    ...(isHired
      ? []
      : [
          {
            label: 'Prime d’arrivée',
            value: formatShortEuros(getHiringCost(talent.annualCost, context)),
          },
        ]),
  ];
  return <Facts items={items} />;
}
