"use client";

import '../../ownerDashboard.css';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { BookingRow } from "../../../types";
import { isBookingActiveNow, isSessionBooking } from '@/lib/bookingFilters';
import { getLocalDateString } from '../../../utils';
import { DashboardStats, ActiveSessions } from "../../";
import { NeedsAttention } from '../../NeedsAttention';
import { KioskOrdersPanel } from '../../KioskOrdersPanel';
import { KioskMessagesPanel } from '../../KioskMessagesPanel';
import { KioskRewardClaimsPanel } from '../../KioskRewardClaimsPanel';
import { DashboardBookingsTable } from '../../DashboardBookingsTable';
import { ErrorBoundary } from '../../ErrorBoundary';
import { DashboardFloor } from '../../DashboardFloor';
import { CafeFeed, UpcomingBookings } from '../../HomeWidgets';
import { Widget, WidgetLink } from '../../consoleUi';
import { ownerPathForTab } from '../../../navigation';
import { useOwnerDashboard } from '../../../context/OwnerDashboardContext';

export function DashboardTab() {
  const [activityFeed, setActivityFeed] = useState('sessions');
  const router = useRouter();
  const openPcLock = () => router.push(`${ownerPathForTab('stations')}?view=lock`);
  const {
    loadingData,
    bookings: bookingsFromContext,
    ownerSummary,
    subscriptions,
    activeTimers,
    isMobile,
    handleTabChange,
    handleOpenTimeAdjustment,
    handleStationCommand,
    handlePaymentModeChange,
    handleEndCollect,
    handleBookingStatusChange,
    handleEditBooking,
    refreshData,
    setAddItemsBookingId,
    setAddItemsCustomerName,
    setAddItemsModalOpen,
    setSessionEndedInfo,
    setSessionEndedPopupOpen,
    handleStopTimer,
    setViewOrdersBookingId,
    setViewOrdersCustomerName,
    setViewOrdersModalOpen,
    currentCafeId,
  } = useOwnerDashboard();

  // The context is still typed `any`, so nothing below could be inferred and
  // every callback had to say `(b: any)`. Naming the shape once here types all
  // of them, and means a field that stops existing is caught at this line
  // rather than read as undefined at eleven others.
  const bookings = bookingsFromContext as BookingRow[];

  if (loadingData) return null;

  const todayOnly = (b: BookingRow) =>
    !b.deleted_at &&
    b.booking_date === getLocalDateString() &&
    (!currentCafeId || b.cafe_id === currentCafeId);

  // Three feeds over one table, as the design draws it: what played today,
  // what is booked, and what was sold over the counter. A snack sale is a
  // booking with no session on it, which is how this app has always stored it.
  const sessionFeed = bookings.filter((b) => todayOnly(b) && isSessionBooking(b));
  const snackFeed = bookings.filter((b) => todayOnly(b) && !isSessionBooking(b));
  const bookedFeed = bookings.filter(
    (b) => todayOnly(b) && isSessionBooking(b) && b.source !== 'walk-in'
  );

  const feedRows =
    activityFeed === 'snacks' ? snackFeed : activityFeed === 'booked' ? bookedFeed : sessionFeed;

  return (
    <ErrorBoundary>
    <div className="bmg-overview">

              {/* Ending Soon Alert Banner */}
              {(() => {
                const now = new Date();
                const endingSoon = bookings.filter((b) => {
                  if (b.deleted_at) return false;
                  if (!isBookingActiveNow(b, now)) return false;
                  if (!b.start_time || !b.duration) return false;
                  const timeParts = b.start_time.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
                  if (!timeParts) return false;
                  let hours = parseInt(timeParts[1]);
                  const mins = parseInt(timeParts[2]);
                  const period = timeParts[3];
                  if (period) {
                    if (period.toLowerCase() === 'pm' && hours !== 12) hours += 12;
                    else if (period.toLowerCase() === 'am' && hours === 12) hours = 0;
                  }
                  const currentMinutes = now.getHours() * 60 + now.getMinutes();
                  const endMinutes = hours * 60 + mins + b.duration;
                  const remaining = endMinutes - currentMinutes;
                  return remaining > 0 && remaining <= 15;
                });
                if (endingSoon.length === 0) return null;
                return (
                  <div
                    className="flex items-center gap-3 bg-[#111113] px-[13px] py-3"
                    style={{ borderLeft: '2px solid #ff5c2b' }}
                  >
                    <div className="min-w-0 flex-1">
                      <span className="text-[13px] font-bold text-[#f2f0ea]">
                        {endingSoon.length} session{endingSoon.length > 1 ? 's' : ''} ending in under 15 min
                      </span>
                      <span className="ml-2 truncate font-mono text-[10.5px] text-[#f2f0ea]/45">
                        {endingSoon.map((b) => b.customer_name || 'Guest').join(', ')}
                      </span>
                    </div>
                    <button
                      onClick={() => handleTabChange('bookings')}
                      className="whitespace-nowrap font-mono text-[10px] tracking-[0.12em] text-[#ff5c2b] transition-opacity hover:opacity-80"
                    >
                      VIEW
                    </button>
                  </div>
                );
              })()}


              {/* The floor at a glance: free now, next free, in use / free / off. */}
              <DashboardFloor
                cafeId={currentCafeId}
                onOpenLock={openPcLock}
              />

              {/* KPI Stats */}
              <DashboardStats
                bookings={bookings}
                subscriptions={subscriptions}
                activeTimers={activeTimers}
                loadingData={loadingData}
                isMobile={isMobile}
              />

              {/* Active Sessions */}
              <div className="overview-live grid items-start gap-4">
              <Widget
                title="Active sessions"
                note={(() => {
                  const count = bookings.filter((b) => !b.deleted_at && isBookingActiveNow(b)).length;
                  return count > 0 ? (
                    <span className="flex items-center gap-1.5 whitespace-nowrap font-mono text-[9.5px] tracking-[0.14em] text-[#d8ff3c]">
                      <span className="h-1.5 w-1.5 animate-pulse bg-[#d8ff3c]" />
                      {count} LIVE
                    </span>
                  ) : null;
                })()}
                action={<WidgetLink onClick={() => handleTabChange('bookings')}>Session history →</WidgetLink>}
              >
                <div className="p-3 sm:p-4">
                <ActiveSessions
                  bookings={bookings}
                  subscriptions={subscriptions}
                  activeTimers={activeTimers}
                  onAddTime={handleOpenTimeAdjustment}
                  onEdit={handleEditBooking}
                  onStationCommand={handleStationCommand}
                  onAddItems={(bookingId, customerName) => {
                    setAddItemsBookingId(bookingId);
                    setAddItemsCustomerName(customerName);
                    setAddItemsModalOpen(true);
                  }}
                  onSessionEnded={(info) => {
                    setSessionEndedInfo(info);
                    setSessionEndedPopupOpen(true);
                    refreshData();
                  }}
                  onEndCollect={handleEndCollect}
                  onEndMembership={handleStopTimer}
                />
                </div>
              </Widget>

              {/* Things from the other tabs that need a decision. Renders
                  nothing when there is nothing waiting. */}
              <div className="space-y-4">
                <KioskOrdersPanel cafeId={currentCafeId} onAccepted={refreshData} />
                <KioskMessagesPanel cafeId={currentCafeId} />
                <KioskRewardClaimsPanel cafeId={currentCafeId} />
                <NeedsAttention summary={ownerSummary} onNavigate={handleTabChange} />
              </div>
              </div>

              {/* Who is coming, and what just happened. */}
              <div className="overview-agenda grid items-start gap-4">
                <UpcomingBookings
                  bookings={bookings}
                  cafeId={currentCafeId}
                  onViewAll={() => handleTabChange('bookings')}
                />
                <CafeFeed
                  cafeId={currentCafeId}
                  onViewAll={openPcLock}
                />
              </div>

              {/* The day's activity, under the design's feed labels. */}
              <DashboardBookingsTable
                bookings={feedRows}
                feeds={[
                  { id: 'sessions', label: 'SESSIONS', count: sessionFeed.length },
                  { id: 'booked', label: 'BOOKINGS', count: bookedFeed.length },
                  { id: 'snacks', label: 'SNACK SALES', count: snackFeed.length },
                ]}
                activeFeed={activityFeed}
                onFeedChange={setActivityFeed}
                onViewAll={() => handleTabChange(activityFeed === 'snacks' ? 'inventory' : 'bookings')}
                // On the snack feed, editing means the items on the sale, not
                // the booking around them - that is the flow the old snack
                // block owned, kept here rather than dropped with it.
                onEdit={(booking) => {
                  if (activityFeed !== 'snacks') return handleEditBooking(booking);
                  setViewOrdersBookingId(booking.id);
                  setViewOrdersCustomerName(booking.customer_name || 'Guest');
                  setViewOrdersModalOpen(true);
                }}
                onPaymentModeChange={handlePaymentModeChange}
                onStatusChange={handleBookingStatusChange}
              />

            </div>
    </ErrorBoundary>
  );
}
