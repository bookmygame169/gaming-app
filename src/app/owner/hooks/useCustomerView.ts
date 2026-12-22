/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import type { BookingRow, NavTab } from "../types";
import { passStatus } from "@/lib/ownerAvailability";
import { ownerApi } from "../ownerApi";
import { useStableHandler } from "./useStableHandler";

type BillingPrefill = { cafeId: string; name: string; phone: string; mode: "gaming" | "membership" };

type Customer = {
  activeSubscription?: any;
  email?: string | null;
  lastVisit?: string;
  name: string;
  phone?: string | null;
  sessions?: number;
  totalSpent?: number;
};

/** The customer pop-up: who is open, their bookings, and starting a bill for them. */
export function useCustomerView({ cafeId, subscriptions, activeTab, openTab }: {
  cafeId: string;
  subscriptions: any[];
  activeTab: NavTab;
  openTab: (tab: NavTab) => void;
}) {
  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null);
  const [customerBookings, setCustomerBookings] = useState<BookingRow[]>([]);
  const [billingPrefill, setBillingPrefill] = useState<BillingPrefill | null>(null);

  // The filled-in customer belongs to one visit to Billing.
  const [seenTab, setSeenTab] = useState(activeTab);
  if (seenTab !== activeTab) {
    setSeenTab(activeTab);
    if (activeTab !== "billing") setBillingPrefill(null);
  }

  const phone = viewingCustomer?.phone;
  useEffect(() => {
    if (!phone || !cafeId) return;
    let cancelled = false;

    const query = new URLSearchParams({ cafeId, phone });
    ownerApi<{ bookings?: BookingRow[] }>(`/api/owner/customers/bookings?${query}`, { method: "GET" })
      .then((data) => { if (!cancelled) setCustomerBookings(data.bookings || []); })
      .catch((err) => console.error("Error fetching bookings:", err));

    return () => { cancelled = true; };
  }, [phone, cafeId]);

  const handleViewCustomer = useStableHandler((customer: Customer) => {
    const theirPass = () => subscriptions.find((subscription) =>
      (subscription.customer_phone === customer.phone || subscription.customer_name === customer.name) &&
      passStatus(subscription.status, subscription.expiry_date, Date.now()) === "active");

    setCustomerBookings([]);
    setViewingCustomer({
      ...customer,
      activeSubscription: customer.activeSubscription || (customer.phone && theirPass()) || null,
    });
  });

  const closeCustomer = useStableHandler(() => setViewingCustomer(null));

  const billCustomer = useStableHandler((mode: BillingPrefill["mode"]) => {
    if (!viewingCustomer) return;
    setBillingPrefill({ cafeId, mode, name: viewingCustomer.name || "", phone: viewingCustomer.phone || "" });
    setViewingCustomer(null);
    openTab("billing");
  });

  return { viewingCustomer, customerBookings, billingPrefill, handleViewCustomer, closeCustomer, billCustomer };
}
