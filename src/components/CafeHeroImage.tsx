"use client";

import { useState } from "react";

/**
 * The café page's main picture: the first of `sources` that loads.
 *
 * Gallery links can die (an expired Google Photos address), and a broken
 * image at the top of a café's website is the worst place for one. Each
 * failure moves on to the next picture, and with none left the frame shows
 * the café's name instead.
 */
export default function CafeHeroImage({ sources, name }: { sources: string[]; name: string }) {
  const [index, setIndex] = useState(0);
  const src = sources[index];

  if (!src) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8 text-center text-[clamp(28px,4vw,44px)] font-black uppercase leading-[0.95] tracking-[-0.03em] text-[#f2f0ea]/25">
        {name}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      onError={() => setIndex((i) => i + 1)}
      className="h-full w-full object-cover"
    />
  );
}
