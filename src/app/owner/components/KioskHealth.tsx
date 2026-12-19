"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, ChevronDown, RefreshCw } from "lucide-react";
import type { HealthReport } from "@/lib/kioskHealth";

type Station = {
  station_name: string;
  display_name?: string;
  online: boolean;
  status: string;
  last_seen_at: string;
  agent_version?: string;
  kiosk_note?: string;
  update_note?: string;
  update_available: boolean;
  reports: HealthReport[];
};
type Fleet = { release: string; pcCount: number; latestAgentVersion?: string; stations: Station[] };
const time = (value: number | string) =>
  new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
function assess(pc: Station, data: Fleet, now: number) {
  const fresh = pc.reports.filter((r) => now - r.checkedAt < 300000);
  const screens = fresh.some((r) => r.screen !== "legacy") ? fresh.filter((r) => r.screen !== "legacy") : fresh;
  const current = screens.length === 2 && screens.every((r) => r.release === data.release);
  const missing = screens.some((r) => r.games.some((g) => !g.cover || g.icon === "missing"));
  const partial = screens.some((r) => r.games.length !== r.total || !r.total);
  const status = !pc.online
    ? "Offline"
    : pc.kiosk_note?.startsWith("old screen")
      ? "Startup issue"
      : !screens.length
        ? "Awaiting report"
        : screens.some((r) => r.release !== data.release)
          ? pc.status === "unlocked"
            ? "After session"
            : "Update pending"
          : !current
            ? "Partial report"
            : missing
              ? "Artwork missing"
              : partial
                ? "Check library"
                : pc.update_available
                  ? "Agent update"
                  : "Up to date";
  return { status, current: current && pc.online, missing };
}

function ArtDetails({ report, now }: { report: HealthReport; now: number }) {
  const { games, screen } = report;
  const icons = { native: "PC icon", store: "Store icon", crop: "Cover crop", missing: "Missing" };
  return (
    <section className="rounded-xl border border-white/10 bg-black/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <strong>
          {screen === "lock" ? "Lock screen" : screen === "menu" ? "Game menu" : "Legacy web view"} ·{" "}
          {report.release.slice(0, 8)}
        </strong>
        <span className="text-white/60">
          {now - report.checkedAt >= 300000 ? "Last known · " : ""}
          {time(report.checkedAt)}
        </span>
      </div>
      <div className="my-3 text-xs text-white/65">
        {games.length} of {report.total} games checked · {games.filter((g) => g.icon === "crop").length} cropped
        icons
      </div>
      <div className="max-h-72 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-white/50">
            <tr>
              <th>Game</th>
              <th>Cover</th>
              <th>Icon</th>
            </tr>
          </thead>
          <tbody>
            {games.map((g, i) => (
              <tr key={i} className="border-t border-white/10">
                <td className="max-w-44 break-words py-2 pr-2">{g.name}</td>
                <td className={g.cover ? "text-lime-300" : "text-orange-300"}>{g.cover ? "Loaded" : "Missing"}</td>
                <td className={g.icon === "missing" ? "text-orange-300" : "text-white/75"}>{icons[g.icon]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function KioskHealth({ cafeId }: { cafeId: string }) {
  const [data, setData] = useState<Fleet | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  const active = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    if (active.current) return;
    const request = new AbortController();
    active.current = request;
    setBusy(true);
    try {
      const r = await fetch("/api/owner/stations/status?health=1&cafeId=" + encodeURIComponent(cafeId), {
        cache: "no-store",
        signal: request.signal,
      });
      if (!r.ok) throw Error();
      const body = await r.json();
      if (!request.signal.aborted) {
        setData(body);
        setNow(Date.now());
        setError(false);
      }
    } catch {
      if (!request.signal.aborted) setError(true);
    } finally {
      if (request === active.current) {
        active.current = null;
        setBusy(false);
      }
    }
  }, [cafeId]);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const poll = setInterval(load, 30000);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
      active.current?.abort();
      active.current = null;
    };
  }, [load]);
  const rows = data?.stations.map((pc) => ({ pc, ...assess(pc, data, now) })) ?? [];
  const unlinked = Math.max(0, (data?.pcCount ?? 0) - rows.length);
  return (
    <section className="space-y-4 text-[#f2f0ea]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="mb-2 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#dafa40]">
            <Activity size={16} />
            BookMyGame · Stations
          </p>
          <h2 className="text-2xl font-bold tracking-tight">Kiosk Health &amp; Artwork Monitoring</h2>
        </div>
        <button
          onClick={load}
          disabled={busy}
          className="flex items-center gap-2 rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10"
        >
          <RefreshCw className={busy ? "animate-spin" : ""} size={15} />
          Refresh
        </button>
      </header>
      {error && (
        <p role="alert" className="text-orange-300">
          Couldn’t refresh station data. Any results below are from the last successful check.
        </p>
      )}
      {!data && !error && <p>Checking PCs…</p>}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ["Online", rows.filter((r) => r.pc.online).length + " / " + (rows.length + unlinked)],
              ["Both screens current", rows.filter((r) => r.current).length],
              ["PCs missing artwork", rows.filter((r) => r.missing && r.pc.online).length],
              [
                "No current report",
                rows.filter((r) => !r.pc.online || !r.pc.reports.some((s) => now - s.checkedAt < 300000)).length +
                  unlinked,
              ],
            ].map(([label, n]) => (
              <div key={label} className="rounded-xl border border-white/10 bg-white/[.035] p-4">
                <div className="text-xs text-white/60">{label}</div>
                <strong className="mt-1 block text-2xl tabular-nums">{n}</strong>
              </div>
            ))}
          </div>
          <p className="text-xs leading-5 text-white/65">
            Web {data.release.slice(0, 8)} · Windows {data.latestAgentVersion ?? "unknown"} · Checked {time(now)}.
            Web updates wait for 60 seconds of idle lock time. Windows updates install on normal startup.
          </p>
          {unlinked > 0 && (
            <p className="rounded-lg bg-orange-400/10 p-3 text-sm text-orange-200">
              {unlinked} configured PC(s) have no linked station record. Check enrollment in PC Lock.
            </p>
          )}
          {!rows.length && <p>No stations have reported yet.</p>}
          {rows.map(({ pc, status }) => {
            const report = pc.reports.slice().sort((a, b) => b.checkedAt - a.checkedAt)[0];
            return (
              <details key={pc.station_name} className="group rounded-xl border border-white/10 bg-white/[.025]">
                <summary className="grid cursor-pointer list-none grid-cols-2 items-center gap-3 p-4 text-sm md:grid-cols-[1fr_1fr_1fr_1fr_auto]">
                  <strong className="flex items-center gap-2">
                    <span
                      className={pc.online ? "size-2 rounded-full bg-lime-300" : "size-2 rounded-full bg-white/30"}
                    />
                    {pc.display_name || pc.station_name.toUpperCase()}
                  </strong>
                  <span className={status === "Up to date" ? "text-lime-300" : "text-orange-200"}>{status}</span>
                  <span className="text-white/65">
                    {pc.online ? (pc.status === "locked" ? "Locked" : "In session") : time(pc.last_seen_at)} · v
                    {pc.agent_version ?? "?"}
                  </span>
                  <span>
                    {report
                      ? (pc.online && now - report.checkedAt < 300000 ? "" : "Last · ") +
                        report.games.filter((g) => g.cover).length +
                        "/" +
                        report.total +
                        " covers"
                      : "Unverified"}
                  </span>
                  <ChevronDown size={16} className="group-open:rotate-180" />
                </summary>
                <div className="space-y-3 border-t border-white/10 p-4 text-sm">
                  <p>
                    {pc.station_name.toUpperCase()} · Last heartbeat {time(pc.last_seen_at)} ·{" "}
                    {pc.kiosk_note || "No browser status"}
                  </p>
                  {pc.update_note && <p className="text-white/65">{pc.update_note}</p>}
                  {pc.update_available && (
                    <p className="text-orange-200">
                      Windows update available. Allow the next normal startup to install it.
                    </p>
                  )}
                  {!report && (
                    <p className="text-white/65">
                      Waiting for the monitoring release to load. Older kiosks need one normal launch while idle.
                    </p>
                  )}
                  <div className="grid gap-3 lg:grid-cols-2">
                    {pc.reports.map((r) => (
                      <ArtDetails key={r.screen} report={r} now={now} />
                    ))}
                  </div>
                </div>
              </details>
            );
          })}
          <p className="text-xs leading-5 text-white/50">
            Each kiosk tests image decoding locally. A cover crop is a fallback icon. Reports older than five
            minutes are historical. Review missing titles under Games.
          </p>
        </>
      )}
    </section>
  );
}
