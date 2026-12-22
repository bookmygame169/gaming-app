"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { genreOf, type LibraryTile } from "@/lib/kioskLibrary";
import { hueFor, usePictures } from "../usePictures";

/** The games on this PC, a page of covers at a time. */
export function LockLibrary({ games }: { games: LibraryTile[] }) {
  const rail = useRef<HTMLElement>(null);
  const [size, setSize] = useState(5);
  const [page, setPage] = useState(0);
  const { coverOf, failed, usable } = usePictures();

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize(entry.contentRect.width < 560 ? 3 : 5));
    observer.observe(rail.current!);
    return () => observer.disconnect();
  }, []);

  const pages = Math.ceil(games.length / size);
  const current = Math.min(page, pages - 1);
  const start = current * size;
  return (
    <section ref={rail} className="bmg-lock-library" aria-label="Games on this PC">
      <div className="bmg-lock-shelf">
        <h2 className="bmg-station">On this PC</h2>
        <span aria-live="polite">
          {pages > 1 && `${start + 1}–${Math.min(start + size, games.length)} of `}
          {games.length} {games.length === 1 ? "game" : "games"}
        </span>
        {pages > 1 && (
          <>
            <button type="button" aria-label="Previous games" onClick={() => setPage((current + pages - 1) % pages)}>
              <ChevronLeft size={17} />
            </button>
            <button type="button" aria-label="Next games" onClick={() => setPage((current + 1) % pages)}>
              <ChevronRight size={17} />
            </button>
          </>
        )}
      </div>
      <ul className="bmg-lock-covers" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
        {games.slice(start, start + size).map((tile) => {
          const cover = coverOf(tile) ?? usable(tile.icon);
          return (
            <li key={tile.id} title={tile.name} style={{ "--hue": hueFor(tile.name) } as React.CSSProperties}>
              {cover ? (
                <img src={cover} alt="" onError={failed(cover)} />
              ) : (
                <span className="k-display" aria-hidden="true">{tile.name.slice(0, 2).toUpperCase()}</span>
              )}
              <div>
                <strong>{tile.name}</strong>
                <small>{genreOf(tile.name) ?? "PC game"}</small>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
