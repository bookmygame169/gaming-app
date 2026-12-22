import { useState } from "react";
import { useStableHandler } from "./useStableHandler";

type BookingRef = { bookingId: string; customerName: string };
type EndedSession = { customerName: string; stationName: string; duration: number };

/** The snack windows and the "session ended" notice. */
export function useOwnerPopups() {
  const [snackSaleModalOpen, setSnackSaleModalOpen] = useState(false);
  const [addItemsTo, setAddItemsTo] = useState<BookingRef | null>(null);
  const [ordersShown, setOrdersShown] = useState<BookingRef | null>(null);
  const [sessionEnded, setSessionEnded] = useState<EndedSession | null>(null);

  const openAddItems = useStableHandler((bookingId: string, customerName: string) => setAddItemsTo({ bookingId, customerName }));
  const openOrders = useStableHandler((bookingId: string, customerName: string) => setOrdersShown({ bookingId, customerName }));
  const closeAddItems = useStableHandler(() => setAddItemsTo(null));
  const closeOrders = useStableHandler(() => setOrdersShown(null));
  const closeSessionEnded = useStableHandler(() => setSessionEnded(null));

  return {
    snackSaleModalOpen, setSnackSaleModalOpen,
    addItemsTo, openAddItems, closeAddItems,
    ordersShown, openOrders, closeOrders,
    sessionEnded, setSessionEnded, closeSessionEnded,
  };
}
