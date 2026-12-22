import { useEffect, useMemo, useState } from "react";
import type { InventoryItem } from "@/types/inventory";
import type { CafeRow } from "@/types/database";
import { getInitialOwnerBookingStatus } from "@/lib/bookingFilters";
import type { CafeGame } from "@/lib/gamePricing";
import { getAvailableStationsForConsole } from "@/lib/ownerStationAssignments";
import { toWholeRupees } from "@/lib/rupees";
import { dedupeStationPricingRows } from "@/lib/stationNames";
import { ownerApi } from "../ownerApi";
import { fetchInventory } from "../ownerLookup";
import { getAvailableConsoleIds, getLocalDateString, normaliseConsoleType } from "../utils";
import { savedStartTime } from "../utils/bookingEdit";
import {
  changeLine, chargedPrices, indiaClock, linePrice, longestDuration, newLineId, sessionEnd, sessionProblem,
  type BillLine, type PaymentMode, type PricedLine,
} from "../utils/billing";
import { calcBillingPrice, type ConsolePricingMap, type StationPricingRecord } from "../utils/pricing";
import type { BillCustomer } from "./useBillCustomer";
import { usePayWhen } from "./usePayWhen";
import { useTick } from "./useTick";
import { useTypedAmount } from "./useTypedAmount";

/** A bill that has just been taken, for the receipt. */
export type TakenBill = {
  advance: boolean;
  name: string;
  phone: string;
  date: string;
  time: string;
  duration: number;
  itemsLabel: string;
  amount: number;
  paymentMode: PaymentMode;
  cafeName: string;
  paymentLink: string;
  /** Set when the session was booked but its snacks were not. */
  snackProblem: string | null;
};

/** A walk-in bill, or an advance booking paid by link: consoles, snacks, time and payment. */
export function useSessionBill({ cafe, customer, advance, consolePricing, stationPricing }: {
  cafe: CafeRow;
  customer: BillCustomer;
  advance: boolean;
  consolePricing: ConsolePricingMap[string];
  stationPricing: StationPricingRecord[];
}) {
  const cafeId = cafe.id;
  const [lines, setLines] = useState<BillLine[]>([]);
  const [snackQty, setSnackQty] = useState<Record<string, number>>({});
  const [counterPayment, setPaymentMode] = useState<PaymentMode>("cash");
  const { payWhen, setPayWhen } = usePayWhen();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [taken, setTaken] = useState<TakenBill | null>(null);

  // Until a start time is typed, the clock is shown and a walk-in starts when
  // the button is pressed: filling the form must not eat into their session.
  const [typedStart, setTypedStart] = useState<string | null>(null);
  const [typedDate, setTypedDate] = useState<string | null>(null);
  const now = useTick(15_000, true);
  const startTime = typedStart ?? indiaClock(now);
  const date = (advance && typedDate) || getLocalDateString(now);
  const paymentMode = advance ? "upi" : counterPayment;

  const games = useCafeGames(cafeId);
  const snackStock = useSnackStock(cafeId);

  const stations = useMemo(() => dedupeStationPricingRows(stationPricing), [stationPricing]);
  const stationsOf = (type: string) => getAvailableStationsForConsole(cafe, stations, normaliseConsoleType(type));
  const priceMaps = useMemo(() => ({
    console: { [cafeId]: consolePricing },
    station: Object.fromEntries(stations.map((station) => [station.station_name, station])),
  }), [cafeId, consolePricing, stations]);

  const pricedLines = lines.map((line): PricedLine => ({
    ...line,
    price: linePrice(line, games, (type, quantity, duration) =>
      calcBillingPrice(type, quantity, duration, cafeId, priceMaps.console, priceMaps.station)),
  }));
  const snacks = snackStock.map((item) => ({ item, qty: snackQty[item.id] || 0 })).filter((snack) => snack.qty > 0);
  const snackTotal = snacks.reduce((sum, { item, qty }) => sum + item.price * qty, 0);
  const charge = useTypedAmount(pricedLines.reduce((sum, line) => sum + line.price, 0) + snackTotal);

  const consoles = getAvailableConsoleIds(cafe);
  const addLine = (type: string = consoles[0]) =>
    setLines((current) => [...current, { id: newLineId(), console: type, quantity: 1, duration: 60 }]);

  const reset = () => {
    customer.clear();
    setLines([]);
    setSnackQty({});
    charge.clear();
    setPaymentMode("cash");
    setTypedStart(null);
    setTypedDate(null);
    setError(null);
  };

  /** Snacks go on the booking, so the bill and the stock both move once. Returns what went wrong, if anything. */
  const addSnacks = async (bookingId: string): Promise<string | null> => {
    if (snacks.length === 0) return null;
    try {
      await ownerApi("/api/owner/booking-orders", {
        body: { bookingId, items: snacks.map(({ item, qty }) => ({ inventory_item_id: item.id, quantity: qty })) },
      });
      return null;
    } catch (err) {
      return `Session booked, but the snacks were not added: ${err instanceof Error ? err.message : "unknown error"}. Add them from the session card.`;
    }
  };

  const submit = async () => {
    const amount = toWholeRupees(charge.amount);
    const today = getLocalDateString();
    const problem = sessionProblem({ advance, name: customer.name, phone: customer.phone, date, today, startTime, lines, charge: amount, snackTotal });
    setError(problem);
    if (problem) return;

    setSaving(true);
    try {
      const startsNow = !advance && typedStart === null;
      const time = savedStartTime(startsNow ? indiaClock() : startTime);
      const bookingDate = advance ? date : today;
      const duration = longestDuration(lines);
      const prices = chargedPrices(pricedLines, amount, snackTotal);

      const { bookingId } = await ownerApi<{ bookingId: string }>("/api/owner/billing", {
        body: {
          booking: {
            cafe_id: cafeId,
            customer_name: customer.name,
            customer_phone: customer.phone || null,
            booking_date: bookingDate,
            start_time: time,
            duration,
            total_amount: amount,
            status: advance ? "pending" : getInitialOwnerBookingStatus(bookingDate, time),
            source: advance ? "advance" : "walk-in",
            payment_mode: paymentMode,
            // Paid before playing: checkout then only asks for anything added since.
            ...(!advance && payWhen === "now" ? { paid_amount: amount } : {}),
          },
          items: pricedLines.map((line, index) => ({
            console: line.console,
            quantity: line.quantity,
            price: prices[index],
            // Without a machine named here the server assigns a free one.
            title: line.station ? `${line.duration}|${line.station}` : String(line.duration),
            game_title: line.game ?? null,
          })),
        },
        fallbackMessage: "Please try again.",
      });

      const snackProblem = await addSnacks(bookingId);
      setTaken({
        advance, time, duration, paymentMode, snackProblem,
        name: customer.name,
        phone: customer.phone,
        date: bookingDate,
        itemsLabel: lines
          .map((line) => `${line.quantity}x ${line.console.toUpperCase()}${line.game ? ` (${line.game})` : ""}`)
          .join(", "),
        amount,
        cafeName: cafe.name || "",
        paymentLink: `${window.location.origin}/bookings/${bookingId}`,
      });
      reset();
    } catch (err) {
      console.error("Booking failed:", err);
      setError(`Failed to create booking: ${err instanceof Error ? err.message : "Please try again."}`);
    } finally {
      setSaving(false);
    }
  };

  return {
    advance, lines: pricedLines, consoles, games, stationsOf, addLine,
    changeLine: (id: string, patch: Partial<BillLine>) =>
      setLines((current) => current.map((line) => (line.id === id ? changeLine(line, patch, games) : line))),
    removeLine: (id: string) => setLines((current) => current.filter((line) => line.id !== id)),
    snackStock, snackQty, snacks, snackTotal,
    setSnack: (id: string, qty: number) => setSnackQty((current) => ({ ...current, [id]: Math.max(0, qty) })),
    startTime, startsNow: typedStart === null, setStartTime: setTypedStart, endTime: sessionEnd(startTime, lines),
    date, setDate: setTypedDate,
    paymentMode, setPaymentMode, payWhen, setPayWhen, charge,
    saving, error, submit, reset, taken, closeTaken: () => setTaken(null),
  };
}
export type SessionBill = ReturnType<typeof useSessionBill>;

/** This café's game prices. None is the safe failure: every line bills at the console's own price. */
function useCafeGames(cafeId: string): CafeGame[] {
  const [games, setGames] = useState<CafeGame[]>([]);
  useEffect(() => {
    let cancelled = false;
    // Through the server: some providers block the database host from the browser.
    ownerApi<{ games?: CafeGame[] }>(`/api/cafes/${encodeURIComponent(cafeId)}/games`, { method: "GET" })
      .then((data) => { if (!cancelled) setGames(data?.games || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [cafeId]);
  return games;
}

function useSnackStock(cafeId: string): InventoryItem[] {
  const [stock, setStock] = useState<InventoryItem[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetchInventory<InventoryItem>(cafeId, { availableOnly: true, orderBy: "category" })
      .then((rows) => { if (!cancelled) setStock(rows); });
    return () => { cancelled = true; };
  }, [cafeId]);
  return stock;
}
