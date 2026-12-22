import { PricingTier } from '../types';
import { normaliseConsoleType } from './index';
import { dedupeStationPricingRows, normaliseStationName } from '@/lib/stationNames';

export type StationPricingRecord = {
  cafe_id?: string | null;
  station_name?: string | null;
  station_type?: string | null;
  station_number?: number | null;
  is_active?: boolean | null;
  half_hour_rate?: number | null;
  hourly_rate?: number | null;
  controller_1_half_hour?: number | null;
  controller_1_full_hour?: number | null;
  controller_2_half_hour?: number | null;
  controller_2_full_hour?: number | null;
  controller_3_half_hour?: number | null;
  controller_3_full_hour?: number | null;
  controller_4_half_hour?: number | null;
  controller_4_full_hour?: number | null;
  single_player_half_hour_rate?: number | null;
  single_player_rate?: number | null;
  multi_player_half_hour_rate?: number | null;
  multi_player_rate?: number | null;
};
export type StationPricingMap = Record<string, StationPricingRecord>;
export type ConsolePricingMap = Record<string, Record<string, PricingTier>>;

type PricingLookupOptions = {
  stationName?: string | null;
  requireConfiguredRate?: boolean;
};

function getConsolePricingTier(
  cafeId: string,
  consoleType: string,
  consolePricing: ConsolePricingMap
): PricingTier | null {
  const normType = normaliseConsoleType(consoleType);
  const keyCandidates = [
    normType,
    consoleType,
    normType === "steering" ? "steering_wheel" : null,
    normType === "steering_wheel" ? "steering" : null,
  ].filter((key): key is string => Boolean(key));

  for (const key of keyCandidates) {
    const tier = consolePricing[cafeId]?.[key];
    if (tier) return tier;
  }

  return null;
}

function getNormalizedStationType(station: StationPricingRecord): string {
  const stationType = station.station_type || station.station_name?.split("-")[0] || "";
  return normaliseConsoleType(stationType);
}

function compareStationCandidates(a: StationPricingRecord, b: StationPricingRecord): number {
  const aActive = a.is_active !== false ? 1 : 0;
  const bActive = b.is_active !== false ? 1 : 0;
  if (aActive !== bActive) return bActive - aActive;

  const aNumber = a.station_number ?? Number.MAX_SAFE_INTEGER;
  const bNumber = b.station_number ?? Number.MAX_SAFE_INTEGER;
  if (aNumber !== bNumber) return aNumber - bNumber;

  return (a.station_name || "").localeCompare(b.station_name || "");
}

function getStationPricingCandidate(
  normType: string,
  cafeId: string,
  stationPricing: StationPricingMap,
  stationName?: string | null
): StationPricingRecord | null {
  const pricingRows = dedupeStationPricingRows(Object.values(stationPricing) as StationPricingRecord[])
    .filter((row) => !row.cafe_id || row.cafe_id === cafeId);

  const normalizedStationName = normaliseStationName(stationName);
  if (normalizedStationName) {
    const exactMatch = pricingRows.find(
      (row) => normaliseStationName(row.station_name, row.station_type, row.station_number) === normalizedStationName
    );
    if (exactMatch && getNormalizedStationType(exactMatch) === normType) {
      return exactMatch;
    }
  }

  const candidates = pricingRows
    .filter((row) => getNormalizedStationType(row) === normType)
    .sort(compareStationCandidates);

  return candidates[0] || null;
}

function calculatePriceFromStationPricing(
  station: StationPricingRecord,
  normType: string,
  quantity: number,
  duration: number,
  requireConfiguredRate: boolean
): number | null {
  const calculateFromRates = (halfHourRate: number | null | undefined, hourlyRate: number | null | undefined) => {
    const safeDuration = Math.max(0, Number(duration) || 0);
    if (safeDuration <= 0 || safeDuration % 30 !== 0) return null;

    const fullHourBlocks = Math.floor(safeDuration / 60);
    const hasHalfHourRemainder = safeDuration % 60 === 30;
    if (requireConfiguredRate && ((fullHourBlocks > 0 && hourlyRate == null) || (hasHalfHourRemainder && halfHourRate == null))) {
      return null;
    }
    return ((Number(hourlyRate || 0) * fullHourBlocks) + (hasHalfHourRemainder ? Number(halfHourRate || 0) : 0));
  };

  if (normType === "ps5" || normType === "xbox") {
    return calculateFromRates(
      station[`controller_${quantity}_half_hour` as keyof StationPricingRecord] as number | null | undefined,
      station[`controller_${quantity}_full_hour` as keyof StationPricingRecord] as number | null | undefined
    );
  }

  if (normType === "ps4") {
    const isSinglePlayer = quantity === 1;
    const halfHour = isSinglePlayer
      ? station.single_player_half_hour_rate
      : station.multi_player_half_hour_rate;
    const fullHour = isSinglePlayer
      ? station.single_player_rate
      : station.multi_player_rate;

    return calculateFromRates(halfHour, fullHour);
  }

  const price = calculateFromRates(station.half_hour_rate, station.hourly_rate);
  return price === null ? null : price * quantity;
}

/**
 * Single source of truth for computing a console booking price.
 * Used in both useBilling (new bookings) and page.tsx (edit booking auto-calc).
 */
export function calcBillingPrice(
  consoleType: string,
  quantity: number,
  duration: number,
  cafeId: string,
  consolePricing: ConsolePricingMap,
  stationPricing: StationPricingMap,
  options?: PricingLookupOptions
): number {
  const normType = normaliseConsoleType(consoleType);
  const requireConfiguredRate = options?.requireConfiguredRate ?? false;

  // --- Station-based pricing override (station_pricing table) ---
  // Station pricing is treated as the most specific source of truth.
  const matchedStation = getStationPricingCandidate(normType, cafeId, stationPricing, options?.stationName);
  if (matchedStation) {
    const stationPrice = calculatePriceFromStationPricing(matchedStation, normType, quantity, duration, requireConfiguredRate);
    if (stationPrice !== null && (stationPrice > 0 || requireConfiguredRate)) return stationPrice;
  }

  // --- Tier-based pricing (console_pricing table) ---
  const pricingTier = getConsolePricingTier(cafeId, consoleType, consolePricing);
  if (pricingTier) {
    const isPerStationType = ["pc", "pool", "snooker", "arcade", "vr", "steering", "steering_wheel", "racing_sim"].includes(normType);

    const key = `qty${quantity}_${duration}min` as keyof PricingTier;
    const val = pricingTier[key];
    if (val !== null && val !== undefined) return val as number;

    const safeDuration = Math.max(0, Number(duration) || 0);
    if (safeDuration > 0 && safeDuration % 30 === 0) {
      const useSingleStationRate = isPerStationType && quantity > 1;
      const pricedQuantity = useSingleStationRate ? 1 : quantity;
      const halfHourRate = pricingTier[`qty${pricedQuantity}_30min` as keyof PricingTier];
      const hourlyRate = pricingTier[`qty${pricedQuantity}_60min` as keyof PricingTier];
      const fullHourBlocks = Math.floor(safeDuration / 60);
      const hasHalfHourRemainder = safeDuration % 60 === 30;
      const hasRequiredRates = (fullHourBlocks === 0 || hourlyRate != null) && (!hasHalfHourRemainder || halfHourRate != null);
      if (!requireConfiguredRate || hasRequiredRates) {
        const calculated = Number(hourlyRate ?? 100) * fullHourBlocks + (hasHalfHourRemainder ? Number(halfHourRate ?? 50) : 0);
        return calculated * (useSingleStationRate ? quantity : 1);
      }
    }
  }

  if (requireConfiguredRate) throw new Error(`No configured ${consoleType.toUpperCase()} price for ${duration} minutes.`);

  // Neither station pricing nor console pricing had a match — returning fallback ₹100
  console.warn(
    `[calcBillingPrice] No pricing found for consoleType="${consoleType}" qty=${quantity} dur=${duration} cafeId=${cafeId} — falling back to ₹100`
  );
  return 100; // fallback
}
