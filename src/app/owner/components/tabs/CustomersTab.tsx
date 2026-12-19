import React, { useMemo, useState } from 'react';
import { getBookingRevenueTotal, isBillableRevenueBooking } from '@/lib/ownerRevenue';
import { phoneKey } from '@/lib/phone';
import { BookingRow } from '../../types';
import { getLocalDateString } from '../../utils';
import './customers.css';
import { Search, ArrowUpDown, ArrowUp, ArrowDown, Users, Crown, Clock3, Wallet, Download, ChevronRight, ChevronLeft, BadgeCheck, MessageCircle, ChartColumn } from 'lucide-react';
import { WhatToFix, type Insight } from '../consoleUi';
import { buildWhatsAppUrl } from '../../utils';

type CustomerSortBy = 'name' | 'sessions' | 'totalSpent' | 'lastVisit';

type CustomerSubscription = {
  cafe_id?: string | null;
  amount_paid?: number | string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  expiry_date?: string | null;
  hours_purchased?: number | null;
  hours_remaining?: number | null;
  id: string;
  membership_plans?: {
    hours?: number | null;
    name?: string | null;
    price?: number | string | null;
  } | null;
  purchase_date?: string | null;
  status?: string | null;
};

type Customer = {
  activeSubscription: CustomerSubscription | null;
  email: string | null;
  hasActiveSubscription: boolean;
  hasMembership: boolean;
  firstVisit: string;
  id: string;
  lastVisit: string;
  name: string;
  phone: string | null;
  sessions: number;
  source: 'membership' | 'online' | 'walk-in';
  totalSpent: number;
};

type Segment = 'all' | 'new' | 'regular' | 'vip' | 'lapsed';

type CustomersTabProps = {
  theme: Record<string, string>;
  bookings: BookingRow[];
  customerSearch: string;
  setCustomerSearch: (v: string) => void;
  hasSubscription: boolean;
  setHasSubscription: (v: boolean) => void;
  hasMembership: boolean;
  setHasMembership: (v: boolean) => void;
  customerSortBy: CustomerSortBy;
  setCustomerSortBy: (v: CustomerSortBy) => void;
  customerSortOrder: 'asc' | 'desc';
  setCustomerSortOrder: (v: 'asc' | 'desc') => void;
  subscriptions: CustomerSubscription[];
  handleViewCustomer: (customer: Customer) => void;
};

function getCustomerKey({
  email,
  name,
  phone,
  userId,
}: {
  email?: string | null;
  name?: string | null;
  phone?: string | null;
  userId?: string | null;
}) {
  const normalizedPhone = phoneKey(phone);
  if (normalizedPhone) return `phone:${normalizedPhone}`;
  if (userId) return `user:${userId}`;
  if (email) return `email:${email.toLowerCase()}`;
  if (name) return `name:${name.trim().toLowerCase()}`;
  return 'unknown';
}

function getSubscriptionAmount(subscription: CustomerSubscription) {
  if (typeof subscription.amount_paid === 'number') {
    return Number.isFinite(subscription.amount_paid) ? subscription.amount_paid : 0;
  }
  return parseFloat(String(subscription.amount_paid ?? '0')) || 0;
}

function isWalkInSource(source?: string | null): boolean {
  return source === 'walk-in' || source === 'walk_in';
}

function getActiveSubscription(subscription: CustomerSubscription | null) {
  if (!subscription || subscription.status !== 'active') return null;
  if (!subscription.expiry_date) return subscription;
  return new Date(subscription.expiry_date) > new Date() ? subscription : null;
}

function getSegment(customer: Customer): 'new' | 'regular' | 'vip' | 'lapsed' {
  const daysSinceVisit = customer.lastVisit
    ? Math.floor((Date.now() - new Date(customer.lastVisit).getTime()) / 86400000)
    : 999;
  if (daysSinceVisit > 30 && customer.sessions > 0) return 'lapsed';
  if (customer.sessions >= 10 || customer.totalSpent >= 3000) return 'vip';
  if (customer.sessions >= 3) return 'regular';
  return 'new';
}

const SEGMENT_META = {
  all: { label: 'All players' },
  new: { label: 'New' },
  regular: { label: 'Regular' },
  vip: { label: 'VIP' },
  lapsed: { label: 'Lapsed' },
};
const segments: Segment[] = ['all', 'new', 'regular', 'vip', 'lapsed'];
const sortOptions: { key: CustomerSortBy; label: string }[] = [
  { key: 'name', label: 'Player' },
  { key: 'sessions', label: 'Visits' },
  { key: 'totalSpent', label: 'Lifetime spend' },
  { key: 'lastVisit', label: 'Last seen' },
];
const money = (value: number) => '₹' + value.toLocaleString('en-IN');

function WhatsAppBtn({ phone, name }: { phone: string; name: string }) {
  const url = buildWhatsAppUrl(phone, `Hi ${name}! Hope you enjoyed your gaming session. Come back soon! 🎮`);
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={e => e.stopPropagation()}
      title="WhatsApp" aria-label={`Message ${name} on WhatsApp`}
      className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#d8ff3c]/[0.25] bg-[#d8ff3c]/[0.10] text-[#d8ff3c] transition-colors hover:bg-[#d8ff3c]/20"
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
      </svg>
    </a>
  );
}

const PAGE_SIZE = 20;

export default function CustomersTab({
  bookings,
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
  subscriptions,
  handleViewCustomer,
}: CustomersTabProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const [segment, setSegment] = useState<Segment>('all');

  const allCustomers = useMemo(() => {
    const customerMap = new Map<string, Customer>();
    const billedMemberships = new Map<string, number>();

    bookings.forEach((booking) => {
      if (!isBillableRevenueBooking(booking)) return;
      const customerId = getCustomerKey({
        userId: booking.user_id,
        phone: booking.customer_phone || booking.user_phone,
        email: booking.user_email,
        name: booking.customer_name || booking.user_name,
      });
      const customerName = booking.customer_name || booking.user_name || 'Unknown';
      const customerPhone = booking.customer_phone || booking.user_phone || null;
      const customerEmail = booking.user_email || null;
      const bookingDate = booking.booking_date || '';
      const isMembershipBooking = booking.source === 'membership';
      const amount = getBookingRevenueTotal(booking);
      if (isMembershipBooking) {
        const key = JSON.stringify([customerId, booking.cafe_id, bookingDate, amount]);
        billedMemberships.set(key, (billedMemberships.get(key) ?? 0) + 1);
      }

      if (customerMap.has(customerId)) {
        const existing = customerMap.get(customerId)!;
        if (!isMembershipBooking) existing.sessions += 1;
        existing.totalSpent += amount;
        if (isMembershipBooking) existing.hasMembership = true;
        if (bookingDate && new Date(bookingDate) > new Date(existing.lastVisit || 0)) {
          existing.lastVisit = bookingDate;
        }
        // The design's "since" line — when this person first turned up.
        if (bookingDate && (!existing.firstVisit || new Date(bookingDate) < new Date(existing.firstVisit))) {
          existing.firstVisit = bookingDate;
        }
        if (!existing.phone && customerPhone) existing.phone = customerPhone;
        if (!existing.email && customerEmail) existing.email = customerEmail;
        if (existing.name === 'Unknown' && customerName !== 'Unknown') existing.name = customerName;
        if (isWalkInSource(booking.source)) existing.source = 'walk-in';
        if (booking.source === 'online' && existing.source === 'membership') existing.source = 'online';
      } else {
        customerMap.set(customerId, {
          activeSubscription: null,
          email: customerEmail,
          hasActiveSubscription: false,
          firstVisit: bookingDate,
          hasMembership: isMembershipBooking,
          id: customerId,
          lastVisit: bookingDate,
          name: customerName,
          phone: customerPhone,
          sessions: isMembershipBooking ? 0 : 1,
          source: isMembershipBooking
            ? 'membership'
            : isWalkInSource(booking.source) ? 'walk-in' : 'online',
          totalSpent: amount,
        });
      }
    });

    subscriptions.forEach((subscription) => {
      const customerId = getCustomerKey({
        phone: subscription.customer_phone,
        name: subscription.customer_name,
      });
      const activeSubscription = getActiveSubscription(subscription);
      const purchaseDate = subscription.purchase_date
        ? getLocalDateString(new Date(subscription.purchase_date))
        : '';
      const membershipAmount = getSubscriptionAmount(subscription);
      // Checkout writes both a booking and a subscription for the same sale.
      // Match each booking at most once to retain older sales without a booking.
      const key = JSON.stringify([customerId, subscription.cafe_id, purchaseDate, membershipAmount]);
      const matchedBookings = billedMemberships.get(key) ?? 0;
      if (matchedBookings > 0) billedMemberships.set(key, matchedBookings - 1);
      const unbookedAmount = matchedBookings > 0 ? 0 : membershipAmount;

      if (customerMap.has(customerId)) {
        const existing = customerMap.get(customerId)!;
        existing.hasMembership = true;
        existing.hasActiveSubscription = existing.hasActiveSubscription || Boolean(activeSubscription);
        existing.totalSpent += unbookedAmount;
        if (!existing.phone && subscription.customer_phone) existing.phone = subscription.customer_phone;
        if ((!existing.lastVisit || (purchaseDate && new Date(purchaseDate) > new Date(existing.lastVisit))) && purchaseDate) {
          existing.lastVisit = purchaseDate;
        }
        if (purchaseDate && (!existing.firstVisit || purchaseDate < existing.firstVisit)) {
          existing.firstVisit = purchaseDate;
        }
        if (existing.name === 'Unknown' && subscription.customer_name) {
          existing.name = subscription.customer_name;
        }
        if (!existing.activeSubscription && activeSubscription) {
          existing.activeSubscription = activeSubscription;
        }
      } else {
        customerMap.set(customerId, {
          activeSubscription,
          email: null,
          firstVisit: purchaseDate,
          hasActiveSubscription: Boolean(activeSubscription),
          hasMembership: true,
          id: customerId,
          lastVisit: purchaseDate,
          name: subscription.customer_name || 'Unknown',
          phone: subscription.customer_phone || null,
          sessions: 0,
          source: 'membership',
          totalSpent: unbookedAmount,
        });
      }
    });

    return Array.from(customerMap.values());
  }, [bookings, subscriptions]);

  // Segment counts
  const segmentCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allCustomers.length, new: 0, regular: 0, vip: 0, lapsed: 0 };
    allCustomers.forEach(c => { counts[getSegment(c)]++; });
    return counts;
  }, [allCustomers]);

  const customers = useMemo(() => {
    let filtered = [...allCustomers];

    if (customerSearch) {
      const search = customerSearch.toLowerCase();
      filtered = filtered.filter(c =>
        c.name.toLowerCase().includes(search) ||
        (c.phone && c.phone.includes(search)) ||
        (c.email && c.email.toLowerCase().includes(search))
      );
    }
    if (hasSubscription) filtered = filtered.filter(c => c.hasActiveSubscription);
    if (hasMembership) filtered = filtered.filter(c => c.hasMembership);
    if (segment !== 'all') filtered = filtered.filter(c => getSegment(c) === segment);

    filtered.sort((a, b) => {
      let cmp = 0;
      if (customerSortBy === 'name') cmp = a.name.localeCompare(b.name);
      else if (customerSortBy === 'sessions') cmp = a.sessions - b.sessions;
      else if (customerSortBy === 'totalSpent') cmp = a.totalSpent - b.totalSpent;
      else if (customerSortBy === 'lastVisit') cmp = new Date(a.lastVisit || 0).getTime() - new Date(b.lastVisit || 0).getTime();
      return customerSortOrder === 'asc' ? cmp : -cmp;
    });

    return filtered;
  }, [allCustomers, customerSearch, hasSubscription, hasMembership, segment, customerSortBy, customerSortOrder]);

  const totalPages = Math.max(1, Math.ceil(customers.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const pagedCustomers = customers.slice((safeCurrentPage - 1) * PAGE_SIZE, safeCurrentPage * PAGE_SIZE);

  // ── the figures the design opens on, and the two lists under them ──
  const lifetimeTotal = allCustomers.reduce((sum, c) => sum + c.totalSpent, 0);
  const memberCount = allCustomers.filter((c) => c.hasMembership).length;
  const avgLifetime = allCustomers.length > 0 ? Math.round(lifetimeTotal / allCustomers.length) : 0;
  const biggestSpend = allCustomers.reduce((max, c) => Math.max(max, c.totalSpent), 1);

  /** Regulars and VIPs who have not been in for a month — the ones worth a message. */
  const winBack = allCustomers
    .filter((c) => getSegment(c) === 'lapsed' && c.totalSpent > 0 && c.phone)
    .sort((a, b) => b.totalSpent - a.totalSpent)
    .slice(0, 4);

  /** What each segment is worth, which is not the same as how many are in it. */
  const segmentRevenue = (['vip', 'regular', 'new', 'lapsed'] as const).map((seg) => {
    const inSeg = allCustomers.filter((c) => getSegment(c) === seg);
    const revenue = inSeg.reduce((sum, c) => sum + c.totalSpent, 0);
    return {
      key: seg,
      label: SEGMENT_META[seg].label,
      people: inSeg.length,
      revenue,
      share: lifetimeTotal > 0 ? Math.round((revenue / lifetimeTotal) * 100) : 0,
    };
  }).sort((a, b) => b.revenue - a.revenue);

  /** What the segment split is saying, where it is worth saying. */
  const insights: Insight[] = (() => {
    const out: Insight[] = [];
    const vip = segmentRevenue.find((r) => r.key === 'vip');
    const lapsed = segmentRevenue.find((r) => r.key === 'lapsed');
    const fresh = segmentRevenue.find((r) => r.key === 'new');

    // A handful of people carrying a disproportionate share of the takings.
    if (vip && vip.people > 0 && vip.share >= 15) {
      out.push({
        id: 'vip-concentration',
        tone: 'lime',
        title: `${vip.people} ${vip.people === 1 ? 'customer is' : 'customers are'} ${vip.share}% of your revenue`,
        detail: `${money(vip.revenue)} from VIPs, averaging ${money(Math.round(vip.revenue / vip.people))} per player.`,
      });
    }

    // Money already earned, from people who have stopped coming.
    if (lapsed && lapsed.people > 0 && lapsed.revenue > 0) {
      out.push({
        id: 'lapsed-value',
        tone: 'orange',
        title: `${lapsed.people} lapsed ${lapsed.people === 1 ? 'customer holds' : 'customers hold'} ₹${lapsed.revenue.toLocaleString('en-IN')} of past spend`,
        detail: 'These players last visited more than 30 days ago.',
      });
    }

    // Lots of first-timers who never returned.
    if (fresh && fresh.people > 0 && allCustomers.length > 0) {
      const onceOnly = allCustomers.filter((c) => c.sessions === 1).length;
      const pct = Math.round((onceOnly / allCustomers.length) * 100);
      if (pct >= 40) {
        out.push({
          id: 'one-visit',
          tone: 'orange',
          title: `${pct}% of customers have been in exactly once`,
          detail: `${onceOnly} of ${allCustomers.length} players have one recorded visit.`,
        });
      }
    }

    return out;
  })();

  const exportCustomersCsv = () => {
    const header = ['Customer', 'Phone', 'Segment', 'Visits', 'Lifetime', 'Avg bill', 'Last seen', 'Member since'];
    const rows = customers.map((c) => [
      c.name,
      c.phone || '',
      SEGMENT_META[getSegment(c)].label,
      String(c.sessions),
      String(Math.round(c.totalSpent)),
      String(c.sessions > 0 ? Math.round(c.totalSpent / c.sessions) : 0),
      c.lastVisit || '',
      c.firstVisit || '',
    ]);
    const escape = (cell: string) => `"${String(cell).replace(/"/g, '""')}"`;
    const csv = [header, ...rows].map((cols) => cols.map(escape).join(',')).join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `customers-${today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSort = (col: CustomerSortBy) => {
    setCurrentPage(1);
    if (customerSortBy === col) setCustomerSortOrder(customerSortOrder === 'asc' ? 'desc' : 'asc');
    else { setCustomerSortBy(col); setCustomerSortOrder('desc'); }
  };

  const sortIcon = (col: CustomerSortBy) => {
    if (customerSortBy !== col) return <ArrowUpDown size={11} className="text-[#f2f0ea]/30" />;
    return customerSortOrder === 'asc' ? <ArrowUp size={11} className="text-[#d8ff3c]" /> : <ArrowDown size={11} className="text-[#d8ff3c]" />;
  };

  const today = getLocalDateString();
  const getLastVisitDisplay = (date: string) => {
    if (!date) return '-';
    if (date === today) return 'Today';
    const diffDays = Math.ceil((new Date(today).getTime() - new Date(date).getTime()) / 86400000);
    if (diffDays === 1) return 'Yesterday';
    if (diffDays <= 7) return `${diffDays}d ago`;
    return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };

  const filtered = Boolean(customerSearch || hasSubscription || hasMembership || segment !== 'all');
  const reset = () => {
    setCustomerSearch('');
    setSegment('all');
    setHasSubscription(false);
    setHasMembership(false);
    setCurrentPage(1);
  };

  return (
    <div className="player-desk">
      <section className="player-summary" aria-label="All customer statistics">
        {[
          { label: 'Customers', value: allCustomers.length, note: `${segmentCounts.new} new · ${segmentCounts.regular} regular`, Icon: Users },
          { label: 'VIP players', value: segmentCounts.vip, note: '10+ visits or ₹3,000+ spent', Icon: Crown },
          { label: 'Lapsed players', value: segmentCounts.lapsed, note: 'Last visit over 30 days ago', Icon: Clock3 },
          { label: 'Avg. lifetime spend', value: money(avgLifetime), note: money(lifetimeTotal) + ' across all players', Icon: Wallet },
        ].map(({ label, value, note, Icon }) => (
          <div key={label}>
            <h3><Icon size={17} />{label}</h3>
            <strong>{value}</strong>
            <small>{note}</small>
          </div>
        ))}
      </section>

      <section className="player-directory" aria-label="Customer directory">
        <div className="player-tools">
          <div className="player-top">
            <h2>Player directory <span>{customers.length}</span></h2>
            <button type="button" onClick={exportCustomersCsv}><Download size={15} /> Export CSV</button>
          </div>
          <div className="player-search">
            <label><Search size={17} /><input type="search" aria-label="Find a customer" placeholder="Search name, phone or email"
              value={customerSearch} onChange={e => { setCurrentPage(1); setCustomerSearch(e.target.value); }} /></label>
            <button aria-pressed={hasMembership} onClick={() => { setCurrentPage(1); setHasMembership(!hasMembership); }}>
              <BadgeCheck size={16} /> Members ({memberCount})
            </button>
            <button aria-pressed={hasSubscription} onClick={() => { setCurrentPage(1); setHasSubscription(!hasSubscription); }}>
              <i /> Active plan
            </button>
          </div>
          <div className="player-groups" role="group" aria-label="Customer segment">
            {segments.map(key => (
              <button key={key} data-segment={key} aria-pressed={segment === key}
                onClick={() => { setCurrentPage(1); setSegment(key); }}>
                {SEGMENT_META[key].label} <span>{segmentCounts[key]}</span>
              </button>
            ))}
            {filtered && <button className="player-reset" onClick={reset}>Clear filters</button>}
          </div>
          <div className="player-sort">
            <select aria-label="Sort customers by" value={customerSortBy} onChange={e => handleSort(e.target.value as CustomerSortBy)}>
              {sortOptions.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
            </select>
            <button aria-label="Reverse sort order" onClick={() => handleSort(customerSortBy)}>
              {sortIcon(customerSortBy)} {customerSortOrder === 'asc' ? 'Ascending' : 'Descending'}
            </button>
          </div>
        </div>

        <div className="player-head">
          {sortOptions.map(({key,label}) => (
            <button key={key} data-col={key} onClick={() => handleSort(key)}>{label}{sortIcon(key)}</button>
          ))}
          <span>Segment</span><span>Avg. bill</span><span>Actions</span>
        </div>
        {!customers.length && <div className="player-empty">
          <Users size={28} />
          <h2>{filtered ? 'No matching customers' : 'No customers yet'}</h2>
          {filtered ? <button onClick={reset}>Clear filters</button> : 'Bookings and membership purchases will appear here.'}
        </div>}
        {pagedCustomers.map(customer => {
          const key = getSegment(customer);
          const initials = customer.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
          return (
            <article key={customer.id} className="player-row" data-segment={key} onClick={() => handleViewCustomer(customer)}>
              <div className="player-name">
                <i aria-hidden>{initials}</i>
                <div>
                  <strong>{customer.name}
                    {customer.hasMembership && <BadgeCheck size={15} aria-label={customer.hasActiveSubscription ? 'Active plan' : 'Member'} color={customer.hasActiveSubscription ? '#d8ff3c' : '#b7a3ff'} />}
                  </strong>
                  <small>{customer.phone || customer.email || 'No contact details'}
                    {customer.firstVisit && ` · since ${new Date(customer.firstVisit).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })}`}
                  </small>
                </div>
              </div>
              <span className="player-tier">{key === 'vip' && <Crown size={13} />}{SEGMENT_META[key].label}</span>
              <div><small>Visits</small>{customer.sessions}</div>
              <div className="player-spend"><small>Lifetime</small>{money(customer.totalSpent)}
                <div aria-hidden><i style={{ width: (customer.totalSpent / biggestSpend * 100) + '%' }} /></div>
              </div>
              <div><small>Avg. bill</small>{money(customer.sessions ? Math.round(customer.totalSpent / customer.sessions) : 0)}</div>
              <div className="player-last"><small>Last seen</small>{getLastVisitDisplay(customer.lastVisit)}</div>
              <div className="player-actions" onClick={e => e.stopPropagation()}>
                {customer.phone && <WhatsAppBtn phone={customer.phone} name={customer.name} />}
                <button aria-label={`Open profile for ${customer.name}`} onClick={() => handleViewCustomer(customer)}><ChevronRight size={18} /></button>
              </div>
            </article>
          );
        })}
        {customers.length > PAGE_SIZE && (
          <footer>
            <span>{(safeCurrentPage - 1) * PAGE_SIZE + 1}–{Math.min(safeCurrentPage * PAGE_SIZE, customers.length)} of {customers.length}</span>
            <button onClick={() => setCurrentPage(safeCurrentPage - 1)} disabled={safeCurrentPage === 1}><ChevronLeft size={16} /> Previous</button>
            <button onClick={() => setCurrentPage(safeCurrentPage + 1)} disabled={safeCurrentPage === totalPages}>Next <ChevronRight size={16} /></button>
          </footer>
        )}
      </section>

      <div className="player-insights">
        <section>
          <h2><ChartColumn size={18} /> Revenue by segment</h2>
          {segmentRevenue.map(row => (
            <div key={row.key} className="player-share" data-segment={row.key}>
              <span>{row.label} · {row.people}</span>
              <div><i style={{width: row.share + '%'}} /></div>
              <span>{row.share}%</span><b>{money(row.revenue)}</b>
            </div>
          ))}
        </section>
        {winBack.length > 0 && <section>
          <h2><MessageCircle size={17} /> Reconnect with players</h2>
          {winBack.map(c => (
            <a key={c.id} href={buildWhatsAppUrl(c.phone || '', `Hi ${c.name}, it’s been a while since your last visit. Fancy another game this week?`)}
              target="_blank" rel="noopener noreferrer">
              <strong>{c.name}</strong><span>{getLastVisitDisplay(c.lastVisit)}</span> WhatsApp
            </a>
          ))}
        </section>}
      </div>
      <WhatToFix items={insights} />
    </div>
  );
}
