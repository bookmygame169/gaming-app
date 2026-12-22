"use client";


/**
 * Placeholder blocks shaped like the content that is coming.
 *
 * A centred spinner tells someone the app is busy and nothing else. A skeleton
 * tells them what is about to appear and roughly how much of it, so the page
 * does not jump when the data lands — and it reads as faster even when it is
 * exactly as slow.
 */


/**
 * The shimmer, defined once. Respects reduce-motion: a looping animation is
 * exactly the kind of thing that setting exists to switch off.
 */
export function SkeletonStyles() {
  return (
    <style jsx global>{`
      .bmg-skeleton {
        background: linear-gradient(
          90deg,
          rgba(255, 255, 255, 0.04) 25%,
          rgba(255, 255, 255, 0.09) 37%,
          rgba(255, 255, 255, 0.04) 63%
        );
        background-size: 400% 100%;
        animation: bmg-shimmer 1.4s ease infinite;
      }

      @keyframes bmg-shimmer {
        0% {
          background-position: 100% 50%;
        }
        100% {
          background-position: 0 50%;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .bmg-skeleton {
          animation: none;
          background: rgba(255, 255, 255, 0.06);
        }
      }

      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }
    `}</style>
  );
}
