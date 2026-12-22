import Link from "next/link";
import type { ReactNode } from "react";

/** A numbered part of a customer page: "01 TITLE", with an optional small note on the right. */
export function PageSection({
  number,
  title,
  hint,
  children,
}: {
  number: number;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-5 border-t border-[#f2f0ea]/10 pt-4 sm:mt-12 sm:pt-8">
      <div className="mb-3 sm:mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="font-mono text-sm font-semibold text-[#d8ff3c]">{String(number).padStart(2, "0")}</span>
        <h2 className="m-0 text-[14px] sm:text-[clamp(19px,3vw,34px)] font-black uppercase leading-none tracking-[-0.02em]">{title}</h2>
        {hint && <span className="ml-auto font-mono text-[10.5px] tracking-[0.12em] text-[#f2f0ea]/40">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

/** A boxed message with one button, for when there is nothing to list yet. */
export function Prompt({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action: { href: string; label: string };
}) {
  return (
    <div className="mt-6 border border-[#f2f0ea]/[0.16] p-3 sm:mt-10 sm:p-8">
      <h2 className="m-0 text-[14px] sm:text-[clamp(18px,2.5vw,30px)] font-black uppercase leading-tight tracking-[-0.02em]">{title}</h2>
      <p className="mb-0 mt-2 max-w-[46ch] text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/55">{body}</p>
      <Link
        href={action.href}
        className="mt-6 inline-block bg-[#d8ff3c] px-5 sm:px-8 py-2.5 sm:py-4 font-display text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
      >
        {action.label}
      </Link>
    </div>
  );
}

/** One labelled value in a booking summary grid. */
export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 border-b border-r border-[#f2f0ea]/10 px-3 py-4 sm:px-5">
      <div className="font-mono text-[10px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/40">{label}</div>
      <div className="mt-1.5 text-[14px] font-black leading-snug sm:text-xl">{value}</div>
    </div>
  );
}
