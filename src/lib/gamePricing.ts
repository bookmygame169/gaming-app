import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * A game that costs more than the console it runs on.
 *
 * GTA 6 at Playtime is the first: any PS5, chosen when booking, Rs 200 a half
 * hour and Rs 300 an hour, per player. Stored in cafe_game_pricing (see
 * migration 20261129150000_cafe_game_pricing.sql).
 *
 * One price calculation for everyone - the café page, the owner's billing
 * screen and the customer booking API - so a GTA 6 hour costs the same
 * wherever it is sold.
 */
export type CafeGame = {
  id: string;
  name: string;
  /** console_pricing's naming: 'ps5', 'pc', ... */
  consoleType: string;
  halfHourPrice: number;
  hourPrice: number;
  perPlayer: boolean;
};

type CafeGameRow = {
  id: string;
  game_name: string;
  console_type: string;
  half_hour_price: number | string;
  hour_price: number | string;
  per_player: boolean | null;
};

/**
 * What a game session costs.
 *
 * Whole hours at the hour price plus a trailing half hour at the half-hour
 * price - 90 minutes of GTA 6 is Rs 300 + Rs 200 - times the number of players
 * when the price is per player. Durations not in half-hour steps are rounded
 * up to the next half hour, because that is how the time is sold.
 */
export function gameSessionPrice(game: CafeGame, quantity: number, durationMinutes: number): number {
  const minutes = Math.max(30, Math.ceil((Number(durationMinutes) || 0) / 30) * 30);
  const hours = Math.floor(minutes / 60);
  const halfHour = minutes % 60 === 30 ? 1 : 0;

  const perSession = hours * game.hourPrice + halfHour * game.halfHourPrice;
  const players = Math.max(1, Math.round(Number(quantity) || 1));

  return Math.round(game.perPlayer ? perSession * players : perSession);
}

/** The games offered on a kind of machine, for a picker. */
export function gamesForConsole(games: CafeGame[], consoleType: string): CafeGame[] {
  const wanted = consoleType.trim().toLowerCase();
  return games.filter((game) => game.consoleType === wanted);
}

export function findGame(games: CafeGame[], consoleType: string, name: string | null | undefined): CafeGame | null {
  if (!name) return null;
  return gamesForConsole(games, consoleType).find((game) => game.name === name) ?? null;
}

export function toCafeGame(row: CafeGameRow): CafeGame {
  return {
    id: row.id,
    name: row.game_name,
    consoleType: String(row.console_type).trim().toLowerCase(),
    // numeric columns arrive from PostgREST as strings.
    halfHourPrice: Number(row.half_hour_price) || 0,
    hourPrice: Number(row.hour_price) || 0,
    perPlayer: row.per_player !== false,
  };
}

/**
 * A café's active game prices.
 *
 * An empty list, not an error, when the table does not exist yet: the code
 * ships before the migration is run, and until then the café simply has no
 * game prices.
 */
export async function loadCafeGames(supabase: SupabaseClient, cafeId: string): Promise<CafeGame[]> {
  const { data, error } = await supabase
    .from("cafe_game_pricing")
    .select("id, game_name, console_type, half_hour_price, hour_price, per_player")
    .eq("cafe_id", cafeId)
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("game_name", { ascending: true });

  if (error) {
    if (!/cafe_game_pricing/i.test(error.message)) {
      console.error("Could not load game prices:", error.message);
    }
    return [];
  }

  return ((data ?? []) as CafeGameRow[]).map(toCafeGame);
}
