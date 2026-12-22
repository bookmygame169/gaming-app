/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { subscribeToOwnerBookingsChanged } from '@/lib/ownerBookingsSync';
import { CafeRow, BookingRow, NavTab } from '../types';

type OwnerDataScope = 'dashboard' | 'full';
type CustomerHistory = { bookings: BookingRow[]; subscriptions: any[] };

const FULL_BOOKING_TABS = new Set<NavTab>(['bookings', 'customers', 'stations', 'memberships']);
const PRICING_ONLY_TABS = new Set<NavTab>(['billing']);
const AUTO_REFRESH_TABS = new Set<NavTab>(['dashboard']);

// Compute a stable "fetch key" so switching between same-scope tabs
// does NOT trigger a re-fetch (prevents race conditions on stations/bookings).
function getFetchKey(scope: OwnerDataScope, tab: NavTab): string {
  if (PRICING_ONLY_TABS.has(tab)) return `pricing:${tab}`;
  if (tab === 'customers') return 'customer-history';
  return scope;
}

function getOwnerDataScope(activeTab: NavTab): OwnerDataScope {
  return FULL_BOOKING_TABS.has(activeTab) ? 'full' : 'dashboard';
}

export function useOwnerData(canFetch: boolean, canAutoRefresh: boolean, activeTab: NavTab) {
  const [cafes, setCafes] = useState<CafeRow[]>([]);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [customerHistory, setCustomerHistory] = useState<CustomerHistory | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [membershipPlans, setMembershipPlans] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [consolePricing, setConsolePricing] = useState<Record<string, any>>({});
  const [stationPricing, setStationPricing] = useState<Record<string, any>>({});
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const [loadedScope, setLoadedScope] = useState<OwnerDataScope | null>(null);
  const [hasLoadedData, setHasLoadedData] = useState(false);

  const refreshData = useCallback(() => setRefreshTrigger(prev => prev + 1), []);
  const dataScope = useMemo(() => getOwnerDataScope(activeTab), [activeTab]);
  const fetchKey = useMemo(() => getFetchKey(dataScope, activeTab), [dataScope, activeTab]);
  const shouldAutoRefresh = useMemo(() => AUTO_REFRESH_TABS.has(activeTab), [activeTab]);

  // Auto-refresh bookings based on timer (60s — fast enough to catch new walk-ins)
  const lastFetchTimeRef = useRef(0);
  useEffect(() => {
    if (!canAutoRefresh || !shouldAutoRefresh) return;

    const interval = setInterval(() => {
      // Skip if a manual refresh happened less than 20s ago
      if (Date.now() - lastFetchTimeRef.current < 20_000) return;
      setRefreshTrigger(prev => prev + 1);
    }, 60_000);

    return () => clearInterval(interval);
  }, [canAutoRefresh, shouldAutoRefresh]);

  useEffect(() => {
    if (!canFetch) return;

    let cancelled = false;

    async function loadData() {
      try {
        const isPricingOnly = PRICING_ONLY_TABS.has(activeTab);
        const isCustomerHistory = activeTab === 'customers';
        const needsSpinner = isCustomerHistory ? !customerHistory
          : !hasLoadedData || (!isPricingOnly && dataScope !== loadedScope);
        if (needsSpinner) setLoadingData(true);
        setError(null);

        const res = await fetch('/api/owner/data', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scope: dataScope, tab: activeTab }),
          credentials: 'include',
          cache: 'no-store',
        });

        if (res.status === 401) {
          if (!cancelled && typeof window !== 'undefined') {
            // Session expired: full reload to the login page, not back-able.
            window.location.replace('/owner/login');
          }
          return;
        }

        const data = await res.json();

        if (!res.ok) throw new Error(data.error || 'Failed to load data');
        if (cancelled) return;

        setCafes(data.cafes as CafeRow[]);
        if (isCustomerHistory) {
          setCustomerHistory({ bookings: data.bookings, subscriptions: data.subscriptions });
        } else if (!isPricingOnly) {
          setBookings(((data.bookings as BookingRow[]) || []).filter((booking) => !booking.deleted_at));
          if (Array.isArray(data.subscriptions)) {
            setSubscriptions(data.subscriptions);
          }
          setLoadedScope(dataScope);
        }
        if (isPricingOnly || (dataScope === 'full' && !isCustomerHistory)) {
          setStationPricing(data.stationPricing);
          setConsolePricing(data.consolePricing);
          setMembershipPlans(data.membershipPlans);
        }
        lastFetchTimeRef.current = Date.now();
        setHasLoadedData(true);
        setLoadingData(false);
      } catch (err: any) {
        if (cancelled) return;
        console.error("Error loading data:", err);
        setError(err.message);
        setLoadingData(false);
      }
    }

    loadData();

    return () => {
      cancelled = true;
    };
    // activeTab and dataScope are already inside fetchKey, so the rule is
    // asking for them twice.
    //
    // The cached data and loaded scope are the reason this stays suppressed. They
    // are read once, to decide whether to show a spinner, and this effect sets
    // both — so naming them would re-run it the moment they change and fetch
    // the whole dashboard a second time on every visit. A redundant spinner
    // decision is cheaper than a duplicated payload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canFetch, refreshTrigger, fetchKey]);

  useEffect(() => {
    if (!canFetch) return;

    return subscribeToOwnerBookingsChanged((detail) => {
      if (!detail?.bookingId) return;

      if (detail.action === 'deleted' || detail.action === 'permanently-deleted') {
        const deletedId = detail.bookingId;
        setBookings((prev) => prev.filter((booking) => (
          booking.id !== deletedId && booking.originalBookingId !== deletedId
        )));
        setCustomerHistory((prev) => prev && {
          ...prev, bookings: prev.bookings.filter((booking) => booking.id !== deletedId),
        });
        return;
      }

      if (detail.action === 'restored') {
        refreshData();
      }
    });
  }, [canFetch, refreshData]);

  return {
    cafes,
    bookings,
    customerHistory,
    loadingData,
    error,
    membershipPlans,
    subscriptions,
    consolePricing,
    stationPricing,
    hasLoadedData,
    setSubscriptions,
    setBookings,
    refreshData,
    setCafes,
    setStationPricing,
    setConsolePricing
  };
}
