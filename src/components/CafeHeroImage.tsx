"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The café page's main picture: the first of `sources` that loads.
 *
 * Gallery links can die (an expired Google Photos address), and a broken
 * image at the top of a café's website is the worst place for one. Each
 * failure moves on to the next picture, and with none left the frame shows
 * the café's name instead.
 */
export default function CafeHeroImage({
  sources,
  name,
  containLast = false,
}: {
  sources: string[];
  name: string;
  /** The last source is a logo: show it whole rather than cropped. */
  containLast?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const imgRef = useRef<HTMLImageElement>(null);
  const src = sources[index];

  // The page is drawn on the server, so a picture can fail before React is
  // listening for onError. Catch that case once the page is ready.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) {
      setIndex((i) => i + 1);
    }
  }, [index]);

  if (!src) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8 text-center text-[clamp(28px,4vw,44px)] font-black uppercase leading-[0.95] tracking-[-0.03em] text-[#f2f0ea]/25">
        {name}
      </div>
    );
  }

  const isLogo = containLast && index === sources.length - 1;

  if (isLogo) {
    // A logo is usually square, and the frame is a wide rectangle. Shown
    // whole on its own it sat as a small square in a dark box. Behind it now
    // is a blurred, enlarged copy of the same picture, so its own colours run
    // edge to edge and the frame reads as one banner - without cropping the
    // logo itself, which would cut off its name or tagline.
    return (
      <div className="relative h-full w-full overflow-hidden">
        <img
          src={src}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-125 object-cover opacity-70 blur-2xl"
        />
        <img
          ref={imgRef}
          src={src}
          alt={name}
          onError={() => setIndex((i) => i + 1)}
          className="relative h-full w-full object-contain p-[4%]"
        />
      </div>
    );
  }

  return (
    <img
      ref={imgRef}
      src={src}
      alt={name}
      onError={() => setIndex((i) => i + 1)}
      className="h-full w-full object-cover"
    />
  );
}
