/* eslint-disable @typescript-eslint/no-explicit-any */
import { DAY_PASS_END_HOUR_IST, getDayPassEndAt as dayPassEndAt } from '@/lib/dayPass';
import { distributeWholeRupees as splitRupees, toWholeRupees } from '@/lib/rupees';
import { isDigitalPaymentMode } from '@/lib/ownerRevenue';
import { parseTimeToMinutes } from '@/lib/timeUtils';
import type { ConsoleId } from '@/lib/constants';
import type { BookingRow, CafeRow } from '../types';
import { getAvailableConsoleIds, getLocalDateString } from '../utils';

export const debugLog: (...args: any[]) => void = process.env.NODE_ENV !== "production" ? console.log.bind(console) : () => {};

export function normaliseOwnerPaymentMode(mode: string | null | undefined): string {
  return isDigitalPaymentMode(mode) ? 'upi' : 'cash';
}

export function getAssignedStationsFromItemTitle(title: string | null | undefined): string[] {
  const stationPart = title?.split('|')[1]?.trim();
  if (!stationPart) return [];

  return stationPart
    .split(',')
    .map((station) => station.trim().toLowerCase())
    .filter(Boolean);
}

export function getBookingItemDuration(item: { duration?: number; title?: string | null } | null | undefined, fallback = 60): number {
  if (typeof item?.duration === 'number' && item.duration > 0) {
    return item.duration;
  }

  const parsedDuration = parseInt(item?.title?.split('|')[0] || '', 10);
  return Number.isNaN(parsedDuration) || parsedDuration <= 0 ? fallback : parsedDuration;
}

export function buildBookingItemTitle(existingTitle: string | null | undefined, duration: number): string {
  const stationPart = existingTitle?.split('|')[1]?.trim();
  return stationPart ? `${duration}|${stationPart}` : String(duration);
}

export function getDayPassDurationUntil10Pm(startTime: string): number {
  const startMinutes = parseTimeToMinutes(startTime);
  if (startMinutes === null) return 60;

  const endMinutes = DAY_PASS_END_HOUR_IST * 60;
  return Math.max(1, endMinutes - startMinutes);
}

export function getPreferredConsoleForCafe(cafe: CafeRow | null | undefined): ConsoleId {
  return getAvailableConsoleIds(cafe)[0] || 'ps5';
}

export { toWholeRupees };

/** The same lines with their prices rescaled to add up to `total`. */
export function distributeWholeRupees<T extends { price?: number }>(items: T[], total: number): T[] {
  const prices = splitRupees(total, items.map((item) => item.price ?? 0));
  return items.map((item, index) => ({ ...item, price: prices[index] }));
}

export type TimeAdjustmentTarget = {
  booking: BookingRow;
  bookingItemId: string | null;
  currentDuration: number;
  nextDuration: number;
  customerName: string;
  stationName: string;
  /** Loaded when the window opens, so it can show the new price before Save. */
  pricing?: import('./timeAdjustPricing').TimeAdjustPricing | null;
};

export function getDayPassEndAt(value?: string | null): Date | null {
  if (!value) return null;
  const soldAt = new Date(value);
  return Number.isNaN(soldAt.getTime()) ? null : dayPassEndAt(soldAt);
}

export function normalizePhoneDigits(value?: string | null): string {
  return (value || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
}

export function findMembershipSubscriptionForBooking(booking: BookingRow | null, subscriptions: any[]) {
  if (!booking || booking.source !== 'membership') return null;

  const bookingPhone = normalizePhoneDigits(booking.customer_phone || booking.user_phone);
  const bookingAmount = Number(booking.total_amount || 0);
  const bookingDate = booking.booking_date || '';
  const bookingCreatedAt = booking.created_at ? new Date(booking.created_at).getTime() : 0;

  const candidates = subscriptions
    .filter((subscription) => {
      if (booking.cafe_id && subscription.cafe_id && subscription.cafe_id !== booking.cafe_id) return false;
      if (bookingPhone && normalizePhoneDigits(subscription.customer_phone) !== bookingPhone) return false;
      return true;
    })
    .map((subscription) => {
      const purchaseDate = subscription.purchase_date
        ? getLocalDateString(new Date(subscription.purchase_date))
        : '';
      const purchaseTime = subscription.purchase_date ? new Date(subscription.purchase_date).getTime() : 0;
      const amountMatches = Math.abs(Number(subscription.amount_paid || 0) - bookingAmount) < 0.01;
      const dateMatches = bookingDate && purchaseDate === bookingDate;

      return {
        subscription,
        score: Number(amountMatches) * 4 + Number(dateMatches) * 3,
        timeDiff: bookingCreatedAt && purchaseTime ? Math.abs(bookingCreatedAt - purchaseTime) : Number.MAX_SAFE_INTEGER,
      };
    })
    .sort((left, right) => right.score - left.score || left.timeDiff - right.timeDiff);

  return candidates[0]?.subscription || null;
}
