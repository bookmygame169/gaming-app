"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { ErrorBoundary } from "../../ErrorBoundary";
import { useOwnerDashboard } from "../../../context/OwnerDashboardContext";
import type { StationPricingRecord } from "../../../utils/pricing";

const Billing = dynamic(() => import("../../Billing").then((mod) => mod.Billing), { ssr: false });

export function BillingTab() {
  const {
    currentCafe, billingPrefill, isMobile, setSnackSaleModalOpen, consolePricing, stationPricing, membershipPlans,
    refreshData, handleTabChange,
  } = useOwnerDashboard();
  const cafeId = currentCafe?.id;

  const stations = useMemo(
    () => (Object.values(stationPricing) as StationPricingRecord[]).filter((station) => station.cafe_id === cafeId),
    [stationPricing, cafeId]
  );
  const plans = useMemo(
    () => membershipPlans.filter((plan: { cafe_id?: string | null }) => plan.cafe_id === cafeId),
    [membershipPlans, cafeId]
  );
  if (!currentCafe) return null;

  const finish = (tab: "dashboard" | "bookings" | "memberships") => {
    refreshData();
    handleTabChange(tab);
  };

  return (
    <ErrorBoundary>
      <Billing
        key={currentCafe.id}
        cafe={currentCafe}
        initialCustomer={billingPrefill?.cafeId === cafeId ? billingPrefill : undefined}
        isMobile={isMobile}
        consolePricing={consolePricing[currentCafe.id] || {}}
        stationPricing={stations}
        membershipPlans={plans}
        onSnackOnlySale={() => setSnackSaleModalOpen(true)}
        onSuccess={() => finish("dashboard")}
        onMembershipSuccess={({ hasDayPass }) => finish(hasDayPass ? "bookings" : "memberships")}
      />
    </ErrorBoundary>
  );
}
