import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import { Suspense } from "react";
import KioskApp from "./KioskApp";

/** The kiosk's display face, with its width axis: headings are set wide. */
const display = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-kiosk-display", display: "swap" });

export const metadata: Metadata = {
  title: "BookMyGame Kiosk",
  robots: { index: false, follow: false },
};

/**
 * The screen on a gaming PC, drawn inside the lock agent's WebView2.
 * Opened in an ordinary browser it explains itself, or with ?demo=locked or
 * ?demo=session shows sample data so the design can be checked.
 */
export default function KioskPage() {
  return (
    <div className={display.variable}>
      <Suspense fallback={null}>
        <KioskApp />
      </Suspense>
    </div>
  );
}
