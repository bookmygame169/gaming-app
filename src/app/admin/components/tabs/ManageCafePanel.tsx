"use client";

import { ExternalLink, Gamepad2 } from "lucide-react";
import { useAdminDashboard } from "../../context/AdminDashboardContext";
import { CafeInfoPanel } from "./manageCafe/CafeInfoPanel";
import { CafeStationsPanel } from "./manageCafe/CafeStationsPanel";
import { CafeBookingsPanel } from "./manageCafe/CafeBookingsPanel";
import { CafeMembershipsPanel } from "./manageCafe/CafeMembershipsPanel";
import { CafeCouponsPanel } from "./manageCafe/CafeCouponsPanel";

/** One café opened from the list: its details, stations, bookings, plans and coupons. */
export function ManageCafePanel() {
  const { cafeBookings, cafeCoupons, cafeManageSubTab, cafeMembershipPlans, cafes, loadCafeBookings, loadCafeCoupons, loadCafeMemberships, loadStationPricing, managedCafeId, router, setCafeManageSubTab, setManagedCafeId, setStationPriceForm, setStationPricing } = useAdminDashboard();
  const mc = cafes.find(c => c.id === managedCafeId);
  if (!mc || !managedCafeId) return null;
  const STATION_TYPES = [
    { id: 'ps5', label: 'PS5', key: 'ps5_count' },
    { id: 'ps4', label: 'PS4', key: 'ps4_count' },
    { id: 'xbox', label: 'Xbox', key: 'xbox_count' },
    { id: 'pc', label: 'PC', key: 'pc_count' },
    { id: 'vr', label: 'VR', key: 'vr_count' },
    { id: 'pool', label: 'Pool', key: 'pool_count' },
    { id: 'snooker', label: 'Snooker', key: 'snooker_count' },
    { id: 'arcade', label: 'Arcade', key: 'arcade_count' },
    { id: 'steering', label: 'Steering Wheel', key: 'steering_wheel_count' },
    { id: 'racing_sim', label: 'Racing Sim', key: 'racing_sim_count' },
  ];
  return (
    <div className="space-y-4">
      {/* Back + header */}
      <div className="flex items-center gap-4">
        <button onClick={() => setManagedCafeId(null)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-400 bg-white/[0.06] hover:bg-white/[0.08] transition-colors">
          ← Back to Cafés
        </button>
        <div>
          <h2 className="text-base font-bold text-white">{mc.name}</h2>
          <p className="text-xs text-slate-500">{mc.address}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {mc.is_active
            ? <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400">Active</span>
            : <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-500/15 text-red-400">Inactive</span>}
          <button onClick={() => router.push(`/cafes/${mc.slug}`)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-500/15 text-blue-400 hover:bg-blue-500/25 transition-colors">
            <ExternalLink size={11} />View Live Page
          </button>
          <button
            onClick={() => window.open(`/owner`, '_blank')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-violet-500/15 text-violet-400 hover:bg-violet-500/25 transition-colors"
            title="Open owner dashboard (owner must be logged in)"
          >
            <Gamepad2 size={11} />Owner Dashboard
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex gap-1 p-1 rounded-2xl bg-[#0d0d14] border border-white/[0.08] w-fit">
        {(['info', 'stations', 'bookings', 'memberships', 'coupons'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => {
              setCafeManageSubTab(tab);
              if (tab === 'memberships' && cafeMembershipPlans.length === 0) loadCafeMemberships(managedCafeId);
              if (tab === 'coupons' && cafeCoupons.length === 0) loadCafeCoupons(managedCafeId);
              if (tab === 'bookings' && cafeBookings.length === 0) loadCafeBookings(managedCafeId);
              if (tab === 'stations') { setStationPricing({}); setStationPriceForm({}); loadStationPricing(managedCafeId); }
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold capitalize transition-colors ${cafeManageSubTab === tab ? 'bg-blue-500 text-white' : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'}`}
          >
            {tab === 'info' ? 'Info' : tab === 'stations' ? 'Stations' : tab === 'memberships' ? 'Memberships' : tab === 'coupons' ? 'Coupons' : 'Bookings'}
          </button>
        ))}
      </div>

      {/* ── INFO SUB-TAB ── */}
      {cafeManageSubTab === 'info' && <CafeInfoPanel mc={mc} />}

      {/* ── STATIONS SUB-TAB ── */}
      {cafeManageSubTab === 'stations' && <CafeStationsPanel managedCafeId={managedCafeId} STATION_TYPES={STATION_TYPES} mc={mc} />}

      {/* ── BOOKINGS SUB-TAB ── */}
      {cafeManageSubTab === 'bookings' && <CafeBookingsPanel managedCafeId={managedCafeId} mc={mc} />}

      {/* ── MEMBERSHIPS SUB-TAB ── */}
      {cafeManageSubTab === 'memberships' && <CafeMembershipsPanel managedCafeId={managedCafeId} />}

      {/* ── COUPONS SUB-TAB ── */}
      {cafeManageSubTab === 'coupons' && <CafeCouponsPanel managedCafeId={managedCafeId} />}
    </div>
  );
}
