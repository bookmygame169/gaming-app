"use client";

import { useState } from "react";
import { AppWindow, ArrowUpRight, Gamepad2, Globe, MessageSquare, Music, RotateCcw, Tv } from "lucide-react";
import type { LibraryTile } from "@/lib/kioskLibrary";

// Brand artwork is local so a station never needs a third-party icon service.
const appMarks: Record<string, string> = {
  discord: "discord",
  spotify: "spotify",
  steam: "steam",
  "epic games launcher": "epicgames",
  "riot client": "riotgames",
};

/** An app or launcher: its own icon, else its brand mark, else a plain glyph. */
export function AppShortcut({
  tile,
  running,
  onLaunch,
}: {
  tile: LibraryTile;
  running: boolean;
  onLaunch: (tile: LibraryTile) => void;
}) {
  const [broken, setBroken] = useState<string[]>([]);
  const mark = appMarks[tile.name.trim().toLowerCase()];
  const native = tile.icon && !broken.includes(tile.icon) ? tile.icon : null;
  const fallback = mark ? `/icons/station/${mark}.svg` : null;
  const image = native || (fallback && !broken.includes(fallback) ? fallback : null);
  return (
    <button
      type="button"
      className="bmg-shortcut"
      data-playing={running}
      aria-label={`${running ? "Back to" : "Open"} ${tile.name}`}
      onClick={() => onLaunch(tile)}
    >
      <span className="bmg-shortcut-icon" aria-hidden="true" data-mark={native ? "native" : mark}>
        {image ? (
          <img loading="lazy" src={image} alt="" onError={() => setBroken((prev) => [...prev, image])} />
        ) : (
          <AppGlyph name={tile.name} />
        )}
        <span className="bmg-shortcut-arrow">{running ? <RotateCcw size={15} /> : <ArrowUpRight size={17} />}</span>
      </span>
      <span>{tile.name}</span>
    </button>
  );
}

function AppGlyph({ name }: { name: string }) {
  const props = { size: 54, strokeWidth: 1.5 };
  const n = name.toLowerCase();
  if (/(browse|chrome|edge|firefox|internet|web)/.test(n)) return <Globe {...props} />;
  if (/(discord|chat|whatsapp|telegram)/.test(n)) return <MessageSquare {...props} />;
  if (/(spotify|music|audio)/.test(n)) return <Music {...props} />;
  if (/(youtube|netflix|video|vlc|prime)/.test(n)) return <Tv {...props} />;
  if (/(steam|epic|launcher|battle\.net|riot|ubisoft|ea app)/.test(n)) return <Gamepad2 {...props} />;
  return <AppWindow {...props} />;
}
