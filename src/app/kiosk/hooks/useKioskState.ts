import { useCallback, useEffect, useRef, useState } from "react";
import type { KioskState } from "@/lib/kioskState";
import { callStation } from "../stationCall";
import type { Host } from "./useHost";

/**
 * Who is playing: name, wallet and plan, from the website. Refreshed when the
 * PC locks or unlocks and every 30 seconds.
 *
 * What is stored is marked with its session, so the next customer never sees
 * the last one's name or balance.
 */
export function useKioskState({ hello, state: host, session, isCurrent }: Host, demoState: KioskState | null) {
  const [stored, setStored] = useState<{ session: number; state: KioskState } | null>(null);
  const kiosk = stored?.session === session ? stored.state : demoState;

  const locked = host?.locked ?? true;
  const newestRequest = useRef(0);
  const artwork = useRef({ session: -1, version: "" });
  /** Counts payments made here, so a slower refresh cannot put an old balance back. */
  const payments = useRef(0);

  const reload = useCallback(async () => {
    if (!hello || !isCurrent(session)) return;
    const paymentsBefore = payments.current;
    const request = ++newestRequest.current;
    try {
      const response = await callStation(hello, "kiosk-state", {
        artVersion: artwork.current.session === session ? artwork.current.version : "",
      });
      if (!response.ok) return;
      const data = (await response.json()) as KioskState;
      if (!isCurrent(session) || request !== newestRequest.current) return;
      if (locked) {
        data.customer = null;
        data.bookingId = null;
      }
      if (data.repairs) artwork.current = { session, version: data.repairs.version };
      const paidMeanwhile = paymentsBefore !== payments.current;
      setStored((prev) => {
        const old = prev?.session === session ? prev.state : null;
        const next = { ...data, repairs: data.repairs ?? old?.repairs };
        if (paidMeanwhile && old?.customer && data.customer && old.bookingId === data.bookingId) {
          next.customer = { ...data.customer, walletBalance: old.customer.walletBalance };
        }
        return { session, state: next };
      });
    } catch {
      // Offline: keep showing what we had. The agent still controls the PC.
    }
  }, [hello, locked, session, isCurrent]);

  useEffect(() => {
    if (!hello) return;
     
    void reload();
    const timer = window.setInterval(() => void reload(), 30_000);
    return () => window.clearInterval(timer);
  }, [hello, reload, host?.connected]);

  const paymentCount = useCallback(() => payments.current, []);

  /** A balance the website just answered with; `paid` when it comes from a payment or refund. */
  const setWallet = useCallback(
    (balance: number, bookingId: string | null, paid: boolean, paymentsBefore: number) => {
      if (!isCurrent(session) || (!paid && paymentsBefore !== payments.current)) return;
      if (paid) payments.current++;
      setStored((prev) => {
        const old = prev?.session === session ? prev.state : demoState;
        if (!old?.customer || old.bookingId !== bookingId) return prev;
        return { session, state: { ...old, customer: { ...old.customer, walletBalance: balance } } };
      });
    },
    [session, isCurrent, demoState],
  );

  return { kiosk, reload, paymentCount, setWallet };
}
