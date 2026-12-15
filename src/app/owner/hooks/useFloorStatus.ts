'use client';

import { useEffect, useState } from 'react';
import { summariseFloor, type FloorPc, type FloorSummary } from '@/lib/floorStatus';

const POLL_MS = 20_000;

type Snapshot = { pcs: FloorPc[]; summary: FloorSummary; loaded: boolean };

const EMPTY: Snapshot = { pcs: [], summary: summariseFloor([]), loaded: false };

/**
 * One poll of the café's PCs shared by everything on screen that shows them
 * (the top bar's live pill, the home page's floor card, the Stations page), so
 * three widgets cost one request every 20 seconds rather than three.
 */
const shared = new Map<
  string,
  { snapshot: Snapshot; listeners: Set<(s: Snapshot) => void>; timer: ReturnType<typeof setInterval> | null }
>();

async function poll(cafeId: string) {
  const entry = shared.get(cafeId);
  if (!entry) return;
  try {
    const res = await fetch(`/api/owner/stations/status?cafeId=${encodeURIComponent(cafeId)}`, {
      credentials: 'include',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return;
    const pcs: FloorPc[] = Array.isArray(data.stations) ? data.stations : [];
    entry.snapshot = { pcs, summary: summariseFloor(pcs), loaded: true };
    entry.listeners.forEach((listener) => listener(entry.snapshot));
  } catch {
    // Offline for a moment: keep showing the last good picture.
  }
}

export function useFloorStatus(cafeId?: string | null): Snapshot {
  const [snapshot, setSnapshot] = useState<Snapshot>(() => (cafeId && shared.get(cafeId)?.snapshot) || EMPTY);

  useEffect(() => {
    if (!cafeId) return;
    let entry = shared.get(cafeId);
    if (!entry) {
      entry = { snapshot: EMPTY, listeners: new Set(), timer: null };
      shared.set(cafeId, entry);
    }
    entry.listeners.add(setSnapshot);
    if (!entry.timer) {
      void poll(cafeId);
      entry.timer = setInterval(() => void poll(cafeId), POLL_MS);
    }
    const current = entry;
    return () => {
      current.listeners.delete(setSnapshot);
      if (current.listeners.size === 0 && current.timer) {
        clearInterval(current.timer);
        current.timer = null;
      }
    };
  }, [cafeId]);

  return snapshot;
}
