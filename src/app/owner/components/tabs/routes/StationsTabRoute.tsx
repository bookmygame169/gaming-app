"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import "../../stations.css";
import { LayoutGrid, LockKeyhole, Activity, Gamepad2, ChartColumn } from "lucide-react";
import { theme } from "../../../utils/theme";
import { ErrorBoundary } from "../../ErrorBoundary";
import { useOwnerDashboard } from "../../../context/OwnerDashboardContext";
import { DiscoveredGames } from "../../DiscoveredGames";
import { StationExitPassword } from "../../StationExitPassword";
import { GamePricesEditor } from "../../GamePricesEditor";
import { FloorNow } from "../../FloorNow";

const KioskHealth = dynamic(() => import("../../KioskHealth").then(mod => mod.KioskHealth), {ssr:false});
const StationsTab = dynamic(() => import("../../StationsTab").then((mod) => mod.StationsTab), { ssr: false });
const StationLiveStatus = dynamic(() => import("../../StationLiveStatus").then((mod) => mod.StationLiveStatus), { ssr: false });
const StationLockSetupModal = dynamic(
  () => import("../../StationLockSetupModal").then((mod) => mod.StationLockSetupModal),
  { ssr: false }
);
const UnlockHistory = dynamic(() => import("../../UnlockHistory").then((mod) => mod.UnlockHistory), { ssr: false });
const KioskNewsEditor = dynamic(
  () => import("../../KioskNewsEditor").then((mod) => mod.KioskNewsEditor),
  { ssr: false }
);
const CafePcGamesEditor = dynamic(
  () => import("../../CafePcGamesEditor").then((mod) => mod.CafePcGamesEditor),
  { ssr: false }
);

type LiveStationRow = {
  station_name: string;
  status: string;
  seconds_since_seen: number;
  online: boolean;
};

type SetupStation = {
  name: string;
  displayName: string;
  type: string;
};

type StationsView = "floor" | "lock" | "health" | "games" | "earnings";

/**
 * The Stations tab, in five parts.
 *
 * It had grown into one long page: the station grid, then live lock status,
 * games found on the PCs, the menu editor, unlock history, earnings per type,
 * a to-do list and the exit code, one after another. Each part is used at a
 * different moment - the grid all day, the lock tools when a PC misbehaves,
 * games when something is installed, earnings once a week - so each gets its
 * own tab inside the page rather than a place in a scroll.
 */
const icons = { floor: LayoutGrid, lock: LockKeyhole, health: Activity, games: Gamepad2, earnings: ChartColumn };
const VIEWS: { id: StationsView; label: string; hint: string }[] = [
  { id: "floor", label: "Floor", hint: "Machines, rates and who is waiting" },
  { id: "lock", label: "PC Lock", hint: "Lock, unlock, updates and the exit code" },
  { id: "health", label: "Kiosk Health", hint: "Web releases, Windows agents and artwork checks for every PC" },
  { id: "games", label: "Games", hint: "Special game prices like GTA 6, and what the PCs show on their menu" },
  { id: "earnings", label: "Earnings", hint: "What each kind of machine earns" },
];

/** Where this browser remembers the last Stations section opened. */
const VIEW_STORAGE_KEY = "owner.stations.view";

/**
 * The section this browser had open last, so coming back to Stations lands
 * where the owner left off rather than always on the station list.
 *
 * Per browser, not per account: the counter PC and the owner's phone are
 * usually doing different jobs, and each should keep its own.
 */
function readSavedView(): StationsView {
  try {
    const saved = typeof window === "undefined" ? null : window.localStorage.getItem(VIEW_STORAGE_KEY);
    return VIEWS.some((item) => item.id === saved) ? (saved as StationsView) : "floor";
  } catch {
    return "floor";
  }
}

export function StationsTabRoute() {
  const {
    cafes,
    currentCafe,
    bookings,
    stationPricing,
    poweredOffStations,
    maintenanceStations,
    isMobile,
    handleTogglePower,
    handleToggleMaintenance,
    setEditingStation,
    setStationToDelete,
    setNewStationType,
    setNewStationCount,
    setShowAddStationModal,
    selectedCafeId,
  } = useOwnerDashboard();

  const [setupStation, setSetupStation] = useState<SetupStation | null>(null);

  // The section lives in the address (?view=lock), so the sidebar's links
  // under Stations, Back and a bookmark all land on the right part.
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const urlView = params.get("view");
  const view: StationsView = VIEWS.some((item) => item.id === urlView) ? (urlView as StationsView) : "floor";

  const setView = (next: StationsView) => {
    router.replace(`${pathname}?view=${next}`, { scroll: false });
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // Private browsing or storage switched off: the tab still changes, it
      // just will not be remembered next time.
    }
  };

  // Opened plainly (no ?view=): go back to the section this browser had open.
  useEffect(() => {
    if (urlView) return;
    const saved = readSavedView();
    if (saved !== "floor") router.replace(`${pathname}?view=${saved}`, { scroll: false });
  }, [urlView, pathname, router]);
  const [snapshot, setSnapshot] = useState<{ cafeId: string; rows: LiveStationRow[] }>();
  const liveStations = snapshot && snapshot.cafeId === selectedCafeId ? snapshot.rows : [];
  const request = useRef<AbortController | null>(null);

  const loadLiveStatus = useCallback(async () => {
    if (!selectedCafeId) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const res = await fetch(
        `/api/owner/stations/status?cafeId=${encodeURIComponent(selectedCafeId)}`,
        { credentials: "include", signal: controller.signal }
      );
      const data = res.ok ? await res.json() : null;
      if (!controller.signal.aborted) {
        setSnapshot({ cafeId: selectedCafeId, rows: Array.isArray(data?.stations) ? data.stations : [] });
      }
    } catch {
      if (!controller.signal.aborted) setSnapshot(undefined);
    }
  }, [selectedCafeId]);

  useEffect(() => {
    // loadLiveStatus sets state only after `await fetch(...)`. Nothing runs
    // synchronously here; the rule cannot see past the async boundary.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadLiveStatus();
    const timer = setInterval(loadLiveStatus, 20000);
    return () => { clearInterval(timer); request.current?.abort(); };
  }, [loadLiveStatus]);

  const liveInfoForSetup = setupStation
    ? liveStations.find((row) => row.station_name === setupStation.name)
    : null;

  if (cafes.length === 0) return null;

  const stationsTab = (stationsView: "floor" | "earnings") => (
    <StationsTab
      liveStations={liveStations}
      view={stationsView}
      currentCafe={currentCafe}
      bookings={bookings}
      stationPricing={stationPricing}
      poweredOffStations={poweredOffStations}
      maintenanceStations={maintenanceStations}
      isMobile={isMobile}
      onTogglePower={handleTogglePower}
      onToggleMaintenance={handleToggleMaintenance}
      onEditPricing={(station) => setEditingStation(station)}
      onDeleteStation={(station) => setStationToDelete(station)}
      onSetupLock={(station) =>
        setSetupStation({ name: station.name, displayName: station.displayName, type: station.type })
      }
      onAddStation={() => {
        setNewStationType("ps5");
        setNewStationCount(1);
        setShowAddStationModal(true);
      }}
      theme={theme}
    />
  );

  const activeView = VIEWS.find((item) => item.id === view) ?? VIEWS[0];

  return (
    <ErrorBoundary>
      <div className="station-hub">
        <nav className="station-nav" aria-label="Stations sections">
          {VIEWS.map(item => {
            const Icon = icons[item.id];
            return (
              <button key={item.id} type="button" aria-current={view === item.id ? "page" : undefined}
                onClick={() => setView(item.id)} title={item.hint}>
                <Icon size={17} />{item.label}
              </button>
            );
          })}
        </nav>
        {view !== "floor" && <p className="station-hint">{activeView.hint}</p>}
      {view === "floor" && (
        <div className="flex flex-col gap-5">
          <FloorNow cafeId={selectedCafeId} onOpenLock={() => setView("lock")} />
          {stationsTab("floor")}
        </div>
      )}

      {view === "lock" && (
        <div className="flex flex-col gap-4">
          <StationLiveStatus cafeId={selectedCafeId || undefined} />
          <UnlockHistory cafeId={selectedCafeId || undefined} />
          {selectedCafeId && <StationExitPassword cafeId={selectedCafeId} />}
        </div>
      )}

      {view === "health" && (selectedCafeId ? <KioskHealth key={selectedCafeId} cafeId={selectedCafeId} /> : <p>Select a café to view kiosk health.</p>)}

      {view === "games" && (
        <div className="flex flex-col gap-4">
          {selectedCafeId && <GamePricesEditor cafeId={selectedCafeId} />}
          <CafePcGamesEditor cafeId={selectedCafeId || undefined} />
          {selectedCafeId && <KioskNewsEditor cafeId={selectedCafeId} />}
          {selectedCafeId && <DiscoveredGames cafeId={selectedCafeId} />}
        </div>
      )}

      {view === "earnings" && stationsTab("earnings")}

      </div>
      {setupStation && selectedCafeId && (
        <StationLockSetupModal
          cafeId={selectedCafeId}
          stationName={setupStation.name}
          displayName={setupStation.displayName}
          stationType={setupStation.type}
          liveInfo={liveInfoForSetup}
          onLiveRefresh={loadLiveStatus}
          onClose={() => setSetupStation(null)}
        />
      )}
    </ErrorBoundary>
  );
}
