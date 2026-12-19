import { useEffect, useRef } from "react";
import { sendToHost, type KioskHello, type KioskHostState, type KioskMedia } from "@/lib/kioskBridge";
import { buildTiles } from "@/lib/kioskLibrary";
import { canRefresh, release, type ArtCheck } from "@/lib/kioskHealth";
import type { KioskState } from "@/lib/kioskState";

async function decodes(url: string, signal: AbortSignal) {
  const img = new Image();
  img.fetchPriority = "low";
  const cancel = () => img.removeAttribute("src");
  const timer = setTimeout(cancel, 12000);
  signal.addEventListener("abort", cancel, { once: true });
  try {
    img.src = url;
    await img.decode();
    return img.naturalWidth > 0 ? img.naturalWidth / img.naturalHeight : 0;
  } catch {
    return 0;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}

async function inspect(tile: ReturnType<typeof buildTiles>[number], signal: AbortSignal): Promise<ArtCheck> {
  let cover = false;
  for (const url of tile.covers ?? []) {
    if (signal.aborted) break;
    if (await decodes(url, signal)) {
      cover = true;
      break;
    }
  }
  const icon = tile.icon && !signal.aborted && (await decodes(tile.icon, signal));
  return {
    steamAppId: tile.covers?.find(url=>url.startsWith("/api/kiosk/cover?appId="))?.split("=")[1],
    name: tile.name.slice(0, 120),
    cover,
    icon: icon
      ? tile.icon?.startsWith("data:")
        ? "native"
        : Math.abs(icon - 1) < 0.05
          ? "store"
          : "crop"
      : cover
        ? "crop"
        : "missing",
  };
}

export function useKioskHealth(
  hello: KioskHello | null,
  host: KioskHostState | null,
  hostAt: number,
  kiosk: KioskState | null,
  media: KioskMedia | null,
) {
  const snapshot = useRef({ host, hostAt, kiosk, media, serverAt: 0 });
  useEffect(() => {
    const prev = snapshot.current;
    snapshot.current = { host, hostAt, kiosk, media, serverAt: kiosk !== prev.kiosk ? Date.now() : prev.serverAt };
  }, [host, hostAt, kiosk, media]);
  useEffect(() => {
    if (!hello) return;
    const { stationName, cafeId, token, screen } = hello;
    let idleSince = Date.now();
    const touch = () => {
      idleSince = Date.now();
    };
    const events = ["pointerdown", "keydown", "wheel", "pointermove"];
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const tick = () => {
      const { host: h, hostAt, kiosk: k, serverAt } = snapshot.current;
      const now = Date.now();
      const idle =
        !!h &&
        h.connected &&
        h.locked &&
        !h.runningGame &&
        !h.openEnded &&
        !h.payLater &&
        h.secondsLeft === null &&
        !document.querySelector('[role="dialog"], dialog[open]');
      if (!idle || !k?.idle || now - hostAt >= 12000 || now - serverAt >= 40000) idleSince = now;
      if (!k?.release || k.release === release) return;
      const key = "bmg-refresh-" + k.release;
      if (
        !canRefresh({
          current: release,
          target: k.release,
          idle,
          serverIdle: k.idle === true,
          idleMs: now - idleSince,
          hostAge: now - hostAt,
          serverAge: now - serverAt,
          sinceAttempt: now - Number(sessionStorage.getItem(key) ?? 0),
        })
      )
        return;
      sessionStorage.setItem(key, String(now));
      // Updated agents check again on the Windows UI thread, including native payments.
      if (screen) sendToHost({ type: "refreshKiosk" });
      else window.location.reload();
    };
    const timer = setInterval(tick, 2000);
    const controller = new AbortController();
    const { signal } = controller;
    let checking = false;
    let previous = "";
    let lastCheck = 0;
    const scan = async () => {
      const { host: h, kiosk: k, media, hostAt } = snapshot.current;
      if (checking || !h || !k || Date.now() - hostAt > 15000) return;
      const signature = JSON.stringify([
        h.games.map((g) => [g.name, g.steamAppId, g.category]),
        k.covers,
        Object.keys(media?.icons ?? {}),
        Object.keys(media?.covers ?? {}),
        Object.keys(media?.repairs ?? {}),
      ]);
      if (previous === signature && Date.now() - lastCheck < 120000) return;
      checking = true;
      try {
        const tiles = buildTiles(h.games, media, k.covers).filter((t) => !t.isApp);
        const games: ArtCheck[] = [];
        const queue = tiles.slice(0, 300);
        async function worker() {
          while (!signal.aborted) {
            const tile = queue.shift();
            if (!tile) break;
            games.push(await inspect(tile, signal));
          }
        }
        await Promise.all([worker(), worker()]);
        if (signal.aborted || Date.now() - snapshot.current.hostAt > 15000) return;
        games.sort((a, b) => a.name.localeCompare(b.name));
        const res = await fetch("/api/stations/kiosk-health", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
          signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
          body: JSON.stringify({
            stationName,
            cafeId,
            report: { screen: screen ?? "legacy", release, total: tiles.length, games },
          }),
        });
        if (res.ok) {
          previous = signature;
          lastCheck = Date.now();
        }
      } catch {
        /* Retry on the next tick, independently of the session and update checks. */
      } finally {
        checking = false;
      }
    };
    const first = setTimeout(scan, 5000);
    const heartbeat = setInterval(scan, 30000);
    return () => {
      controller.abort();
      clearTimeout(first);
      clearInterval(heartbeat);
      clearInterval(timer);
      events.forEach((e) => window.removeEventListener(e, touch));
    };
  }, [hello]);
}
