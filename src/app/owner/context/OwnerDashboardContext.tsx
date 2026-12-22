"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { OwnerRouteTab } from "../navigation";
import { useOwnerSummary } from "../components/NeedsAttention";
import { useBookingActions } from "../hooks/useBookingActions";
import { useBookingEditor } from "../hooks/useBookingEditor";
import { useCafePhotos } from "../hooks/useCafePhotos";
import { useCafeSettings } from "../hooks/useCafeSettings";
import { useCustomerFilters } from "../hooks/useCustomerFilters";
import { useCustomerView } from "../hooks/useCustomerView";
import { useDeleteBooking } from "../hooks/useDeleteBooking";
import { useFinishedSessions } from "../hooks/useFinishedSessions";
import { useMembershipTimers } from "../hooks/useMembershipTimers";
import { useOwnerAuth } from "../hooks/useOwnerAuth";
import { useOwnerData } from "../hooks/useOwnerData";
import { useOwnerNavigation } from "../hooks/useOwnerNavigation";
import { useOwnerPopups } from "../hooks/useOwnerPopups";
import { useSaveCafe } from "../hooks/useSaveCafe";
import { useSelectedCafe } from "../hooks/useSelectedCafe";
import { useStableValue } from "../hooks/useStableValue";
import { useStations } from "../hooks/useStations";
import { useTick } from "../hooks/useTick";
import { useTimeAdjustment } from "../hooks/useTimeAdjustment";
import { useToast } from "../hooks/useToast";

/**
 * Everything the owner console's screens share.
 *
 * Each part of it lives in its own hook under ../hooks; this file only starts
 * them, hands each what it needs, and puts what they return into one value.
 * To share something new, return it from the hook it belongs to.
 */
function useOwnerDashboardValue(activeTab: OwnerRouteTab) {
  const { allowed, checkingRole } = useOwnerAuth();
  const { toasts, toast, removeToast } = useToast();
  const navigation = useOwnerNavigation();
  const popups = useOwnerPopups();
  const customerFilters = useCustomerFilters();

  // Asked for while the login check is still running: the data route checks the
  // login itself, and waiting for it added a full round trip to every page.
  const data = useOwnerData(checkingRole || allowed, allowed && !checkingRole, activeTab);
  const {
    cafes, bookings, customerHistory, loadingData, error, membershipPlans, subscriptions, consolePricing,
    stationPricing, hasLoadedData, refreshData, setBookings, setCafes, setSubscriptions, setConsolePricing, setStationPricing,
  } = data;

  const cafe = useSelectedCafe(cafes);
  const { selectedCafeId, currentCafe, currentCafeId } = cafe;
  const saveCafe = useSaveCafe(currentCafeId, setCafes);

  // Counts for the cards and the menu badges. Asked for again on every tab
  // change, since the tabs are where the things they count get dealt with.
  const [visit, setVisit] = useState({ tab: activeTab, number: 0 });
  if (visit.tab !== activeTab) setVisit({ tab: activeTab, number: visit.number + 1 });
  const ownerSummary = useOwnerSummary(currentCafeId || undefined, visit.number);

  // Often enough to notice that a session or a day pass has run out.
  const minute = useTick(30_000, activeTab === "dashboard" || activeTab === "bookings");

  const { patchBooking, bookingSaved, bookingGone, loadLatestBooking, ...bookingActions } =
    useBookingActions({ bookings, setBookings, currentCafeId, refreshData, toast });
  const time = useTimeAdjustment({ loadLatestBooking, patchBooking, bookingSaved, selectedCafeId, toast });
  const editor = useBookingEditor({
    loadLatestBooking, patchBooking, bookingSaved, cafes, currentCafe, selectedCafeId, consolePricing, stationPricing,
    setConsolePricing, setStationPricing, subscriptions, setSubscriptions, openOrders: popups.openOrders, toast,
  });
  const deletion = useDeleteBooking({
    editing: editor.editing, closeEdit: editor.closeEdit, patchBooking, bookingSaved, bookingGone, toast,
  });
  useFinishedSessions(bookings, patchBooking, minute);

  const stations = useStations({ currentCafe, currentCafeId, bookings, stationPricing, setStationPricing, saveCafe, toast });
  const timers = useMembershipTimers({
    subscriptions, setSubscriptions, bookings, cafes, poweredOffStations: stations.poweredOffStations, minute, toast,
  });
  const customer = useCustomerView({
    cafeId: selectedCafeId, subscriptions, activeTab, openTab: navigation.handleTabChange,
  });
  const settings = useCafeSettings({ currentCafe, saveCafe, toast });
  const photos = useCafePhotos({ currentCafe, currentCafeId, saveCafe, onSettingsTab: activeTab === "settings", toast });

  return useStableValue({
    activeTab, allowed, checkingRole, toasts, toast, removeToast, ownerSummary,
    cafes, bookings, customerHistory, loadingData, error, membershipPlans, subscriptions, consolePricing, stationPricing,
    hasLoadedData, refreshData, setStationPricing,
    ...navigation, ...cafe, ...popups, ...customerFilters, ...customer,
    ...bookingActions, ...time, ...editor, ...deletion,
    ...stations, ...timers, ...settings, ...photos,
  });
}

export type OwnerDashboardContextValue = ReturnType<typeof useOwnerDashboardValue>;

const OwnerDashboardContext = createContext<OwnerDashboardContextValue | null>(null);

export function useOwnerDashboard(): OwnerDashboardContextValue {
  const value = useContext(OwnerDashboardContext);
  if (!value) throw new Error("useOwnerDashboard must be used within OwnerDashboardProvider");
  return value;
}

/**
 * The two values that change every second, kept apart from the rest.
 *
 * Whatever reads this redraws every second, and takes its children with it, so
 * read it as deep in the page as possible. Everything else stays still.
 */
export interface OwnerClock {
  currentTime: Date;
  /** Seconds played so far on each running membership. */
  timerElapsed: Map<string, number>;
}

const OwnerClockContext = createContext<OwnerClock | null>(null);

/** Falls back to a still clock, so a card can be drawn outside the console. */
export function useOwnerClock(): OwnerClock {
  const clock = useContext(OwnerClockContext);
  const still = useMemo<OwnerClock>(() => ({ currentTime: new Date(), timerElapsed: new Map() }), []);
  return clock ?? still;
}

function OwnerClockProvider({ activeTimers, running, children }: {
  activeTimers: Map<string, number>;
  running: boolean;
  children: ReactNode;
}) {
  const currentTime = useTick(1000, running || activeTimers.size > 0);
  const clock = useMemo<OwnerClock>(() => {
    const secondsSince = (startedAt: number) => Math.max(0, Math.floor((currentTime.getTime() - startedAt) / 1000));
    return {
      currentTime,
      timerElapsed: new Map(Array.from(activeTimers, ([id, startedAt]) => [id, secondsSince(startedAt)])),
    };
  }, [currentTime, activeTimers]);

  return <OwnerClockContext.Provider value={clock}>{children}</OwnerClockContext.Provider>;
}

export function OwnerDashboardProvider({ activeTab, children }: { activeTab: OwnerRouteTab; children: ReactNode }) {
  const value = useOwnerDashboardValue(activeTab);

  return (
    <OwnerDashboardContext.Provider value={value}>
      <OwnerClockProvider activeTimers={value.activeTimers} running={activeTab === "dashboard" || activeTab === "bookings"}>
        {children}
      </OwnerClockProvider>
    </OwnerDashboardContext.Provider>
  );
}
