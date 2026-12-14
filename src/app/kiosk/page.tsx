import type { Metadata } from "next";
import { Suspense } from "react";
import KioskApp from "./KioskApp";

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
    <Suspense fallback={null}>
      <KioskApp />
    </Suspense>
  );
}
