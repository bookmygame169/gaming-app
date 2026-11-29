"use client";

import dynamic from "next/dynamic";
import { theme } from "../../../utils/theme";
import { ErrorBoundary } from "../../ErrorBoundary";
import { useOwnerDashboard } from "../../../context/OwnerDashboardContext";

const CustomersTab = dynamic(() => import("../CustomersTab"), { ssr: false });

export function CustomersTabRoute() {
  const {
    customerHistory,
    customerSearch,
    setCustomerSearch,
    hasSubscription,
    setHasSubscription,
    hasMembership,
    setHasMembership,
    customerSortBy,
    setCustomerSortBy,
    customerSortOrder,
    setCustomerSortOrder,
    handleViewCustomer,
  } = useOwnerDashboard();

  if (!customerHistory) return null;

  return (
    <ErrorBoundary>
      <CustomersTab
        theme={theme}
        bookings={customerHistory.bookings}
        customerSearch={customerSearch}
        setCustomerSearch={setCustomerSearch}
        hasSubscription={hasSubscription}
        setHasSubscription={setHasSubscription}
        hasMembership={hasMembership}
        setHasMembership={setHasMembership}
        customerSortBy={customerSortBy}
        setCustomerSortBy={setCustomerSortBy}
        customerSortOrder={customerSortOrder}
        setCustomerSortOrder={setCustomerSortOrder}
        subscriptions={customerHistory.subscriptions}
        handleViewCustomer={handleViewCustomer}
      />
    </ErrorBoundary>
  );
}
