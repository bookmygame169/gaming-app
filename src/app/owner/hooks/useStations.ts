/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo, useState } from "react";
import type { BookingRow, CafeRow } from "../types";
import { ownerApi } from "../ownerApi";
import { getAssignedStationsFromItemTitle } from "../utils/dashboardHelpers";
import type { SaveCafe } from "./useSaveCafe";
import { useStableHandler } from "./useStableHandler";
import type { OwnerToast } from "./useToast";

type StationRef = { name: string; displayName: string; type: string };

/** "Steering Wheel" or "steering_wheel" as the café column that counts them. */
const countColumn = (type: string) => `${type.toLowerCase().replace(/\s+/g, "_")}_count` as keyof CafeRow;

/** The Stations tab: adding, removing, pricing, and switching machines off. */
export function useStations({ currentCafe, currentCafeId, bookings, stationPricing, setStationPricing, saveCafe, toast }: {
  currentCafe: CafeRow | null;
  currentCafeId: string;
  bookings: BookingRow[];
  stationPricing: Record<string, any>;
  setStationPricing: React.Dispatch<React.SetStateAction<Record<string, any>>>;
  saveCafe: SaveCafe;
  toast: OwnerToast;
}) {
  const [editingStation, setEditingStation] = useState<any>(null);

  // --- Adding ---
  const [showAddStationModal, setShowAddStationModal] = useState(false);
  const [newStationType, setNewStationType] = useState("ps5");
  const [newStationCount, setNewStationCount] = useState(1);
  const [addingStation, setAddingStation] = useState(false);

  const openAddStation = useStableHandler(() => {
    setNewStationType("ps5");
    setNewStationCount(1);
    setShowAddStationModal(true);
  });

  const handleAddStation = useStableHandler(async () => {
    if (!currentCafe || newStationCount < 1) return;
    const column = countColumn(newStationType);
    setAddingStation(true);
    try {
      await saveCafe({ [column]: (Number(currentCafe[column]) || 0) + newStationCount });
      setShowAddStationModal(false);
    } catch (err) {
      console.error("Error adding station:", err);
      toast.error("Failed to add station. Please try again.");
    } finally {
      setAddingStation(false);
    }
  });

  // --- Removing ---
  const [stationToDelete, setStationToDelete] = useState<StationRef | null>(null);
  const [deletingStation, setDeletingStation] = useState(false);

  const handleDeleteStation = useStableHandler(async () => {
    if (!stationToDelete || !currentCafe) return;
    const column = countColumn(stationToDelete.type);
    const count = Number(currentCafe[column]) || 0;
    if (count <= 0) {
      toast.warning("No stations to delete");
      setStationToDelete(null);
      return;
    }

    setDeletingStation(true);
    try {
      await saveCafe({ [column]: count - 1 });
      // Not worth failing over: a leftover price row changes nothing.
      const query = new URLSearchParams({ cafeId: currentCafeId, stationName: stationToDelete.name });
      ownerApi(`/api/station-pricing?${query}`, { method: "DELETE" }).catch(() => undefined);
      setStationToDelete(null);
      toast.success("Station deleted successfully");
    } catch (err) {
      console.error("Error deleting station:", err);
      toast.error("Failed to delete station. Please try again.");
    } finally {
      setDeletingStation(false);
    }
  });

  // --- Switching off and on ---
  const [pendingPowerToggle, setPendingPowerToggle] = useState<{ name: string; hasActiveSession: boolean } | null>(null);
  const [maintenanceStations, setMaintenanceStations] = useState<Set<string>>(new Set());
  const poweredOffStations = useMemo(
    () => new Set<string>(Object.values(stationPricing).filter((row) => row.is_active === false).map((row) => row.station_name)),
    [stationPricing]
  );

  /** Shows the change at once, and undoes it if it could not be saved. */
  const setStationPower = useStableHandler(async (stationName: string, on: boolean) => {
    const [prefix, number] = stationName.split("-");
    const before = stationPricing[stationName];
    const station = {
      cafe_id: currentCafeId,
      station_name: stationName,
      station_type: before?.station_type || prefix,
      station_number: parseInt(number),
    };
    const show = (is_active: boolean) =>
      setStationPricing((rows) => ({ ...rows, [stationName]: { ...station, ...rows[stationName], is_active } }));

    show(on);
    try {
      await ownerApi("/api/station-pricing", { body: { powerToggleOnly: true, pricingData: { ...station, is_active: on } } });
    } catch (err) {
      console.error("Error toggling power:", err);
      show(!on);
      toast.error("Failed to update station power status. Please try again.");
    }
  });

  /** Switching on is done straight away; switching off is confirmed first. */
  const handleTogglePower = useStableHandler((stationName: string) => {
    if (poweredOffStations.has(stationName)) return void setStationPower(stationName, true);
    const hasActiveSession = bookings.some((booking) =>
      booking.status === "in-progress" && booking.booking_items?.some((item) =>
        getAssignedStationsFromItemTitle(item.title).includes(stationName.toLowerCase())));
    setPendingPowerToggle({ name: stationName, hasActiveSession });
  });

  const confirmPowerOff = useStableHandler(() => {
    if (pendingPowerToggle) void setStationPower(pendingPowerToggle.name, false);
    setPendingPowerToggle(null);
  });

  const handleToggleMaintenance = useStableHandler((stationName: string) =>
    setMaintenanceStations((stations) => {
      const next = new Set(stations);
      if (!next.delete(stationName)) next.add(stationName);
      return next;
    }));

  return {
    editingStation, setEditingStation,
    showAddStationModal, setShowAddStationModal, openAddStation,
    newStationType, setNewStationType, newStationCount, setNewStationCount, addingStation, handleAddStation,
    stationToDelete, setStationToDelete, deletingStation, handleDeleteStation,
    pendingPowerToggle, setPendingPowerToggle, confirmPowerOff, poweredOffStations, handleTogglePower,
    maintenanceStations, handleToggleMaintenance,
  };
}
