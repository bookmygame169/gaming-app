"use client";

import { useEffect, useState } from "react";
import {
  AppWindow,
  Clock,
  Gamepad2,
  Globe,
  LayoutGrid,
  Library,
  MessageSquare,
  Music,
  Plus,
  ShoppingBag,
  Tv,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type { KioskWindow } from "@/lib/kioskBridge";
import { tileForWindow, type LibraryTile } from "@/lib/kioskLibrary";

const clockTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true,
});
const clockDate = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short",
});

type Tab = "home" | "library" | "shop" | "settings";

/**
 * The station's taskbar, along the bottom of every session screen.
 *
 * Windows' own taskbar stays hidden during a session (its Start menu and File
 * Explorer are ways out of the lock), so this is the customer's: shortcuts on
 * the left, what they have open in the middle, and the time on the right.
 * It lists only windows the agent sends, which are the ones this session
 * opened, and can only switch to or close those.
 */
export function Taskbar({
  tab,
  setTab,
  windows,
  runningGame,
  tiles,
  connected,
  timeLeft,
  lowTime,
  send,
  openAddTime,
}: {
  tab: string;
  setTab: (tab: Tab) => void;
  /** Null from older agents, which only say which game is running. */
  windows: KioskWindow[] | null;
  runningGame: string | null;
  tiles: LibraryTile[];
  connected: boolean;
  /** "1:23:45", "Plan" or "—". */
  timeLeft: string;
  lowTime: boolean;
  send: (message: { type: "switchWindow" | "closeWindow"; id: string } | { type: "returnToGame" }) => void;
  openAddTime: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);

  // A close is asked for twice: a game closed by a stray click loses the match.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [closing, setClosing] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(null), 3500);
    return () => clearTimeout(timer);
  }, [confirming]);

  // The game always has a place on the bar while it runs, even before its own
  // window is up: VALORANT spends its first minute as the Riot Client. That
  // chip takes the customer back to the game rather than to a window.
  const listed = windows ?? [];
  const open: KioskWindow[] =
    runningGame && !listed.some((window) => window.game)
      ? [{ id: "", title: runningGame, process: "", game: true }, ...listed]
      : listed;
  const starting = windows !== null;
  const shown = open.filter((window) => !closing.has(window.id));
  const Signal = connected ? Wifi : WifiOff;

  return (
    <footer className="bmg-taskbar" aria-label="Taskbar">
      <div className="bmg-taskbar-start">
        <button
          type="button"
          className="bmg-taskbar-home"
          aria-label="Home"
          aria-current={tab === "home" ? "page" : undefined}
          onClick={() => setTab("home")}
        >
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 28 28" fill="currentColor">
            <path fillRule="evenodd" d="M6 3h14a6 6 0 0 1 3 11 5.7 5.7 0 0 1-4 11H2l1.6-9H8l.7-4H4.4L6 3Zm6 5-2 12 10-6Z" />
          </svg>
        </button>
        <Pin label="Home" icon={<LayoutGrid size={19} />} active={tab === "home"} onClick={() => setTab("home")} />
        <Pin label="Games & Apps" icon={<Library size={19} />} active={tab === "library"} onClick={() => setTab("library")} />
        <Pin label="Shop" icon={<ShoppingBag size={19} />} active={tab === "shop"} onClick={() => setTab("shop")} />
      </div>

      <div className="bmg-taskbar-windows" role="list" aria-label="Open">
        {shown.length === 0 ? (
          <p className="bmg-taskbar-empty">
            <span>Nothing open</span> Pick a game to start playing
          </p>
        ) : (
          shown.map((window) => {
            const tile = tileForWindow(window, tiles);
            const asking = confirming === window.id;
            return (
              <div
                key={window.id || window.title}
                role="listitem"
                className="bmg-taskbar-window"
                data-game={window.game}
                data-confirm={asking}
              >
                <button
                  type="button"
                  className="bmg-taskbar-switch"
                  title={window.title}
                  onClick={() =>
                    window.id ? send({ type: "switchWindow", id: window.id }) : send({ type: "returnToGame" })
                  }
                >
                  <span className="bmg-taskbar-icon" aria-hidden="true">
                    <WindowIcon window={window} pictures={tile ? [tile.icon, ...(tile.covers ?? [tile.cover])] : []} />
                  </span>
                  <span className="bmg-taskbar-title">
                    {window.game && <small>{!window.id && starting ? "Starting" : "Playing"}</small>}
                    {tile && window.game ? tile.name : window.title}
                  </span>
                </button>
                {window.id && (
                  <button
                    type="button"
                    className="bmg-taskbar-close"
                    aria-label={asking ? `Confirm closing ${window.title}` : `Close ${window.title}`}
                    onClick={() => {
                      if (!asking) {
                        setConfirming(window.id);
                        return;
                      }
                      setConfirming(null);
                      setClosing((prev) => new Set(prev).add(window.id));
                      send({ type: "closeWindow", id: window.id });
                      // Back on the bar if it did not close (a save prompt, say).
                      setTimeout(() => setClosing((prev) => {
                        const next = new Set(prev);
                        next.delete(window.id);
                        return next;
                      }), 6000);
                    }}
                  >
                    {asking ? <span>Close?</span> : <X size={15} strokeWidth={2.6} />}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="bmg-taskbar-tray">
        <button type="button" className="bmg-taskbar-sys" aria-label="Sound and screen" title="Sound, screen and mouse"
          onClick={() => setTab("settings")}>
          <Volume2 size={18} />
        </button>
        <span className="bmg-taskbar-sys" role="img" aria-label={connected ? "Online" : "Offline"} data-offline={!connected}>
          <Signal size={18} />
        </span>
        <button type="button" className="bmg-taskbar-time" data-low={lowTime} onClick={openAddTime} title="Add time">
          <Clock size={15} />
          <b>{timeLeft}</b>
          <span>{timeLeft === "Plan" ? "" : "left"}</span>
          <Plus size={14} />
        </button>
        <time className="bmg-taskbar-clock" dateTime={new Date(now).toISOString()}>
          <b>{clockTime.format(now).toUpperCase()}</b>
          <small>{clockDate.format(now)}</small>
        </time>
      </div>
    </footer>
  );
}

function Pin({ label, icon, active, onClick }: { label: string; icon: React.ReactNode; active: boolean; onClick: () => void }) {
  return (
    <button type="button" className="bmg-taskbar-pin" aria-label={label} title={label}
      aria-current={active ? "page" : undefined} onClick={onClick}>
      {icon}
    </button>
  );
}

/** The tile's picture, trying each in turn; a glyph when none loads. */
function WindowIcon({ window, pictures }: { window: KioskWindow; pictures: (string | null)[] }) {
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const src = pictures.find((picture): picture is string => !!picture && !failed.has(picture));
  if (!src) return <WindowGlyph window={window} />;
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      onError={() => setFailed((prev) => new Set(prev).add(src))}
    />
  );
}

function WindowGlyph({ window }: { window: KioskWindow }) {
  const props = { size: 20, strokeWidth: 1.8 };
  const n = `${window.process} ${window.title}`.toLowerCase();
  if (window.game) return <Gamepad2 {...props} />;
  if (/(chrome|msedge|firefox|opera|brave)/.test(n)) return <Globe {...props} />;
  if (/(discord|whatsapp|telegram)/.test(n)) return <MessageSquare {...props} />;
  if (/(spotify|music)/.test(n)) return <Music {...props} />;
  if (/(youtube|netflix|vlc|prime video)/.test(n)) return <Tv {...props} />;
  if (/(steam|epic|launcher|battle\.net|riot|ubisoft|ea ?app)/.test(n)) return <Gamepad2 {...props} />;
  return <AppWindow {...props} />;
}
