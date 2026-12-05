// src/components/AccountTabs.tsx
"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * The strip that sits across the top of every account screen.
 *
 * Five places one person's own things live, always in the same order and
 * always visible from each other — the design's answer to an account section
 * that used to be reachable only through the header menu. The current one is
 * filled lime; the rest are outlines.
 */
const TABS = [
  { href: "/dashboard", label: "BOOKINGS" },
  { href: "/membership", label: "MEMBERSHIPS" },
  { href: "/wallet", label: "WALLET" },
  { href: "/rewards", label: "POINTS" },
  { href: "/profile", label: "SETTINGS" },
];

export default function AccountTabs() {
  const pathname = usePathname() || "";
  const activeRef = useRef<HTMLAnchorElement>(null);

  // On a phone the strip is one row that scrolls sideways, so Settings (the
  // last tab) would otherwise open off the edge with nothing showing it is on.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [pathname]);

  return (
    <div className="flex items-center gap-2 overflow-x-auto border-b border-[#f2f0ea]/[0.12] px-4 py-3 [scrollbar-width:none] sm:flex-wrap sm:gap-2.5 sm:px-8 sm:py-6 lg:px-12 2xl:px-16 2xl:py-7 [&::-webkit-scrollbar]:hidden">
      {TABS.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);

        return (
          <Link
            key={tab.href}
            href={tab.href}
            ref={active ? activeRef : undefined}
            className={
              active
                ? "shrink-0 whitespace-nowrap border border-[#d8ff3c] bg-[#d8ff3c] px-3.5 py-[9px] sm:px-5 sm:py-[11px] font-mono text-[11px] font-semibold tracking-[0.13em] sm:tracking-[0.18em] 2xl:px-6 2xl:py-3.5 2xl:text-[13px] text-[#0b0b0c]"
                : "shrink-0 whitespace-nowrap border border-[#f2f0ea]/[0.16] px-3.5 py-[9px] sm:px-5 sm:py-[11px] font-mono text-[11px] font-semibold tracking-[0.13em] sm:tracking-[0.18em] 2xl:px-6 2xl:py-3.5 2xl:text-[13px] text-[#f2f0ea]/55 transition-colors hover:border-[#d8ff3c] hover:text-[#f2f0ea]"
            }
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
