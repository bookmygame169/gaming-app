"use client";

import { useState } from "react";
import Link from "next/link";

/**
 * Contact, in the Arena design.
 *
 * The old form said "Message Sent!" and sent nothing - the submit handler only
 * logged to the visitor's own console, so every café asking to list and every
 * customer with a booking problem was thanked and dropped. There is no mail
 * service behind the site to send through, so the form now hands the message
 * to an app that can: WhatsApp to the support number, or the visitor's own
 * email app. It is honest about that - the button says where it goes.
 */
const SUPPORT_PHONE = "919315319103";
const SUPPORT_EMAIL = "bookmygame169@gmail.com";

const SUBJECTS = [
  "Booking problem",
  "List my café",
  "Host a tournament",
  "Partnership",
  "Feedback",
  "Something else",
];

export default function ContactPage() {
  const [name, setName] = useState("");
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [message, setMessage] = useState("");
  const [tried, setTried] = useState(false);

  const ready = name.trim().length > 0 && message.trim().length > 0;
  const body = `${subject}\n\n${message.trim()}\n\n— ${name.trim()}`;

  const whatsapp = `https://wa.me/${SUPPORT_PHONE}?text=${encodeURIComponent(body)}`;
  const email = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`${subject} — BookMyGame`)}&body=${encodeURIComponent(body)}`;

  const guard = (e: React.MouseEvent) => {
    if (!ready) {
      e.preventDefault();
      setTried(true);
    }
  };

  const field =
    "w-full border border-[#f2f0ea]/[0.16] bg-[#f2f0ea]/[0.03] px-4 py-3.5 text-[16px] text-[#f2f0ea] outline-none transition-colors placeholder:text-[#f2f0ea]/30 focus:border-[#d8ff3c]";
  const label = "mb-2 block font-mono text-[11px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/50";

  return (
    <div className="min-h-screen bg-[#0b0b0c] pb-16 font-display text-[#f2f0ea]">
      <div className="mx-auto max-w-[1100px] px-4 sm:px-8 lg:px-12">
        <div className="flex flex-col gap-3 pb-2 pt-4 sm:pt-12">
          <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c] sm:text-xs">TALK TO A PERSON</div>
          <h1 className="m-0 text-[22px] sm:text-[clamp(30px,6vw,80px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">
            Contact us
          </h1>
          <p className="m-0 mt-2 max-w-[56ch] text-[16px] leading-relaxed text-[#f2f0ea]/60">
            A booking that went wrong, a café you want listed, a tournament to host — write it here and send it
            on WhatsApp or by email. A real person reads every one.
          </p>
        </div>

        <Section number={1} title="Write to us">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="contact-name" className={label}>YOUR NAME</label>
              <input
                id="contact-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                className={field}
              />
            </div>
            <div>
              <label htmlFor="contact-subject" className={label}>ABOUT</label>
              <select
                id="contact-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className={`${field} appearance-none`}
              >
                {SUBJECTS.map((s) => (
                  <option key={s} value={s} className="bg-[#111113]">
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="contact-message" className={label}>MESSAGE</label>
              <textarea
                id="contact-message"
                rows={6}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="If it's about a booking, include the booking ref."
                className={`${field} resize-y`}
              />
            </div>
          </div>

          {tried && !ready && (
            <div className="mt-4 border border-[#ff5c2b]/50 bg-[#ff5c2b]/[0.08] px-4 py-3 text-[14px] font-semibold text-[#ff5c2b]">
              Add your name and a message first.
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              onClick={guard}
              className="bg-[#d8ff3c] px-5 sm:px-8 py-2.5 sm:py-4 text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
            >
              SEND ON WHATSAPP →
            </a>
            <a
              href={email}
              onClick={guard}
              className="border-[1.5px] border-[#f2f0ea]/25 px-5 sm:px-7 py-2.5 sm:py-4 text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#f2f0ea] transition-colors hover:border-[#f2f0ea]"
            >
              SEND BY EMAIL
            </a>
          </div>
          <p className="m-0 mt-3 font-mono text-[11px] tracking-[0.08em] text-[#f2f0ea]/40">
            Opens WhatsApp or your email app with the message filled in. Nothing is sent until you press send there.
          </p>
        </Section>

        <Section number={2} title="Other ways to reach us">
          <div className="grid grid-cols-[minmax(0,1fr)] border-l border-t border-[#f2f0ea]/10 sm:grid-cols-2">
            <Tile label="EMAIL">
              <a href={`mailto:${SUPPORT_EMAIL}`} className="break-all text-[#d8ff3c] hover:underline">
                {SUPPORT_EMAIL}
              </a>
            </Tile>
            <Tile label="PHONE">
              <a href="tel:+919315319103" className="text-[#d8ff3c] hover:underline">
                +91 93153 19103
              </a>
            </Tile>
            <Tile label="HOURS">Mon–Sun, 9 AM – 9 PM</Tile>
            <Tile label="ADDRESS">
              1st Floor, A-166, Devli Rd, near Aggrawal, below Fit Box Gym, Pocket B, Jawahar Park, Khanpur, New
              Delhi 110080
            </Tile>
          </div>
        </Section>

        <div className="mt-7 sm:mt-10 flex flex-wrap gap-3 border-t border-[#f2f0ea]/10 pt-6">
          <Link
            href="/help"
            className="border-[1.5px] border-[#f2f0ea]/25 px-5 py-3 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/70 transition-colors hover:border-[#f2f0ea] hover:text-[#f2f0ea]"
          >
            HELP & QUESTIONS
          </Link>
          <Link
            href="/"
            className="border-[1.5px] border-[#f2f0ea]/25 px-5 py-3 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/70 transition-colors hover:border-[#f2f0ea] hover:text-[#f2f0ea]"
          >
            ← BACK TO HOME
          </Link>
        </div>
      </div>
    </div>
  );
}

function Tile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 border-b border-r border-[#f2f0ea]/10 px-3.5 sm:px-5 py-3 sm:py-5">
      <div className="font-mono text-[10.5px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/45">{label}</div>
      <div className="mt-2 text-[16px] font-bold leading-snug">{children}</div>
    </div>
  );
}

function Section({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5 border-t border-[#f2f0ea]/10 pt-4 sm:mt-12 sm:pt-8">
      <div className="mb-3 sm:mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="font-mono text-sm font-semibold text-[#d8ff3c]">{String(number).padStart(2, "0")}</span>
        <h2 className="m-0 text-[14px] sm:text-[clamp(19px,3vw,34px)] font-black uppercase leading-none tracking-[-0.02em]">{title}</h2>
      </div>
      {children}
    </section>
  );
}
