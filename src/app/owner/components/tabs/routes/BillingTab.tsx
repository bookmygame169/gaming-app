"use client";

import { useMemo, type ComponentProps } from 'react';
import dynamic from "next/dynamic";
import { ErrorBoundary } from "../../ErrorBoundary";
import { useOwnerDashboard } from "../../../context/OwnerDashboardContext";

const Billing = dynamic(() => import("../../Billing").then((mod) => mod.Billing), { ssr: false });

/**
 * The only field either of these filters reads.
 *
 * The owner context is still typed `any`, so nothing narrower flows in here
 * yet — but naming the field that matters is enough to catch it being renamed,
 * which `any` was not.
 */
type CafeScoped = { cafe_id?: string | null };

export function BillingTab() {
  const {
    currentCafeId,
    billingPrefill,
    cafes,
    isMobile,
    setSnackSaleModalOpen,
    consolePricing,
    stationPricing,
    membershipPlans,
    refreshData,
    handleTabChange,
  } = useOwnerDashboard();

  // Memoised so Billing receives the same objects until the data really
  // changes. Billing reprices the bill when its prices change, and a fresh
  // `{}` or filtered list on every render would look like a change each time.
  const pricingData = useMemo(
    () => consolePricing[currentCafeId] || {},
    [consolePricing, currentCafeId]
  );
  const stationPricingList = useMemo(
    () =>
      (Object.values(stationPricing) as CafeScoped[]).filter(
        (station) => !currentCafeId || station?.cafe_id === currentCafeId
      ) as ComponentProps<typeof Billing>["stationPricingList"],
    [stationPricing, currentCafeId]
  );

  return (
    <ErrorBoundary>
      <div>
        <Billing
          key={currentCafeId}
          cafeId={currentCafeId}
          initialCustomer={billingPrefill?.cafeId === currentCafeId ? billingPrefill : undefined}
          cafes={cafes}
          isMobile={isMobile}
          onSnackOnlySale={() => setSnackSaleModalOpen(true)}
          pricingData={pricingData}
          stationPricingList={stationPricingList}
          membershipPlans={membershipPlans.filter(
            (plan: CafeScoped) => plan.cafe_id === currentCafeId
          )}
          onSuccess={() => {
            refreshData();
            handleTabChange("dashboard");
          }}
          onMembershipSuccess={(result) => {
            refreshData();
            handleTabChange(result?.hasDayPass ? "bookings" : "memberships");
          }}
        />
      </div>
    </ErrorBoundary>
  );
}
