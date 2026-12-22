import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TimeApi } from "../AddTimeSheet";
import type { ChatApi } from "../HelpChat";
import { makeDemoChatApi, makeDemoShopApi, makeDemoTimeApi } from "../kioskDemo";
import type { ShopApi } from "../ShopTab";
import { callStation } from "../stationCall";
import { WalletPinError, kioskCallError, pinFields, type PinNeed } from "../WalletPin";
import type { Host } from "./useHost";
import type { useKioskState } from "./useKioskState";

type Body = Record<string, unknown>;

/** The wallet PIN pad: what it asks, and where its answer goes (null: cancelled). */
type PinAsk = {
  need: PinNeed;
  message: string;
  amount: number | null;
  busy: boolean;
  answer: (pin: string | null) => void;
};

/** How long a PIN that worked is reused, so one checkout with game time and food asks once. */
const PIN_REUSE_MS = 60_000;

/** The shop, buying time and the chat, as the session screen calls them. */
export function useStationApis(
  demo: string | null,
  { hello, session, isCurrent, addDemoTime }: Host,
  { kiosk, reload, paymentCount, setWallet }: ReturnType<typeof useKioskState>,
) {
  const demoApis = useMemo(() => {
    const wallet = { balance: 340 };
    return { shop: makeDemoShopApi(wallet), time: makeDemoTimeApi(wallet, addDemoTime), chat: makeDemoChatApi() };
  }, [addDemoTime]);

  const bookingId = kiosk?.bookingId;

  /** One call to the shop or time route, keeping the wallet on screen up to date. */
  const request = useCallback(
    async (route: "shop" | "time", action: string, body: Body): Promise<unknown> => {
      if (!isCurrent(session) || bookingId === undefined) throw new Error("Waiting for session details.");
      const movesMoney = action === "order" || action === "cancel" || action === "buy";
      const paymentsBefore = paymentCount();
      let result: unknown;
      if (hello) {
        const failed = movesMoney
          ? "Check your order and balance before retrying."
          : "Could not load this. Please try again.";
        const response = await callStation(hello, `kiosk-${route}`, { ...body, bookingId, action }).catch(() => {
          throw new Error(failed);
        });
        // A server that is down answers with a web page, not JSON.
        const data = await response.json().catch(() => null);
        if (!response.ok || !data) {
          if (response.status === 409 || response.status === 402) void reload();
          throw kioskCallError(data ?? {}, failed);
        }
        result = data;
      } else if (demo) {
        result = await (route === "shop"
          ? demoApis.shop(action as Parameters<ShopApi>[0], body)
          : demoApis.time(action as Parameters<TimeApi>[0], body));
      } else {
        throw new Error("Not connected yet.");
      }

      const balance = (result as { walletBalance?: number }).walletBalance;
      if (typeof balance === "number") setWallet(balance, bookingId, movesMoney, paymentsBefore);
      return result;
    },
    [hello, demo, demoApis, session, isCurrent, bookingId, reload, paymentCount, setWallet],
  );

  // The wallet PIN, asked for here once for every wallet payment: when the
  // server answers that it needs one, the pad opens over whatever screen
  // asked, and the same payment (same request id, so never charged twice) is
  // sent again with it.
  const [pinAsk, setPinAsk] = useState<PinAsk | null>(null);
  const recentPin = useRef<{ pin: string; at: number } | null>(null);
  // The pad belongs to whoever opened it. When their session ends it closes
  // unpaid, or it would sit over the lock screen for the next customer.
  const pinWaiting = useRef<((pin: string | null) => void) | null>(null);
  useEffect(() => {
    recentPin.current = null;
    return () => pinWaiting.current?.(null);
  }, [session, bookingId]);

  const requestWithPin = useCallback(
    async (route: "shop" | "time", action: string, body: Body): Promise<unknown> => {
      const recent = recentPin.current;
      let pin: { pin?: string; newPin?: string } =
        recent && Date.now() - recent.at < PIN_REUSE_MS ? { pin: recent.pin } : {};
      const amount = typeof body.expectedTotal === "number" ? body.expectedTotal : null;
      try {
        for (;;) {
          try {
            const result = await request(route, action, { ...body, ...pin });
            const used = pin.pin ?? pin.newPin;
            if (used && isCurrent(session)) recentPin.current = { pin: used, at: Date.now() };
            return result;
          } catch (err) {
            if (!(err instanceof WalletPinError)) throw err;
            recentPin.current = null;
            if (!isCurrent(session)) throw new Error("That session has ended. Nothing was charged.");
            const typed = await new Promise<string | null>((answer) => {
              pinWaiting.current = answer;
              setPinAsk({ need: err.need, message: err.message, amount, busy: false, answer });
            });
            pinWaiting.current = null;
            if (typed === null) {
              throw new Error(err.need === "locked" ? err.message : "Payment cancelled. Nothing was charged.");
            }
            setPinAsk((prev) => (prev ? { ...prev, busy: true } : prev));
            pin = pinFields(err.need, typed);
          }
        }
      } finally {
        setPinAsk(null);
      }
    },
    [request, session, isCurrent],
  );

  const shopApi = useCallback<ShopApi>((action, body = {}) => requestWithPin("shop", action, body), [requestWithPin]);
  const timeApi = useCallback<TimeApi>((action, body = {}) => requestWithPin("time", action, body), [requestWithPin]);

  const chatApi = useCallback<ChatApi>(
    async (action, body = {}) => {
      const failed = "Something went wrong. Please ask at the counter.";
      if (!hello) {
        if (demo) return demoApis.chat(action, body);
        throw new Error("Not connected yet.");
      }
      const response = await callStation(hello, "kiosk-feed", { ...body, action }).catch(() => {
        throw new Error(failed);
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok || !data) throw new Error(data?.error || failed);
      return data;
    },
    [hello, demo, demoApis],
  );

  return { shopApi, timeApi, chatApi, pinAsk };
}
