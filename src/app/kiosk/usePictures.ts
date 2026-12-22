import { useCallback, type SyntheticEvent } from "react";
import type { LibraryTile } from "@/lib/kioskLibrary";
import { useArtworkFailures } from "./useArtworkFailures";

/**
 * Pictures that failed to load, remembered so a component can draw its
 * stand-in instead. Hiding a broken picture is not enough: whatever was laid
 * out around it (a caption over a cover, a badge over a thumbnail, an empty
 * box where a hero should be) still assumes it is there.
 */
export function usePictures() {
  const [broken, setBroken] = useArtworkFailures();
  const usable = useCallback(
    (url: string | null | undefined): string | null => (url && !broken.includes(url) ? url : null),
    [broken],
  );
  const failed = useCallback(
    (url: string) => () => setBroken((previous) => (previous.includes(url) ? previous : [...previous, url])),
    [setBroken],
  );
  /** The first of a tile's covers that has not failed, best first. */
  const coverOf = useCallback(
    (tile: Pick<LibraryTile, "cover" | "covers"> | null | undefined): string | null =>
      tile ? ((tile.covers ?? (tile.cover ? [tile.cover] : [])).map(usable).find(Boolean) ?? null) : null,
    [usable],
  );
  return { usable, failed, coverOf };
}

/** A picture that fails to load hides, leaving the poster under it, not a broken-image mark. */
export function hideBrokenImage(event: SyntheticEvent<HTMLImageElement>) {
  event.currentTarget.style.visibility = "hidden";
}

/** Stable colour for titles without publisher artwork. */
export function hueFor(name: string): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return Math.abs(hash) % 360;
}
