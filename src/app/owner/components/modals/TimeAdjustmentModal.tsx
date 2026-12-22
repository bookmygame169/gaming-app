"use client";

import { formatDurationLabel } from "../../utils";
import type { TimeAdjustmentTarget } from "../../utils/dashboardHelpers";
import { ChevronRight, Clock3, Loader2, X } from "lucide-react";
import { priceAfterTimeChange } from "../../utils/timeAdjustPricing";
import { getAssignedStations } from "@/lib/ownerStationAssignments";
import { useOwnerDashboard } from "../../context/OwnerDashboardContext";

/** Adds or removes time on a running session, showing the new price first. */
export function TimeAdjustmentModal() {
  const { handleSaveTimeAdjustment, savingTimeAdjustment, setTimeAdjustment, timeAdjustment } = useOwnerDashboard();
  if (!timeAdjustment) return null;

  const diffMinutes = timeAdjustment.nextDuration - timeAdjustment.currentDuration;
  const hasChange = diffMinutes !== 0;
  const diffLabel = !hasChange
    ? 'No change yet'
    : `${diffMinutes > 0 ? 'Extends by' : 'Reduces by'} ${formatDurationLabel(Math.abs(diffMinutes), { long: true })}`;
  const diffTone = diffMinutes > 0 ? 'text-[#d8ff3c]' : diffMinutes < 0 ? 'text-[#ff5c2b]' : 'text-[#f2f0ea]/50';
  const adjustDuration = (delta: number) => {
    setTimeAdjustment((prev: TimeAdjustmentTarget | null) => prev ? {
      ...prev,
      nextDuration: Math.max(30, prev.nextDuration + delta),
    } : prev);
  };

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#0b0b0c]/90 backdrop-blur-sm p-4"
      onClick={() => {
        if (!savingTimeAdjustment) setTimeAdjustment(null);
      }}
    >
      <div
        className="w-full max-w-sm overflow-hidden border border-[#f2f0ea]/10 bg-[#111113]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#f2f0ea]/10 px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center bg-[#d8ff3c]/15 text-[#d8ff3c]">
                <Clock3 size={17} />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#f2f0ea]">Add or remove time</h2>
                <p className="truncate text-xs text-[#f2f0ea]/40">
                  {timeAdjustment.stationName} · {timeAdjustment.customerName}
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={savingTimeAdjustment}
            onClick={() => setTimeAdjustment(null)}
            className="flex h-9 w-9 shrink-0 items-center justify-center bg-[#f2f0ea]/[0.06] text-[#f2f0ea]/50 transition hover:bg-white/[0.1] hover:text-[#f2f0ea] disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Close time adjustment"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="border border-[#f2f0ea]/10 bg-white/[0.035] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#f2f0ea]/40">Current</p>
                <p className="mt-1 text-sm font-semibold text-[#f2f0ea]/70">
                  {formatDurationLabel(timeAdjustment.currentDuration, { long: true })}
                </p>
              </div>
              <ChevronRight size={18} className="text-[#f2f0ea]/30" />
              <div className="text-right">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#d8ff3c]/70">New</p>
                <p className="mt-1 text-2xl font-black tracking-tight text-[#d8ff3c]">
                  {formatDurationLabel(timeAdjustment.nextDuration, { long: true })}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {[
              { label: '-1h', delta: -60, tone: 'remove' },
              { label: '-30m', delta: -30, tone: 'remove' },
              { label: '+30m', delta: 30, tone: 'add' },
              { label: '+1h', delta: 60, tone: 'add' },
            ].map((option) => (
              <button
                key={option.label}
                type="button"
                disabled={savingTimeAdjustment || (option.delta < 0 && timeAdjustment.nextDuration <= 30)}
                onClick={() => adjustDuration(option.delta)}
                className={`flex h-12 items-center justify-center  border text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-35 ${
                  option.tone === 'add'
                    ? 'border-[#d8ff3c]/25 bg-[#d8ff3c]/10 text-[#d8ff3c] hover:border-[#d8ff3c]/50 hover:bg-[#d8ff3c]/18'
                    : 'border-[#ff5c2b]/25 bg-[#ff5c2b]/10 text-[#ff5c2b] hover:border-[#ff5c2b]/50 hover:bg-[#ff5c2b]/18'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between border border-[#f2f0ea]/10 bg-white/[0.035] px-4 py-3">
            <span className="text-sm text-[#f2f0ea]/40">Change</span>
            <span className={`text-sm font-bold ${diffTone}`}>{diffLabel}</span>
          </div>

          {/* What the session will cost after Save, so a price change is
              never a surprise at checkout. */}
          {hasChange && (() => {
            const booking = timeAdjustment.booking;
            const items = (booking.booking_items || []).filter((item) => (
              timeAdjustment.bookingItemId ? item.id === timeAdjustment.bookingItemId : true
            ));
            const before = items.reduce((sum, item) => sum + (Number(item.price) || 0), 0);
            let after: number | null = null;
            let problem: string | null = null;
            if (timeAdjustment.pricing) {
              try {
                after = items.reduce((sum, item) => sum + priceAfterTimeChange(
                  item,
                  timeAdjustment.nextDuration - timeAdjustment.currentDuration,
                  timeAdjustment.pricing!,
                  getAssignedStations(item).length === 1 ? getAssignedStations(item)[0] : undefined
                ), 0);
              } catch (err) {
                problem = err instanceof Error ? err.message : 'No price set for this machine.';
              }
            }
            return (
              <div className="flex items-center justify-between border border-[#f2f0ea]/10 bg-white/[0.035] px-4 py-3">
                <span className="text-sm text-[#f2f0ea]/40">Price</span>
                <span className="text-right text-sm font-bold text-[#f2f0ea]">
                  {problem ? (
                    <span className="text-[#ff5c2b]">{problem}</span>
                  ) : after === null ? (
                    <span className="text-[#f2f0ea]/40">Working it out…</span>
                  ) : (
                    <>₹{before.toLocaleString('en-IN')} → <span className="text-[#d8ff3c]">₹{after.toLocaleString('en-IN')}</span></>
                  )}
                </span>
              </div>
            );
          })()}
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-[#f2f0ea]/10 bg-white/[0.025] px-5 py-4">
          <button
            type="button"
            disabled={savingTimeAdjustment}
            onClick={() => setTimeAdjustment(null)}
            className="h-11 border border-white/[0.1] bg-[#f2f0ea]/[0.04] px-4 text-sm font-semibold text-[#f2f0ea]/70 transition hover:border-white/[0.18] hover:text-[#f2f0ea] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={savingTimeAdjustment || !hasChange}
            onClick={handleSaveTimeAdjustment}
            className="flex h-11 items-center justify-center gap-2 bg-[#d8ff3c] px-4 text-sm font-black text-[#0b0b0c] transition hover:bg-[#d8ff3c] disabled:cursor-not-allowed disabled:bg-[#f2f0ea]/[0.14] disabled:text-[#f2f0ea]/50 disabled:shadow-none"
          >
            {savingTimeAdjustment ? (
              <Loader2 size={16} className="animate-spin" />
            ) : hasChange ? (
              <Clock3 size={16} />
            ) : null}
            {savingTimeAdjustment ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
