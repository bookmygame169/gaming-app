"use client";

import { useState } from "react";
import Link from "next/link";

/**
 * Help, in the Arena design.
 *
 * The answers are written against what the site actually does. The old ones
 * promised card and net-banking payments through a gateway that does not
 * exist, a "Forgot password" link on a Google-only sign-in, and refund
 * windows that did not match the refund policy - and several showed a literal
 * "&apos;" because they were JS strings, not JSX.
 */
type Faq = { q: string; a: string };

const FAQS: { category: string; questions: Faq[] }[] = [
  {
    category: "Booking",
    questions: [
      {
        q: "How do I book a seat?",
        a: "Open a café from the home page, pick the day, time, how long and which console or PC, then check and confirm. You get a booking ref straight away and an email with the details.",
      },
      {
        q: "How do I pay?",
        a: "By UPI if the café takes it online, or at the café when you arrive. If you have credit in your wallet at that café, it comes off first.",
      },
      {
        q: "Can I cancel?",
        a: "Yes — open My bookings and cancel any booking that hasn't started yet. If you already paid, the café sorts out the money; see the refund policy for the details.",
      },
      {
        q: "Do I need an account?",
        a: "Yes. Sign in with Google — one tap, no password to remember. Your bookings, wallet and points then follow you to every café.",
      },
    ],
  },
  {
    category: "At the café",
    questions: [
      {
        q: "How do I start playing on a PC?",
        a: "Tap Scan in the app and point it at the code on the locked PC's screen. Pick how long, pay from your wallet, plan or UPI, and the PC unlocks.",
      },
      {
        q: "What do I show at the counter?",
        a: "Your booking ref. It's on the confirmation screen, in the email and under My bookings.",
      },
    ],
  },
  {
    category: "Wallet, points & passes",
    questions: [
      {
        q: "How does money get into my wallet?",
        a: "You pay at the counter and the café adds it to your wallet. It's kept per café and is linked to the phone number on your account, so add your number in Settings.",
      },
      {
        q: "How do points work?",
        a: "You earn points on days you play at a café, and swap them for rewards that café offers. Your balance is on the Points page.",
      },
      {
        q: "What is a pass?",
        a: "A bundle of hours or a monthly membership, bought at the café's counter. Hours on a pass are used before anything else when you scan to play.",
      },
    ],
  },
  {
    category: "Café owners",
    questions: [
      {
        q: "How do I list my café?",
        a: "Send us a message from the Contact page and we'll set you up. Already listed? Use Partner sign in to open your dashboard.",
      },
    ],
  },
];

export default function HelpPage() {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const term = search.trim().toLowerCase();
  const filtered = FAQS.map((group) => ({
    ...group,
    questions: group.questions.filter(
      (item) => !term || item.q.toLowerCase().includes(term) || item.a.toLowerCase().includes(term)
    ),
  })).filter((group) => group.questions.length > 0);

  return (
    <div className="min-h-screen bg-[#0b0b0c] pb-16 font-display text-[#f2f0ea]">
      <div className="mx-auto max-w-[1100px] px-4 sm:px-8 lg:px-12">
        <div className="flex flex-col gap-3 pb-2 pt-4 sm:pt-12">
          <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c] sm:text-xs">QUESTIONS & ANSWERS</div>
          <h1 className="m-0 text-[22px] sm:text-[clamp(30px,6vw,80px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">Help</h1>
        </div>

        <input
          type="search"
          placeholder="Search — e.g. cancel, wallet, scan"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="mt-6 w-full border border-[#f2f0ea]/[0.16] bg-[#f2f0ea]/[0.03] px-4 py-4 text-[16px] text-[#f2f0ea] outline-none transition-colors placeholder:text-[#f2f0ea]/30 focus:border-[#d8ff3c]"
        />

        {filtered.length === 0 && (
          <div className="mt-6 sm:mt-8 border border-[#f2f0ea]/[0.16] p-3 sm:p-6">
            <p className="m-0 text-[14px] sm:text-[15px] text-[#f2f0ea]/60">
              Nothing matches “{search}”. Ask us directly instead.
            </p>
            <Link
              href="/contact"
              className="mt-4 inline-block bg-[#d8ff3c] px-5 sm:px-7 py-3.5 text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c]"
            >
              CONTACT US →
            </Link>
          </div>
        )}

        {filtered.map((group, index) => (
          <section key={group.category} className="mt-5 border-t border-[#f2f0ea]/10 pt-4 sm:mt-12 sm:pt-8">
            <div className="mb-3 sm:mb-5 flex items-baseline gap-4">
              <span className="font-mono text-sm font-semibold text-[#d8ff3c]">{String(index + 1).padStart(2, "0")}</span>
              <h2 className="m-0 text-[14px] sm:text-[clamp(19px,3vw,34px)] font-black uppercase leading-none tracking-[-0.02em]">
                {group.category}
              </h2>
            </div>
            <div className="border-t border-[#f2f0ea]/10">
              {group.questions.map((item) => {
                const id = `${group.category}:${item.q}`;
                const isOpen = open === id || Boolean(term);
                return (
                  <div key={id} className="border-b border-[#f2f0ea]/10">
                    <button
                      type="button"
                      onClick={() => setOpen(open === id ? null : id)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 py-4 text-left"
                    >
                      <span className="text-[14px] sm:text-[17px] font-bold leading-snug">{item.q}</span>
                      <span className="shrink-0 font-mono text-[14px] sm:text-lg text-[#d8ff3c]">{isOpen ? "−" : "+"}</span>
                    </button>
                    {isOpen && (
                      <p className="m-0 max-w-[70ch] pb-5 text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/65">{item.a}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        <section className="mt-5 border-t border-[#f2f0ea]/10 pt-4 sm:mt-12 sm:pt-8">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
            <Link
              href="/contact"
              className="border border-[#d8ff3c]/40 bg-[#d8ff3c]/[0.05] p-3 sm:p-6 transition-colors hover:border-[#d8ff3c]"
            >
              <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c]">STILL STUCK?</div>
              <div className="mt-2 text-[14px] sm:text-[24px] font-black uppercase leading-tight">Contact us →</div>
            </Link>
            <Link
              href="/owner/login"
              className="border border-[#f2f0ea]/[0.16] p-3 sm:p-6 transition-colors hover:border-[#f2f0ea]/50"
            >
              <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/50">RUN A CAFÉ?</div>
              <div className="mt-2 text-[14px] sm:text-[24px] font-black uppercase leading-tight">Partner sign in →</div>
            </Link>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            {[
              { href: "/refund", label: "REFUNDS" },
              { href: "/terms", label: "TERMS" },
              { href: "/privacy", label: "PRIVACY" },
            ].map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="border-[1.5px] border-[#f2f0ea]/25 px-5 py-3 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/70 transition-colors hover:border-[#f2f0ea] hover:text-[#f2f0ea]"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
