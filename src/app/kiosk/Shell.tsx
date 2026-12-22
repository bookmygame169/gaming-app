import type { ReactNode } from "react";

/** The dark backdrop every kiosk screen sits on. */
export function Shell({ children }: { children?: ReactNode }) {
  return (
    <div
      className="k-root fixed inset-0 select-none overflow-hidden bg-[#0b0b0c] text-[#f2f0ea]"
      onContextMenu={(event) => event.preventDefault()}
      style={{
        backgroundImage:
          "radial-gradient(1200px 600px at 85% -10%, rgba(216,255,60,0.08), transparent 60%), radial-gradient(900px 500px at -10% 110%, rgba(255,92,43,0.08), transparent 60%)",
      }}
    >
      {children}
    </div>
  );
}
