"use client";

import { Play, RotateCcw } from "lucide-react";
import { genreOf, type LibraryTile } from "@/lib/kioskLibrary";
import { hueFor, type usePictures } from "../usePictures";

/** Our own colours for a few games that often have no cover. */
const GAME_HUES: Record<string, number> = { valorant: 352, fortnite: 268, minecraft: 145 };

/** A game: its cover, or its initials on a colour while no cover loads. */
export function GameCard({
  tile,
  running,
  pictures: { coverOf, usable, failed },
  onLaunch,
}: {
  tile: LibraryTile;
  running: boolean;
  pictures: ReturnType<typeof usePictures>;
  onLaunch: (tile: LibraryTile) => void;
}) {
  const cover = coverOf(tile);
  const icon = usable(tile.icon);
  const hue = GAME_HUES[tile.name.toLowerCase()] ?? hueFor(tile.name);
  const monogram = tile.name
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2);
  return (
    <button
      type="button"
      className="bmg-card"
      data-playing={running}
      onClick={() => onLaunch(tile)}
      aria-label={`${running ? "Back to" : "Launch"} ${tile.name}`}
    >
      <span className="bmg-sleeve" aria-hidden="true" style={{ "--cover-hue": hue } as React.CSSProperties}>
        <span data-pair={monogram.length > 1} className="bmg-monogram k-display">
          {monogram}
        </span>
        {cover ? (
          <img loading="lazy" src={cover} alt="" onError={failed(cover)} />
        ) : (
          icon && <img className="bmg-app-icon" loading="lazy" src={icon} alt="" onError={failed(icon)} />
        )}
        {running && <span className="bmg-playing">Now playing</span>}
        <span className="bmg-launch-hint">{running ? "Return to game" : "Launch game"}</span>
      </span>
      <span className="bmg-caption">
        {cover && (icon || tile.icon) && (
          <img className="size-7 shrink-0 rounded-md object-cover" loading="lazy"
            src={icon ?? cover} alt="" onError={failed(icon ?? cover)} />
        )}
        <span className="min-w-0 flex-1">
          <strong>{tile.name}</strong>
          <small>{genreOf(tile.name) ?? "Game"}</small>
        </span>
        <span className="bmg-play-mark">
          {running ? <RotateCcw size={15} /> : <Play size={14} fill="currentColor" />}
        </span>
      </span>
    </button>
  );
}
