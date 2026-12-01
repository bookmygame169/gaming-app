import { findGame, gameSessionPrice, type CafeGame } from '@/lib/gamePricing';
import { calcBillingPrice, type ConsolePricingMap, type StationPricingMap } from './pricing';

export type TimeAdjustPricing = {
  cafeId: string;
  consolePricing: ConsolePricingMap;
  stationPricing: StationPricingMap;
  games: CafeGame[];
};

type PricedItem = {
  console?: string | null;
  quantity?: number | null;
  price?: number | string | null;
  game_title?: string | null;
};

/**
 * What `minutes` of this item costs on its own: the game's price when it is
 * a game session (GTA 6 on PS5), otherwise the machine's price list.
 * Throws when the café has no price for it, so nothing is saved at a guess.
 */
export function priceOfMinutes(
  item: PricedItem,
  minutes: number,
  pricing: TimeAdjustPricing,
  stationName?: string
): number {
  const consoleType = item.console || '';
  const quantity = Math.max(1, Number(item.quantity) || 1);

  const game = findGame(pricing.games, consoleType, item.game_title);
  if (game) return gameSessionPrice(game, quantity, minutes);

  return calcBillingPrice(consoleType, quantity, minutes, pricing.cafeId, pricing.consolePricing, pricing.stationPricing, {
    stationName,
    requireConfiguredRate: true,
  });
}

/**
 * The item's new price after its time changes by `deltaMinutes`.
 *
 * Only the change is priced, and added to (or taken off) what the item already
 * costs. Re-pricing the whole new length from the price list - what this used
 * to do - threw away anything the item was actually sold at: a day pass, a
 * coupon, a hand-set price, or a game rate (an extended GTA 6 hour fell back
 * to the plain PS5 rate). It also failed outright for lengths that are not a
 * multiple of 30 minutes, which such sessions often are.
 */
export function priceAfterTimeChange(
  item: PricedItem,
  deltaMinutes: number,
  pricing: TimeAdjustPricing,
  stationName?: string
): number {
  const current = Math.max(0, Number(item.price) || 0);
  if (!deltaMinutes) return current;

  const change = priceOfMinutes(item, Math.abs(deltaMinutes), pricing, stationName);
  return deltaMinutes > 0 ? current + change : Math.max(0, current - change);
}
