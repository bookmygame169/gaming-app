"use client";

import { useEffect, useRef, useState } from "react";
import { AppWindow, ChevronDown, Gamepad2, Search, X } from "lucide-react";
import { LIME } from "@/lib/brandColors";
import { filterTiles, genreOf, type LibraryTile } from "@/lib/kioskLibrary";
import { usePictures } from "../usePictures";
import { AppShortcut } from "./AppShortcut";
import { GameCard } from "./GameCard";

/** Every game and app on the PC, with search and genres. */
export function LibraryTab({
  station,
  tiles,
  running,
  onLaunch,
}: {
  station: string;
  tiles: LibraryTile[];
  running: string | null;
  onLaunch: (tile: LibraryTile) => void;
}) {
  const [tab, setTab] = useState<"games" | "apps">("games");
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Typing anywhere goes into the search box: no need to click it first.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        document.querySelector("dialog[open], :popover-open") ||
        (event.target instanceof HTMLElement &&
          event.target.closest("button,input,textarea,select") &&
          event.target !== searchRef.current)
      )
        return;
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === "Escape") {
        setQuery("");
        return;
      }
      if (event.key.length === 1 && document.activeElement !== searchRef.current) {
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const listed = filterTiles(tiles, tab, query);
  // Keep the genre selection stable while the player types.
  const genres =
    tab === "apps"
      ? []
      : Array.from(
          new Set(
            tiles
              .filter((t) => !t.isApp)
              .map((t) => genreOf(t.name))
              .filter((g): g is string => !!g),
          ),
        ).sort();
  const activeGenre = genre && genres.includes(genre) ? genre : null;
  const shown = activeGenre ? listed.filter((t) => genreOf(t.name) === activeGenre) : listed;
  const counts = {
    games: tiles.filter((t) => !t.isApp).length,
    apps: tiles.filter((t) => t.isApp).length,
  };

  return (
    <section className="bmg-library">
      <div className="bmg-library-heading">
        <h1>
          <span className="bmg-station">{station} / Station library</span>
          Games <em>&amp;</em> Apps
        </h1>
      </div>
      <div className="bmg-tools">
        <div role="tablist" aria-label="Library">
          {(["games", "apps"] as const).map((key) => {
            const on = tab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                tabIndex={on ? 0 : -1}
                onKeyDown={(event) => {
                  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                    event.preventDefault();
                    const other =
                      event.currentTarget.parentElement?.querySelector<HTMLButtonElement>('[aria-selected="false"]');
                    other?.focus();
                    other?.click();
                  }
                }}
                aria-selected={on}
                onClick={() => {
                  setTab(key);
                  setGenre(null);
                  setQuery("");
                }}
                aria-controls="station-catalogue"
              >
                {key === "games" ? <Gamepad2 size={18} /> : <AppWindow size={17} />}
                {key} <b>{counts[key]}</b>
              </button>
            );
          })}
        </div>
        <div className="bmg-search">
          <span className="sr-only">Search games and apps</span>
          <Search
            size={21}
            className="pointer-events-none absolute left-[1.05rem] top-1/2 -translate-y-1/2 text-[#9b9a94]"
          />
          <input
            aria-label="Search library"
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={tab === "games" ? "Search games…" : "Search apps…"}
            className="h-[3.55rem] w-full border border-[#2a2a2e] bg-[#111113] pl-[3.3rem] pr-12 text-[1.05rem] font-semibold outline-none placeholder:text-[#8a8984] focus:border-[#d8ff3c]"
            spellCheck={false}
            autoComplete="off"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1"
            >
              <X size={18} className="text-[#9b9a94]" />
            </button>
          )}
        </div>
        {genres.length >= 2 && (
          <div className="bmg-genre">
            <select aria-label="Genre" value={activeGenre ?? ""} onChange={(e) => setGenre(e.target.value || null)}>
              <option value="">All genres</option>
              {genres.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
            <ChevronDown size={16} aria-hidden="true" />
          </div>
        )}
      </div>

      <div className="bmg-results" role="status">
        {query || activeGenre ? "Matching titles" : tab === "apps" ? "Station apps" : "Most played first"}
        <span>
          {shown.length} {shown.length === 1 ? "title" : "titles"}
        </span>
      </div>
      <div id="station-catalogue" role="tabpanel" aria-label={tab}>
        {shown.length > 0 ? (
          <TileGrid tiles={shown} running={running} onLaunch={onLaunch} />
        ) : (
          <div className="flex min-h-[22rem] flex-col items-center justify-center gap-4 border border-dashed border-[#2f2f34] p-10 text-center">
            <span className="k-display text-[2.3rem] uppercase leading-none" style={{ fontStretch: "115%" }}>
              {query ? `Nothing for “${query}”` : "Nothing here yet"}
            </span>
            <span className="text-[1.05rem] text-[#b5b3ac]">
              {query
                ? "Check the spelling, or ask the counter to install it."
                : "The café has not set up any titles here yet."}
            </span>
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setGenre(null);
                }}
                className="k-label mt-2 h-[3.05rem] px-[1.3rem] text-[0.82rem] text-[#0b0b0c]"
                style={{ background: LIME }}
              >
                Clear search
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function TileGrid({
  tiles,
  running,
  onLaunch,
}: {
  tiles: LibraryTile[];
  running: string | null;
  onLaunch: (tile: LibraryTile) => void;
}) {
  const pictures = usePictures();
  return (
    <div className="bmg-grid" data-apps={tiles[0]?.isApp}>
      {tiles.map((tile) =>
        tile.isApp ? (
          <AppShortcut key={tile.id} tile={tile} running={tile.name === running} onLaunch={onLaunch} />
        ) : (
          <GameCard key={tile.id} tile={tile} running={tile.name === running} pictures={pictures} onLaunch={onLaunch} />
        ),
      )}
    </div>
  );
}
