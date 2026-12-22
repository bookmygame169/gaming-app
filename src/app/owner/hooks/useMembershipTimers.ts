/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo } from "react";
import { passStatus } from "@/lib/ownerAvailability";
import type { BookingRow, CafeRow } from "../types";
import { getLocalDateString } from "../utils";
import { ownerApi, OwnerApiError } from "../ownerApi";
import { dayPassIsOver, findFreeStation, hoursLeftAfter, isDayPass, runningTimers, stationCount } from "../utils/passTimers";
import { useStableHandler } from "./useStableHandler";
import type { OwnerToast } from "./useToast";

const STOPPED = { timer_active: false, timer_start_time: null, assigned_console_station: null };

/** Starting and stopping play on a membership or day pass. */
export function useMembershipTimers({ subscriptions, setSubscriptions, bookings, cafes, poweredOffStations, minute, toast }: {
  subscriptions: any[];
  setSubscriptions: React.Dispatch<React.SetStateAction<any[]>>;
  bookings: BookingRow[];
  cafes: CafeRow[];
  poweredOffStations: Set<string>;
  /** Changes now and then, so a pass that runs out is noticed. */
  minute: Date;
  toast: OwnerToast;
}) {
  const activeTimers = useMemo(() => runningTimers(subscriptions), [subscriptions]);

  const patchPass = useStableHandler((id: string, patch: object) =>
    setSubscriptions((passes) => passes.map((pass) => (pass.id === id ? { ...pass, ...patch } : pass))));

  const savePass = (id: string, updates: object, usageEntry?: object) =>
    ownerApi("/api/owner/subscriptions", {
      method: "PATCH",
      body: { id, updates: { ...updates, updated_at: new Date().toISOString() }, usageEntry },
    });

  const handleStartTimer = useStableHandler(async (id: string) => {
    if (activeTimers.has(id)) return;

    const pass = subscriptions.find((entry) => entry.id === id);
    if (!pass) return void toast.error("Subscription not found");
    if (passStatus(pass.status, pass.expiry_date, Date.now()) !== "active") {
      return void toast.error("This pass is expired or inactive. Check the membership before starting.");
    }
    const type = pass.membership_plans?.console_type;
    if (!type) return void toast.error("Console type not found for this membership");
    const cafe = cafes.find((entry) => entry.id === pass.cafe_id);
    if (!cafe) return void toast.error("Cafe not found");
    if (stationCount(cafe, type) === 0) return void toast.error(`No ${type} consoles available at this cafe`);

    const station = findFreeStation({ pass, cafe, passes: subscriptions, bookings, switchedOff: poweredOffStations });
    if (!station) return void toast.error(`All ${type} consoles are currently occupied`);

    const started = { timer_active: true, timer_start_time: new Date().toISOString(), assigned_console_station: station };
    try {
      await savePass(id, started);
      patchPass(id, started);
    } catch (err) {
      console.error("[Timer] Failed to start:", err);
      const expired = err instanceof OwnerApiError && err.status === 409;
      toast.error(expired ? "This pass is no longer active." : "Failed to start timer");
    }
  });

  const handleStopTimer = useStableHandler(async (id: string) => {
    const startedAt = activeTimers.get(id);
    const pass = subscriptions.find((entry) => entry.id === id);
    if (!startedAt || !pass) return;

    const endedAt = Date.now();
    const hours = (endedAt - startedAt) / 3_600_000;
    const stopped = {
      ...STOPPED,
      hours_remaining: hoursLeftAfter(pass, hours),
      ...(isDayPass(pass) && { status: "expired" }),
    };

    let historySaved = true;
    try {
      await savePass(id, stopped, {
        session_date: getLocalDateString(),
        start_time: new Date(startedAt).toISOString(),
        end_time: new Date(endedAt).toISOString(),
        duration_hours: hours,
        assigned_console_station: pass.assigned_console_station,
      });
    } catch (err) {
      // The hours can be taken off and only the history line fail. That is a
      // stopped session: calling it a failure would have it stopped twice.
      historySaved = false;
      const answer = err instanceof OwnerApiError ? (err.answer as { partialSuccess?: boolean } | null) : null;
      if (!answer?.partialSuccess) {
        console.error("[Timer] Failed to stop:", err);
        toast.error("Failed to stop timer");
        return;
      }
    }

    patchPass(id, stopped);
    const minutes = Math.floor(hours * 60);
    const played = minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
    const result = pass.is_unlimited ? `${played} played on an unlimited plan` : `${played} deducted from subscription`;
    if (historySaved) toast.success(`Session ended. ${result}.`);
    else toast.warning(`Session ended. ${result}, but the usage history could not be saved.`);
  });

  // A day pass ends by itself at closing time.
  const expirePass = useStableHandler((id: string) => {
    const expired = { ...STOPPED, hours_remaining: 0, status: "expired" };
    patchPass(id, expired);
    savePass(id, expired).catch((err) => console.error("[Timer] Failed to expire day pass:", err));
  });
  useEffect(() => {
    subscriptions.filter((pass) => dayPassIsOver(pass)).forEach((pass) => expirePass(pass.id));
  }, [subscriptions, minute, expirePass]);

  return { activeTimers, handleStartTimer, handleStopTimer };
}
