/**
 * The messages between the kiosk page and the lock agent that hosts it.
 *
 * The page runs inside a WebView2 control in PcLockAgent (WebKiosk.cs). The
 * agent stays in charge of everything that matters - whether the PC is locked,
 * the countdown, launching games, the keyboard lock - and tells the page what
 * to draw. The page asks the agent to act; it never decides anything itself.
 *
 * Change a message here and change WebKiosk.cs with it.
 */

export type KioskGame = {
  id: string;
  name: string;
  /** "game", "app" or "launcher". */
  category: string;
  /** Times started on this PC, for "Popular on this PC". */
  plays: number;
  /** The Steam app id, from agents new enough to send it. */
  steamAppId?: string | null;
};

/**
 * The pictures, keyed by game name, as data: URLs. Sent apart from the state
 * because they are large: once when the page loads, again if the menu changes.
 */
export type KioskMedia = {
  type: "media";
  icons: Record<string, string>;
  /** Steam's tall covers, for games that have one cached on the PC. */
  covers: Record<string, string>;
  repairs?: Record<string,string>;
};

export type KioskPrice = { label: string; price: string };

/** Sent once after the page says it is ready, and again if the agent is re-enrolled. */
export type KioskHello = {
  type: "hello";
  cafeId: string;
  stationName: string;
  /** This station's own token, for /api/stations/kiosk-state. Kept in memory only. */
  token: string;
  agentVersion: string;
  screen?: "lock" | "menu";
  webEndConfirmation?: boolean;
};

/** Sent whenever anything on screen should change, and every few seconds during a session. */
export type KioskHostState = {
  type: "state";
  /** Changes for a new player even when there is no intervening lock. */
  sessionGeneration?: number;
  locked: boolean;
  /** Whether the agent can reach the broker, so commands will arrive. */
  connected: boolean;
  /** Seconds of paid time left; null when locked. */
  secondsLeft: number | null;
  /** Seconds since this session started; null when locked. */
  secondsPlayed: number | null;
  /** An unlimited plan: the deadline is a backstop, not time being spent. */
  openEnded: boolean;
  /** A guest session: no end, the clock counts up and they pay when they leave. */
  payLater: boolean;
  /** The address the lock screen's QR should point at; null while there is none. */
  scanUrl: string | null;
  /** Whether "Pay on this PC" is offered. */
  canPayHere: boolean;
  games: KioskGame[];
  prices: KioskPrice[];
  /** The game being played, if any. */
  runningGame: string | null;
  /** What the customer has open, for the taskbar; null from agents that do not send it. */
  windows: KioskWindow[] | null;
};

/** One open window on the PC. The id is handed back to switch to it or close it. */
export type KioskWindow = { id: string; title: string; process: string; game: boolean };

/** The PC's own settings, sent when the page asks and after every change. */
export type KioskSettings = {
  type: "settings";
  outputs: { id: string; name: string; isDefault: boolean }[];
  /** 0-100, or null when the PC has no sound output. */
  volume: number | null;
  muted: boolean;
  /** Windows mouse speed, 1-20 (10 is Windows' default). */
  mouseSpeed: number | null;
  /** Windows' "Enhance pointer precision" (mouse acceleration). */
  pointerPrecision: boolean | null;
  /** The default microphone, 0-100, or null when there is none. */
  micVolume: number | null;
  micMuted: boolean;
  /** Screen brightness 50-100 and night light 0-100; null when the screen will not take them. */
  brightness: number | null;
  nightLight: number | null;
  /** Left-handed: primary and secondary buttons swapped. */
  swapButtons: boolean;
  /** Windows' double-click time, 200-900 ms (lower is faster). */
  doubleClickMs: number | null;
  /** Lines one wheel notch scrolls, 1-20. */
  scrollLines: number | null;
};

export type HostMessage = { type: "launchError"; message: string } | KioskHello | KioskHostState | KioskMedia | KioskSettings;

export type PageMessage =
  | { type: "ready" }
  | { type: "refreshKiosk" }
  | { type: "launch"; id: string }
  | { type: "payNow" }
  | { type: "addTime" }
  | { type: "endSession"; flag: false }
  | { type: "endSessionConfirmed"; value: number }
  | { type: "restart" }
  | { type: "shutDown" }
  | { type: "returnToGame" }
  | { type: "switchWindow"; id: string }
  | { type: "closeWindow"; id: string }
  | { type: "getSettings" }
  | { type: "setOutput"; id: string }
  | { type: "setVolume"; value: number }
  | { type: "setMute"; flag: boolean }
  | { type: "setMouseSpeed"; value: number }
  | { type: "setPointerPrecision"; flag: boolean }
  | { type: "setMicVolume"; value: number }
  | { type: "setMicMute"; flag: boolean }
  | { type: "setBrightness"; value: number }
  | { type: "setNightLight"; value: number }
  | { type: "setSwapButtons"; flag: boolean }
  | { type: "setDoubleClick"; value: number }
  | { type: "setScrollLines"; value: number };

type WebViewBridge = {
  postMessage(message: unknown): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
  removeEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
};

/** The WebView2 bridge, or null in an ordinary browser. */
export function getHostBridge(): WebViewBridge | null {
  if (typeof window === "undefined") return null;
  const chrome = (window as unknown as { chrome?: { webview?: WebViewBridge } }).chrome;
  return chrome?.webview ?? null;
}

export function sendToHost(message: PageMessage): boolean {
  const bridge = getHostBridge();
  if (!bridge) return false;
  bridge.postMessage(message);
  return true;
}

/** Hears the agent's messages, already checked. Returns how to stop listening. */
export function onHostMessage(listener: (message: HostMessage) => void): () => void {
  const bridge = getHostBridge();
  if (!bridge) return () => {};
  const receive = (event: { data: unknown }) => {
    const message = parseHostMessage(event.data);
    if (message) listener(message);
  };
  bridge.addEventListener("message", receive);
  return () => bridge.removeEventListener("message", receive);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Checks a message from the agent and fills in safe defaults.
 *
 * Only ever reached through window.chrome.webview, which nothing but the
 * hosting agent can post to - but a newer or older agent may send more or less
 * than this page expects, and the screen must not break over it.
 */
export function parseHostMessage(raw: unknown): HostMessage | null {
  const value = typeof raw === "string" ? safeJson(raw) : raw;
  if (!value || typeof value !== "object") return null;
  const message = value as Record<string, unknown>;

  if (message.type === "launchError") {
    if (!isString(message.message) || !message.message.trim()) return null;
    return { type: "launchError", message: message.message.trim().slice(0, 240) };
  }

  if (message.type === "hello") {
    if (!isString(message.cafeId) || !isString(message.stationName) || !isString(message.token)) {
      return null;
    }
    return {
      type: "hello",
      cafeId: message.cafeId,
      stationName: message.stationName,
      token: message.token,
      webEndConfirmation: message.webEndConfirmation === true,
      screen: message.screen === "lock" || message.screen === "menu" ? message.screen : undefined,
      agentVersion: isString(message.agentVersion) ? message.agentVersion : "",
    };
  }

  if (message.type === "state") {
    const games = Array.isArray(message.games) ? message.games : [];
    const prices = Array.isArray(message.prices) ? message.prices : [];
    return {
      type: "state",
      sessionGeneration: numberOrNull(message.sessionGeneration) ?? 0,
      locked: message.locked !== false,
      connected: message.connected === true,
      secondsLeft: numberOrNull(message.secondsLeft),
      secondsPlayed: numberOrNull(message.secondsPlayed),
      openEnded: message.openEnded === true,
      payLater: message.payLater === true,
      scanUrl: isString(message.scanUrl) && /^https:\/\//.test(message.scanUrl) ? message.scanUrl : null,
      canPayHere: message.canPayHere !== false,
      runningGame: isString(message.runningGame) ? message.runningGame : null,
      windows: Array.isArray(message.windows)
        ? message.windows
            .filter((w): w is Record<string, unknown> => !!w && typeof w === "object")
            .filter((w) => isString(w.id) && /^\d{1,20}$/.test(w.id) && isString(w.title))
            .slice(0, 12)
            .map((w) => ({
              id: w.id as string,
              title: (w.title as string).slice(0, 120),
              process: isString(w.process) ? w.process : "",
              game: w.game === true,
            }))
        : null,
      games: games
        .filter((g): g is Record<string, unknown> => !!g && typeof g === "object")
        .filter((g) => isString(g.id) && isString(g.name))
        .map((g) => ({
          id: g.id as string,
          name: g.name as string,
          category: isString(g.category) ? g.category : "game",
          plays: Math.max(0, Math.floor(numberOrNull(g.plays) ?? 0)),
          // Dropped here before, so the Steam cover by id never reached a tile.
          steamAppId: isString(g.steamAppId) && /^\d{1,10}$/.test(g.steamAppId) ? g.steamAppId : null,
        })),
      prices: prices
        .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
        .filter((p) => isString(p.label) && isString(p.price))
        .map((p) => ({ label: p.label as string, price: p.price as string })),
    };
  }

  if (message.type === "settings") {
    const outputs = Array.isArray(message.outputs) ? message.outputs : [];
    const volume = numberOrNull(message.volume);
    const speed = numberOrNull(message.mouseSpeed);
    const inRange = (value: unknown, min: number, max: number) => {
      const n = numberOrNull(value);
      return n === null ? null : Math.min(max, Math.max(min, Math.round(n)));
    };
    return {
      type: "settings",
      outputs: outputs
        .filter((o): o is Record<string, unknown> => !!o && typeof o === "object")
        .filter((o) => isString(o.id) && isString(o.name))
        .map((o) => ({ id: o.id as string, name: o.name as string, isDefault: o.isDefault === true })),
      volume: volume === null ? null : Math.min(100, Math.max(0, Math.round(volume))),
      muted: message.muted === true,
      mouseSpeed: speed === null ? null : Math.min(20, Math.max(1, Math.round(speed))),
      pointerPrecision: typeof message.pointerPrecision === "boolean" ? message.pointerPrecision : null,
      micVolume: inRange(message.micVolume, 0, 100),
      micMuted: message.micMuted === true,
      brightness: inRange(message.brightness, 50, 100),
      nightLight: inRange(message.nightLight, 0, 100),
      swapButtons: message.swapButtons === true,
      doubleClickMs: inRange(message.doubleClickMs, 200, 900),
      scrollLines: inRange(message.scrollLines, 1, 20),
    };
  }

  if (message.type === "media") {
    return {
      type: "media",
      icons: pictureMap(message.icons),
      covers: pictureMap(message.covers),
    };
  }

  return null;
}

/** Only data:image addresses, so a picture can never make the page fetch anything. */
function pictureMap(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!value || typeof value !== "object") return out;
  for (const [name, url] of Object.entries(value as Record<string, unknown>)) {
    if (isString(url) && /^data:image\/(png|jpeg|webp);base64,/.test(url)) out[name] = url;
  }
  return out;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** 3725 → "1:02:05", 125 → "02:05". */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// Agents from 1.1.136 onward manage launch focus natively.
export function legacyFocusDelay(version: string, requested: string, running: string | null, elapsed: number) {
  const match = /^1\.1\.(\d+)$/.exec(version);
  if (!match || +match[1] < 128 || +match[1] >= 136 || requested !== running || elapsed >= 20000) return null;
  return Math.max(0, 4000 - elapsed);
}
