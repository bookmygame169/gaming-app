"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clock,
  GlassWater,
  Hand,
  Headphones,
  MessageCircle,
  Pencil,
  Send,
  ShoppingBag,
  SlidersHorizontal,
  Wifi,
  X,
} from "lucide-react";
import { MAX_MESSAGE_LENGTH, type KioskMessage } from "@/lib/kioskNews";

const LIME = "#d8ff3c";
const ORANGE = "#ff5c2b";

/** One-tap requests. The text is what staff read on the counter screen. */
const REQUESTS = [
  { icon: Hand, label: "Come to my PC", text: "Please come to my PC" },
  { icon: Headphones, label: "Controller or headset", text: "Controller or headset not working" },
  { icon: AlertTriangle, label: "Game won't start", text: "Game won't start" },
  { icon: Wifi, label: "Internet is slow", text: "Internet is slow" },
  { icon: GlassWater, label: "Water, please", text: "Can I get some water?" },
] as const;

/**
 * Fixes worth trying before waiting for staff. Each says what to do, and
 * which request to send if it does not work. "settings" opens Settings.
 */
const QUICK_FIXES = [
  {
    title: "No sound in my headset",
    steps: "Open Settings, pick your headset under Sound, then play the test sound. Check the headset's own volume wheel and mute switch too.",
    action: "settings" as const,
  },
  {
    title: "A game froze or won't open",
    steps: "Press Win+D to come back here, then start the game again from Games. If it still will not open, send \"Game won't start\" above.",
    action: null,
  },
  {
    title: "Controller not responding",
    steps: "Unplug it, wait five seconds and plug it back in. A wireless one may need charging or its button held to pair. Still nothing? Send \"Controller or headset\".",
    action: null,
  },
  {
    title: "Mouse too fast or too slow",
    steps: "Settings has a Competitive setup that turns off mouse acceleration, and a slider for speed.",
    action: "settings" as const,
  },
];

/** One-tap answers once staff have replied. */
const QUICK_REPLIES = ["Thanks!", "Still not working", "On my way to the counter"];

/** Whole minutes since a message was sent; 0 for a bad date. */
export function waitMinutes(iso: string, now: number): number {
  const sent = Date.parse(iso);
  return Number.isFinite(sent) ? Math.max(0, Math.floor((now - sent) / 60_000)) : 0;
}

function clock(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

/**
 * Help, as one screen: ask staff for something in a tap, do the common things
 * yourself, and the conversation with the counter beside them.
 */
export function HelpCenter({
  messages,
  onSend,
  onClose,
  stationLabel,
  onAddTime,
  onOpenShop,
  onOpenSettings,
}: {
  messages: KioskMessage[];
  onSend: (text: string) => Promise<void>;
  onClose: () => void;
  stationLabel: string;
  onAddTime: () => void;
  onOpenShop: () => void;
  onOpenSettings: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [justSent, setJustSent] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [openFix, setOpenFix] = useState<number | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Ticks the "sent 2 min ago" line while a request waits.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!justSent) return;
    const timer = window.setTimeout(() => setJustSent(null), 4000);
    return () => window.clearTimeout(timer);
  }, [justSent]);

  const send = async (text: string) => {
    if (!text.trim() || sending) return;
    setSending(text);
    setError(null);
    try {
      await onSend(text);
      setJustSent(text);
      if (text === draft) setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send. Please ask at the counter.");
    } finally {
      setSending(null);
    }
  };

  const goTo = (action: () => void) => {
    onClose();
    action();
  };

  const last = messages[messages.length - 1];
  const status =
    !last ? null : last.sender === "staff" ? null : last.seen ? "seen" : "waiting";
  const waitedMinutes = last && status ? waitMinutes(last.createdAt, now) : 0;
  const replies = last?.sender === "staff" ? QUICK_REPLIES : [];

  return (
    <div className="k-fade fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-[3vw] backdrop-blur-sm" onClick={onClose}>
      <div
        className="k-up flex h-[min(46rem,88vh)] w-full max-w-6xl flex-col overflow-hidden border border-[#f2f0ea]/15 bg-[#0f0f11] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-[#f2f0ea]/10 px-7 py-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center" style={{ background: LIME }}>
              <MessageCircle size={20} color="#0b0b0c" />
            </span>
            <div>
              <h2 className="text-2xl font-black">Help</h2>
              <p className="text-sm text-[#f2f0ea]/50">
                Staff see your requests on the counter screen, next to{" "}
                <span className="font-semibold text-[#f2f0ea]/80">{stationLabel}</span>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center border border-[#f2f0ea]/15 text-[#f2f0ea]/60 hover:text-[#f2f0ea]"
          >
            <X size={18} />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          {/* Ask and do */}
          <div className="min-h-0 overflow-y-auto border-r border-[#f2f0ea]/10 p-7">
            <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-[#f2f0ea]/45">Ask staff</h3>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {REQUESTS.map(({ icon: Icon, label, text }, index) => {
                const busy = sending === text;
                const sent = justSent === text;
                return (
                  <button
                    key={text}
                    type="button"
                    disabled={sending !== null}
                    onClick={() => send(text)}
                    className="k-up group flex items-center gap-3 border p-3.5 text-left transition-colors hover:border-[#d8ff3c]/60 disabled:cursor-wait"
                    style={{
                      animationDelay: `${index * 40}ms`,
                      borderColor: sent ? LIME : "rgba(242,240,234,0.1)",
                      background: sent ? "rgba(216,255,60,0.08)" : "rgba(255,255,255,0.02)",
                    }}
                  >
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center transition-colors"
                      style={{ background: sent ? LIME : "rgba(242,240,234,0.06)" }}
                    >
                      {sent ? <Check size={18} color="#0b0b0c" strokeWidth={3} /> : <Icon size={18} className="text-[#f2f0ea]/80 group-hover:text-[#d8ff3c]" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold leading-tight">{label}</span>
                      <span className="mt-0.5 block text-xs" style={{ color: sent ? LIME : "rgba(242,240,234,0.4)" }}>
                        {busy ? "Sending…" : sent ? "Sent to the counter" : "Tap to send"}
                      </span>
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => input.current?.focus()}
                className="k-up group flex items-center gap-3 border border-dashed border-[#f2f0ea]/15 p-3.5 text-left hover:border-[#d8ff3c]/60"
                style={{ animationDelay: `${REQUESTS.length * 40}ms` }}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#f2f0ea]/[0.06]">
                  <Pencil size={17} className="text-[#f2f0ea]/70 group-hover:text-[#d8ff3c]" />
                </span>
                <span>
                  <span className="block text-sm font-bold leading-tight">Something else</span>
                  <span className="mt-0.5 block text-xs text-[#f2f0ea]/40">Type your own message</span>
                </span>
              </button>
            </div>

            <h3 className="mt-8 text-xs font-bold uppercase tracking-[0.18em] text-[#f2f0ea]/45">Do it yourself</h3>
            <div className="mt-3 divide-y divide-[#f2f0ea]/[0.07] border border-[#f2f0ea]/10">
              {[
                { icon: Clock, title: "Add more time", detail: "Pay from your wallet and keep playing", action: onAddTime },
                { icon: ShoppingBag, title: "Order food and drinks", detail: "Brought to your seat", action: onOpenShop },
                { icon: SlidersHorizontal, title: "Volume, brightness, mouse", detail: "Change this PC's settings", action: onOpenSettings },
              ].map(({ icon: Icon, title, detail, action }) => (
                <button
                  key={title}
                  type="button"
                  onClick={() => goTo(action)}
                  className="group flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-[#f2f0ea]/[0.03]"
                >
                  <Icon size={18} className="shrink-0 text-[#f2f0ea]/55 group-hover:text-[#d8ff3c]" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{title}</span>
                    <span className="block text-xs text-[#f2f0ea]/40">{detail}</span>
                  </span>
                  <ChevronRight size={16} className="text-[#f2f0ea]/30 transition-transform group-hover:translate-x-0.5 group-hover:text-[#d8ff3c]" />
                </button>
              ))}
            </div>

            <h3 className="mt-8 text-xs font-bold uppercase tracking-[0.18em] text-[#f2f0ea]/45">Quick fixes</h3>
            <div className="mt-3 divide-y divide-[#f2f0ea]/[0.07] border border-[#f2f0ea]/10">
              {QUICK_FIXES.map((fix, index) => {
                const open = openFix === index;
                return (
                  <div key={fix.title}>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenFix(open ? null : index)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-bold hover:bg-[#f2f0ea]/[0.03]"
                    >
                      {fix.title}
                      <ChevronDown size={16} className={`shrink-0 text-[#f2f0ea]/40 transition-transform ${open ? "rotate-180" : ""}`} />
                    </button>
                    {open && (
                      <div className="k-up px-4 pb-4 text-sm leading-relaxed text-[#f2f0ea]/65">
                        {fix.steps}
                        {fix.action === "settings" && (
                          <button
                            type="button"
                            onClick={() => goTo(onOpenSettings)}
                            className="mt-2 flex items-center gap-1 text-sm font-bold"
                            style={{ color: LIME }}
                          >
                            Open Settings <ChevronRight size={14} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Conversation */}
          <div className="flex min-h-0 flex-col">
            <div className="flex items-center justify-between border-b border-[#f2f0ea]/10 px-7 py-3.5">
              <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-[#f2f0ea]/45">Chat with the counter</h3>
              {status === "waiting" && (
                <span className="flex items-center gap-2 text-xs text-[#f2f0ea]/55">
                  <span className="h-2 w-2 animate-pulse rounded-full" style={{ background: ORANGE }} />
                  {waitedMinutes < 1 ? "Sent just now" : `Sent ${waitedMinutes} min ago`} · waiting for staff
                </span>
              )}
              {status === "seen" && (
                <span className="flex items-center gap-1.5 text-xs" style={{ color: LIME }}>
                  <CheckCheck size={14} /> Staff have seen it
                </span>
              )}
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-7 py-5">
              {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <span className="flex h-14 w-14 items-center justify-center border border-[#f2f0ea]/10">
                    <MessageCircle size={24} className="text-[#f2f0ea]/30" />
                  </span>
                  <p className="mt-4 font-bold">No messages yet</p>
                  <p className="mt-1 max-w-xs text-sm text-[#f2f0ea]/45">
                    Tap a request on the left, or type below. Replies from staff show up here.
                  </p>
                </div>
              ) : (
                messages.map((m, index) => {
                  const mine = m.sender === "customer";
                  const lastMine = mine && !messages.slice(index + 1).some((n) => n.sender === "customer");
                  return (
                    <div key={m.id} className={`k-up flex ${mine ? "justify-end" : "justify-start"} gap-2.5`}>
                      {!mine && (
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center text-xs font-black text-[#0b0b0c]" style={{ background: ORANGE }}>
                          S
                        </span>
                      )}
                      <div className={`max-w-[78%] ${mine ? "items-end" : "items-start"} flex flex-col`}>
                        <div
                          className="whitespace-pre-wrap px-4 py-2.5 text-[15px] leading-snug"
                          style={mine ? { background: LIME, color: "#0b0b0c" } : { background: "rgba(242,240,234,0.08)" }}
                        >
                          {!mine && <div className="mb-0.5 text-[10px] font-bold uppercase tracking-wider" style={{ color: ORANGE }}>Staff</div>}
                          {m.body}
                        </div>
                        <span className="mt-1 flex items-center gap-1 text-[11px] text-[#f2f0ea]/35">
                          {clock(m.createdAt)}
                          {mine && lastMine && (m.seen ? <CheckCheck size={12} style={{ color: LIME }} /> : <Check size={12} />)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
              {status === "waiting" && waitedMinutes >= 3 && (
                <div className="k-up flex items-start gap-3 border border-[#ff5c2b]/30 bg-[#ff5c2b]/[0.07] px-4 py-3 text-sm">
                  <Clock size={16} className="mt-0.5 shrink-0" color={ORANGE} />
                  <span className="text-[#f2f0ea]/75">
                    Staff may be busy. If it is urgent, wave at the counter. Your message stays here, and they will see it.
                  </span>
                </div>
              )}
              <div ref={bottom} />
            </div>

            <div className="border-t border-[#f2f0ea]/10 px-7 py-4">
              {replies.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-2">
                  {replies.map((reply) => (
                    <button
                      key={reply}
                      type="button"
                      disabled={sending !== null}
                      onClick={() => send(reply)}
                      className="k-up border border-[#f2f0ea]/15 px-3.5 py-1.5 text-sm font-semibold text-[#f2f0ea]/80 transition-colors hover:border-[#d8ff3c]/60 hover:text-[#d8ff3c] disabled:opacity-40"
                    >
                      {reply}
                    </button>
                  ))}
                </div>
              )}
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void send(draft);
                }}
              >
                <input
                  ref={input}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={MAX_MESSAGE_LENGTH}
                  placeholder="Type a message to the counter…"
                  className="flex-1 border border-[#f2f0ea]/12 bg-[#111113] px-4 py-3 text-[15px] outline-none focus:border-[#d8ff3c]/60"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || sending !== null}
                  className="flex items-center gap-2 px-5 font-bold text-[#0b0b0c] disabled:opacity-35"
                  style={{ background: LIME }}
                >
                  <Send size={16} /> Send
                </button>
              </form>
              {draft.length > MAX_MESSAGE_LENGTH - 80 && (
                <p className="mt-1.5 text-right font-mono text-[11px] text-[#f2f0ea]/40">
                  {draft.length} / {MAX_MESSAGE_LENGTH}
                </p>
              )}
              {error && (
                <p className="mt-2 text-sm" style={{ color: ORANGE }}>
                  {error}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
