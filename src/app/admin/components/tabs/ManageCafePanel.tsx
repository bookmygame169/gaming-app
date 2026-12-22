"use client";

import { useState } from "react";
import { ExternalLink, Gamepad2 } from "lucide-react";
import { useAdminDashboard } from "../../context/AdminDashboardContext";
import { useCafeInfo } from "../../hooks/useCafeInfo";
import type { CafeRow } from "../../types";
import { Pill } from "../FormHelpers";
import { CafeInfoPanel } from "./manageCafe/CafeInfoPanel";
import { CafeStationsPanel } from "./manageCafe/CafeStationsPanel";
import { CafeBookingsPanel } from "./manageCafe/CafeBookingsPanel";
import { CafeMembershipsPanel } from "./manageCafe/CafeMembershipsPanel";
import { CafeCouponsPanel } from "./manageCafe/CafeCouponsPanel";

const SECTIONS = ['info', 'stations', 'bookings', 'memberships', 'coupons'] as const;

/** One café opened from the list: its details, stations, bookings, plans and coupons. */
export function ManageCafePanel({ cafe, onBack, onDelete }: {
  cafe: CafeRow;
  onBack: () => void;
  onDelete: () => void;
}) {
  const { router } = useAdminDashboard();
  const [section, setSection] = useState<(typeof SECTIONS)[number]>('info');
  // Held here, not in its panel, so a half-typed form survives a look at another section.
  const info = useCafeInfo(cafe);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <button onClick={onBack} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-400 bg-white/[0.06] hover:bg-white/[0.08] transition-colors">
          ← Back to Cafés
        </button>
        <div>
          <h2 className="text-base font-bold text-white">{cafe.name}</h2>
          <p className="text-xs text-slate-500">{cafe.address}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {cafe.is_active ? <Pill color="green">Active</Pill> : <Pill color="red">Inactive</Pill>}
          <button onClick={() => router.push(`/cafes/${cafe.slug}`)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-500/15 text-blue-400 hover:bg-blue-500/25 transition-colors">
            <ExternalLink size={11} />View Live Page
          </button>
          <button
            onClick={() => window.open('/owner', '_blank')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-violet-500/15 text-violet-400 hover:bg-violet-500/25 transition-colors"
            title="Open owner dashboard (owner must be logged in)"
          >
            <Gamepad2 size={11} />Owner Dashboard
          </button>
        </div>
      </div>

      <div className="flex gap-1 p-1 rounded-2xl bg-[#0d0d14] border border-white/[0.08] w-fit">
        {SECTIONS.map(name => (
          <button
            key={name}
            onClick={() => setSection(name)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold capitalize transition-colors ${section === name ? 'bg-blue-500 text-white' : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'}`}
          >
            {name}
          </button>
        ))}
      </div>

      {section === 'info' && <CafeInfoPanel cafe={cafe} info={info} onDelete={onDelete} />}
      {section === 'stations' && <CafeStationsPanel cafe={cafe} />}
      {section === 'bookings' && <CafeBookingsPanel cafe={cafe} />}
      {section === 'memberships' && <CafeMembershipsPanel cafeId={cafe.id} />}
      {section === 'coupons' && <CafeCouponsPanel cafeId={cafe.id} />}
    </div>
  );
}
