"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */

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
const SubscriptionDetailsModal = dynamic(() => import('./SubscriptionDetailsModal'), { ssr: false });
const CustomerDetailsModal = dynamic(() => import('./CustomerDetailsModal'), { ssr: false });

export function OwnerDashboardModals() {
  const {
    addItemsBookingId, addItemsCustomerName, addItemsModalOpen, cafes, currentCafe,
    currentCafeId, customerBookings, deletingBooking, editAmount, editCustomerName,
    editCustomerPhone, editDate, editDuration, editItems, editPaymentMethod, editStartTime,
    editStatus, editingBooking, editingBookingItemId, getBillingPrice, handleEndSessionNow,
    handleOrdersUpdated, handleSaveBooking, handleTabChange, isMobile, loadingUsageHistory,
    refreshData, removeToast, saving, sessionEndedInfo, sessionEndedPopupOpen,
    setAddItemsModalOpen, setBillingPrefill, setEditAmount, setEditAmountManuallyEdited,
    setEditCustomerName, setEditCustomerPhone, setEditDate, setEditItems, setEditPaymentMethod,
    setEditStartTime, setEditingBooking, setEditingBookingItemId, setSessionEndedPopupOpen,
    setShowDeleteConfirm, setSnackSaleModalOpen, setSubscriptions, setViewOrdersBookingId,
    setViewOrdersCustomerName, setViewOrdersModalOpen, setViewingCustomer,
    setViewingSubscription, snackSaleModalOpen, subscriptionUsageHistory, subscriptions, toast,
    toasts, updateEditItem, viewOrdersBookingId, viewOrdersCustomerName, viewOrdersModalOpen,
    viewingCustomer, viewingSubscription,
  } = useOwnerDashboard();

  return (
    <>
      {/* Snack-Only Sale Modal */}
      <SnackSaleModal
        isOpen={snackSaleModalOpen}
        onClose={() => setSnackSaleModalOpen(false)}
        cafeId={currentCafeId}
        onSaleComplete={() => refreshData()}
      />

      {/* Add Items Modal (F&B) */}
      <AddItemsModal
        isOpen={addItemsModalOpen}
        onClose={() => setAddItemsModalOpen(false)}
        bookingId={addItemsBookingId}
        cafeId={currentCafeId}
        customerName={addItemsCustomerName}
        onItemsAdded={() => {
          refreshData();
        }}
      />

      {/* View Orders Modal (F&B) */}
      <ViewOrdersModal
        isOpen={viewOrdersModalOpen}
        onClose={() => setViewOrdersModalOpen(false)}
        bookingId={viewOrdersBookingId}
        cafeId={currentCafeId}
        customerName={viewOrdersCustomerName}
        onOrdersUpdated={handleOrdersUpdated}
      />

      {/* Quick Time Adjustment Modal */}
      <TimeAdjustmentModal />

      {/* Session Ended Popup */}
      <SessionEndedPopup
        isOpen={sessionEndedPopupOpen}
        onClose={() => setSessionEndedPopupOpen(false)}
        customerName={sessionEndedInfo?.customerName || ''}
        stationName={sessionEndedInfo?.stationName || ''}
        duration={sessionEndedInfo?.duration || 0}
      />

      {/* Edit Booking Modal */}
      {editingBooking && (
        <EditBookingModal
          booking={editingBooking}
          bookingItemId={editingBookingItemId}
          customerName={editCustomerName} setCustomerName={setEditCustomerName}
          customerPhone={editCustomerPhone} setCustomerPhone={setEditCustomerPhone}
          date={editDate} setDate={setEditDate}
          startTime={editStartTime} setStartTime={setEditStartTime}
          duration={editDuration}
          items={editItems} setItems={setEditItems} updateItem={updateEditItem}
          amount={editAmount} setAmount={setEditAmount} setAmountManuallyEdited={setEditAmountManuallyEdited}
          status={editStatus}
          paymentMethod={editPaymentMethod} setPaymentMethod={setEditPaymentMethod}
          saving={saving} deleting={deletingBooking}
          onSave={handleSaveBooking}
          onClose={() => { setEditingBooking(null); setEditingBookingItemId(null); }}
          onDelete={() => setShowDeleteConfirm(true)}
          onEndNow={handleEndSessionNow}
          onManageSnacks={() => {
            setViewOrdersBookingId(editingBooking.id);
            setViewOrdersCustomerName(editingBooking.customer_name || editingBooking.user_name || editCustomerName || 'Guest');
            setViewOrdersModalOpen(true);
          }}
          cafe={cafes.find((c: any) => c.id === editingBooking.cafe_id) || currentCafe}
          getBillingPrice={getBillingPrice}
          membershipSubscription={findMembershipSubscriptionForBooking(editingBooking, subscriptions)}
        />
      )}

      {/* Delete Booking Confirmation Modal */}
      <DeleteBookingModal />

      <StationPricingModal />

      {/* Add New Station Modal */}
      <AddStationModal />

      {/* Power Off Station Confirmation Modal */}
      <PowerOffStationModal />

      {/* Delete Station Confirmation Modal */}
      <DeleteStationModal />

      {/* View Subscription Detail Modal */}
      {viewingSubscription && (
          <SubscriptionDetailsModal
            subscription={viewingSubscription}
            usageHistory={subscriptionUsageHistory}
            loadingUsageHistory={loadingUsageHistory}
            isMobile={isMobile}
            onClose={() => setViewingSubscription(null)}
            onViewCustomer={(customer: any) => {
              setViewingCustomer(customer);
              setViewingSubscription(null);
            }}
            onDelete={async (id: string) => {
              const response = await fetch(`/api/owner/subscriptions?id=${id}`, {
                method: 'DELETE'
              });
              const payload = await response.json().catch(() => ({}));

              if (response.ok) {
                setSubscriptions(subscriptions.filter((s: any) => s.id !== id));
                setViewingSubscription(null);
                toast.success('Subscription deleted successfully!');
              } else {
                toast.error('Failed to delete subscription: ' + (payload.error || 'Unknown error'));
              }
            }}
          />
        )
      }

      {/* Customer Detail Modal */}
      {viewingCustomer && (
          <CustomerDetailsModal
            customer={viewingCustomer}
            customerBookings={customerBookings}
            onPrepareBill={(mode) => {
              setBillingPrefill({
                cafeId: currentCafeId,
                mode,
                name: viewingCustomer.name || '',
                phone: viewingCustomer.phone || '',
              });
              setViewingCustomer(null);
              handleTabChange('billing');
            }}
            isMobile={isMobile}
            onClose={() => setViewingCustomer(null)}
          />
        )
      }

      {/* PWA Install Prompt for Owner Dashboard */}
      <OwnerPWAInstaller />

      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </>
  );
}
