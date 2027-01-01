import { getAutoInvestQuote, type AutoInvestQuote } from '../core/autoInvest';
import { requireById } from '../core/common';
import { MATURE_PEA_TAX_RATE } from '../core/finance';
import { GAME_DATA } from '../core/gameData';
import { getLivingCost } from '../core/wealth';
import type { AutoInvestTarget, GameState } from '../types';
import { formatDuration, formatEuros, formatPercent, formatShortEuros } from './format';
import { getRiskLabel } from './messages';

/** « ETF Monde », ou « ETF Monde (PEA) » quand le titre est logé dans le plan. */
export const getTargetName = ({ assetId, isInPea }: AutoInvestTarget): string => {
  const { name } = requireById(GAME_DATA.assets, assetId);
  return isInPea ? `${name} (PEA)` : name;
};

/** Ce qu'il faut savoir d'une destination avant de la choisir : ce qu'elle rapporte, et à quel prix. */
export function describeTarget({ assetId, isInPea }: AutoInvestTarget): string {
  const asset = requireById(GAME_DATA.assets, assetId);
  if (asset.kind === 'savings') {
    return `${formatPercent(asset.annualRate)}/an garanti, jusqu’à ${formatEuros(asset.depositCap)}.`;
  }
  if (asset.kind !== 'security') {
    return asset.description;
  }
  const risk = getRiskLabel(asset.annualVolatility).toLowerCase();
  const tax = isInPea ? ` Gains imposés à ${formatPercent(MATURE_PEA_TAX_RATE)} après cinq ans.` : '';
  return `${formatPercent(asset.annualReturn)}/an en général, risque ${risk}.${tax}`;
}

/** Pourquoi cette destination n'accepte plus rien. */
export function describeBlock(target: AutoInvestTarget, { pea }: GameState): string {
  if (target.isInPea) {
    return pea ? 'Ton PEA a atteint son plafond' : 'Ton PEA est fermé';
  }
  return 'Ton livret a atteint son plafond';
}

/** Ligne du budget : ce que fait le placement automatique, ou pourquoi en mettre un en place. */
export function describeAutoInvest(game: GameState): { value: string; subtitle: string } {
  const { autoInvest: plan, cash } = game;
  if (!plan) {
    const isIdle = cash > GAME_DATA.wealth.autoInvest.idleMonths * getLivingCost(game);
    return {
      value: 'Activer',
      subtitle: isIdle
        ? `${formatShortEuros(cash)} dorment sur ton compte courant`
        : 'L’argent en trop se place tout seul',
    };
  }
  const { amount, isBlocked } = getAutoInvestQuote(game, plan);
  if (isBlocked) {
    return { value: 'En pause', subtitle: describeBlock(plan, game) };
  }
  return amount > 0
    ? {
        value: formatShortEuros(amount),
        subtitle: `${getTargetName(plan)}, à la fin du mois`,
      }
    : { value: 'Actif', subtitle: `${getTargetName(plan)}. Rien à placer ce mois-ci` };
}

/** Ce que ferait ce réglage à la fin du mois. */
export function describeQuote(
  { reserve, amount, isBlocked }: AutoInvestQuote,
  target: AutoInvestTarget,
  game: GameState,
): string {
  if (isBlocked) {
    return `${describeBlock(target, game)}\u00a0: choisis une autre destination.`;
  }
  return amount > 0
    ? `À la fin du mois, ${formatEuros(amount)} partiront et ${formatEuros(game.cash - amount)} resteront sur ton compte.`
    : `Rien ne partira ce mois-ci\u00a0: ton compte ne dépasse pas ${formatEuros(reserve)}.`;
}

/** Rendement habituel d'une destination, en un an. */
export const getTypicalReturn = ({ assetId }: AutoInvestTarget): number => {
  const asset = requireById(GAME_DATA.assets, assetId);
  return asset.kind === 'savings'
    ? asset.annualRate
    : asset.kind === 'security'
      ? asset.annualReturn
      : 0;
};

/** D'où part une projection, ses hypothèses, et le plafond s'il arrête les versements avant la fin. */
export function describeProjection(
  target: AutoInvestTarget,
  monthlyAmount: number,
  room: number,
  years: number,
): string {
  const isGuaranteed = requireById(GAME_DATA.assets, target.assetId).kind === 'savings';
  const rate = `Ce que te laisse un mois ordinaire, à ${formatPercent(getTypicalReturn(target))} par an`;
  const monthsToCap = Math.ceil(room / monthlyAmount);
  return [
    isGuaranteed ? `${rate}, avant inflation.` : `${rate} en général, avant impôt et inflation.`,
    monthsToCap < years * 12 &&
      `Plafond atteint en ${formatDuration(monthsToCap)}\u00a0: ensuite, l’argent dort.`,
  ]
    .filter(Boolean)
    .join(' ');
}
