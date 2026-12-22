"use client";

import dynamic from 'next/dynamic';
import { ToastContainer } from './ToastContainer';
import OwnerPWAInstaller from './OwnerPWAInstaller';
import { useOwnerDashboard } from '../context/OwnerDashboardContext';
import { findMembershipSubscriptionForBooking } from '../utils/dashboardHelpers';
import { StationPricingModal } from './modals/StationPricingModal';
import { TimeAdjustmentModal } from "./modals/TimeAdjustmentModal";
import { DeleteBookingModal } from "./modals/DeleteBookingModal";
import { AddStationModal } from "./modals/AddStationModal";
import { PowerOffStationModal } from "./modals/PowerOffStationModal";
import { DeleteStationModal } from "./modals/DeleteStationModal";

const SnackSaleModal = dynamic(() => import('./SnackSaleModal'), { ssr: false });
const AddItemsModal = dynamic(() => import('./AddItemsModal'), { ssr: false });
const ViewOrdersModal = dynamic(() => import('./ViewOrdersModal'), { ssr: false });
const SessionEndedPopup = dynamic(() => import('./SessionEndedPopup').then((mod) => mod.SessionEndedPopup), { ssr: false });
const EditBookingModal = dynamic(() => import('./EditBookingModal').then((mod) => mod.EditBookingModal), { ssr: false });
const CustomerDetailsModal = dynamic(() => import('./CustomerDetailsModal'), { ssr: false });

export function OwnerDashboardModals() {
  const {
    addItemsTo, billCustomer, cafes, changeEdit, changeEditItems, closeAddItems, closeCustomer, closeEdit, closeOrders,
    closeSessionEnded, currentCafe, currentCafeId, customerBookings, deletingBooking, editAmount, editing, getBillingPrice,
    handleEndSessionNow, handleOrdersUpdated, handleSaveBooking, isMobile, ordersShown, refreshData, removeToast,
    saving, sessionEnded, setShowDeleteConfirm, setSnackSaleModalOpen, snackSaleModalOpen, subscriptions, toasts, viewingCustomer,
  } = useOwnerDashboard();

  return (
    <>
      <SnackSaleModal
        isOpen={snackSaleModalOpen}
        onClose={() => setSnackSaleModalOpen(false)}
        cafeId={currentCafeId}
        onSaleComplete={refreshData}
      />
      <AddItemsModal
        isOpen={addItemsTo !== null}
        onClose={closeAddItems}
        bookingId={addItemsTo?.bookingId || ''}
        cafeId={currentCafeId}
        customerName={addItemsTo?.customerName || ''}
        onItemsAdded={refreshData}
      />
      <ViewOrdersModal
        isOpen={ordersShown !== null}
        onClose={closeOrders}
        bookingId={ordersShown?.bookingId || ''}
        cafeId={currentCafeId}
        customerName={ordersShown?.customerName || ''}
        onOrdersUpdated={handleOrdersUpdated}
      />
      <TimeAdjustmentModal />
      <SessionEndedPopup
        isOpen={sessionEnded !== null}
        onClose={closeSessionEnded}
        customerName={sessionEnded?.customerName || ''}
        stationName={sessionEnded?.stationName || ''}
        duration={sessionEnded?.duration || 0}
      />

      {editing && (
        <EditBookingModal
          booking={editing.booking}
          bookingItemId={editing.itemId}
          form={editing.form} onChange={changeEdit} onChangeItems={changeEditItems}
          amount={editAmount}
          saving={saving} deleting={deletingBooking}
          onSave={handleSaveBooking}
          onClose={closeEdit}
          onDelete={() => setShowDeleteConfirm(true)}
          onEndNow={handleEndSessionNow}
          cafe={cafes.find((cafe) => cafe.id === editing.booking.cafe_id) || currentCafe}
          getBillingPrice={getBillingPrice}
          membershipSubscription={findMembershipSubscriptionForBooking(editing.booking, subscriptions)}
        />
      )}
      <DeleteBookingModal />

      <StationPricingModal />
      <AddStationModal />
      <PowerOffStationModal />
      <DeleteStationModal />

      {viewingCustomer && (
        <CustomerDetailsModal
          customer={viewingCustomer}
          customerBookings={customerBookings}
          onPrepareBill={billCustomer}
          isMobile={isMobile}
          onClose={closeCustomer}
        />
      )}

      <OwnerPWAInstaller />
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </>
  );
}
