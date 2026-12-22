"use client";

import dynamic from "next/dynamic";
import { ErrorBoundary } from "../../ErrorBoundary";
import { useOwnerDashboard } from "../../../context/OwnerDashboardContext";

const BookingsManagement = dynamic(
  () => import("../../BookingsManagement").then((mod) => mod.BookingsManagement),
  { ssr: false }
);

export function BookingsTab() {
  const {
    selectedCafeId,
    loadingData,
    handleBookingStatusChange,
    handleEditBooking,
    handleOpenTimeAdjustment,
    handleStationCommand,
    handlePaymentModeChange,
    handleEndCollect,
    refreshData,
    bookingsMgmtRefreshKey,
    openOrders,
    handleViewCustomer,
    activeTimers,
    subscriptions,
    bookings,
    openAddItems,
    setSessionEnded,
    handleStartTimer,
    handleStopTimer,
  } = useOwnerDashboard();

  return (
    <ErrorBoundary>
      <BookingsManagement
        cafeId={selectedCafeId || undefined}
        loading={loadingData}
        onUpdateStatus={handleBookingStatusChange}
        onEdit={handleEditBooking}
        onAdjustTime={handleOpenTimeAdjustment}
        onStationCommand={handleStationCommand}
        onPaymentModeChange={handlePaymentModeChange}
        onRefresh={() => refreshData()}
        refreshTrigger={bookingsMgmtRefreshKey}
        onViewOrders={openOrders}
        onViewCustomer={handleViewCustomer}
        activeTimers={activeTimers}
        pageSubscriptions={subscriptions}
        pageBookings={bookings}
        onAddItems={openAddItems}
        onSessionEnded={(info) => {
          setSessionEnded(info);
          refreshData();
        }}
        onEndCollect={handleEndCollect}
        onStartTimer={handleStartTimer}
        onStopTimer={handleStopTimer}
      />
    </ErrorBoundary>
  );
}
