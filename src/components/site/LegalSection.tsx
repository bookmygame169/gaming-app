import type { ReactNode } from "react";

/** The colours the privacy, refund and terms pages share. */
export const legalColors = {
  cyan: "#d8ff3c",
  red: "#ff5c2b",
  orange: "#facc15",
  textPrimary: "#f2f0ea",
  textSecondary: "rgba(242, 240, 234, 0.72)",
  textMuted: "rgba(242, 240, 234, 0.45)",
  border: "rgba(242, 240, 234, 0.12)",
  darkCard: "transparent",
  darkerCard: "rgba(242, 240, 234, 0.04)",
};

/** One clause of a legal page. */
export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  // Titles arrive as "3. How to Cancel"; the number becomes the lime marker.
  const match = title.match(/^(\d+)\.\s*(.*)$/);
  return (
    <section className="border-t border-[#f2f0ea]/10 py-7 sm:py-9">
      <div className="mb-4 flex items-baseline gap-4">
        {match && (
          <span className="font-mono text-sm font-semibold text-[#d8ff3c]">{match[1].padStart(2, "0")}</span>
        )}
        <h2 className="m-0 text-[14px] sm:text-[clamp(18px,2.6vw,30px)] font-black uppercase leading-none tracking-[-0.02em] text-[#f2f0ea]">
          {match ? match[2] : title}
        </h2>
      </div>
      <div className="text-[14px] leading-relaxed sm:text-base" style={{ color: legalColors.textSecondary }}>
        {children}
      </div>
    </section>
  );
}
