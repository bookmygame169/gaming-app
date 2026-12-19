"use client";

import { Notice } from "./Notice";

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
  MessagesSquare,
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
  const dialog = useRef<HTMLDialogElement>(null);
  const history = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  useEffect(() => {
    const log = history.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages.length]);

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
      setDraft((current) => current === text ? "" : current);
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
    <dialog ref={dialog} aria-labelledby="support-title" className="bmg-support"
      onCancel={onClose} onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}>
      <div className="bmg-support-body">
        <header>
          <div>
            <span className="bmg-station">{stationLabel} / BookMyGame</span>
            <h2 id="support-title" className="k-display">Feedback <em>&amp; support</em></h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close support"><X size={19} /></button>
        </header>
        <div className="bmg-support-layout">
          <div className="bmg-help-tools">
            <h3>Quick requests <small>Tap to send to staff</small></h3>
            <div className="bmg-requests">
              {REQUESTS.map(({ icon: Icon, label, text }, index) => {
                const busy = sending === text;
                const sent = justSent === text;
                return (
                  <button
                    key={text}
                    type="button"
                    disabled={sending !== null}
                    onClick={() => send(text)}
                    data-sent={sent}
                    className="k-up"
                    style={{ animationDelay: `${index * 35}ms` }}
                  >
                    {sent ? <Check size={19} /> : <Icon size={19} />}
                    {busy ? "Sending…" : sent ? "Sent to staff" : label}
                  </button>
                );
              })}
              <button type="button" onClick={() => input.current?.focus()}>
                <Pencil size={18} /> Write feedback
              </button>
            </div>

            <h3>Station shortcuts</h3>
            <div className="bmg-shortcuts">
              {[
                { icon: Clock, title: "Add time", action: onAddTime },
                { icon: ShoppingBag, title: "Shop", action: onOpenShop },
                { icon: SlidersHorizontal, title: "Settings", action: onOpenSettings },
              ].map(({ icon: Icon, title, action }) => (
                <button key={title} type="button" onClick={() => goTo(action)}>
                  <Icon size={17} /> {title}
                </button>
              ))}
            </div>

            <h3>Quick fixes</h3>
            <div className="bmg-fixes">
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
                      <ChevronDown size={16} className={`shrink-0 text-[#b6bbcd] transition-transform ${open ? "rotate-180" : ""}`} />
                    </button>
                    {open && (
                      <div className="k-up px-4 pb-4 text-sm leading-relaxed text-[#c1c6d6]">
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
          <div className="bmg-counter">
            <div className="bmg-counter-title">
              <h3><Headphones size={18} /> Café counter</h3>
              {status === "waiting" && (
                <span className="flex items-center gap-2 text-xs text-[#c1c6d6]">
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

            <div ref={history} role="log" aria-label="Conversation with staff" className="bmg-conversation">
              {messages.length === 0 ? (
                <div className="bmg-chat-intro">
                  <MessagesSquare size={38} strokeWidth={1.7} />
                  <strong>How can we help?</strong>
                  <p>Send a request or share feedback. Café staff will see your message from <b>{stationLabel}</b> and reply here.</p>
                </div>
              ) : (
                messages.map((m, index) => {
                  const mine = m.sender === "customer";
                  const lastMine = mine && !messages.slice(index + 1).some((n) => n.sender === "customer");
                  return (
                    <div key={m.id} className={`k-up flex ${mine ? "justify-end" : "justify-start"} gap-2.5`}>
                      {!mine && (
                        <span className="mt-0.5 rounded-full flex h-8 w-8 shrink-0 items-center justify-center text-xs font-black text-[#0b0b0c]" style={{ background: ORANGE }}>
                          S
                        </span>
                      )}
                      <div className={`max-w-[78%] ${mine ? "items-end" : "items-start"} flex flex-col`}>
                        <div
                          className="rounded-2xl whitespace-pre-wrap px-4 py-2.5 text-[15px] leading-snug"
                          style={mine ? { background: LIME, color: "#0b0b0c" } : { background: "rgba(242,240,234,0.08)" }}
                        >
                          {!mine && <div className="mb-0.5 text-[10px] font-bold uppercase tracking-wider" style={{ color: ORANGE }}>Staff</div>}
                          {m.body}
                        </div>
                        <span className="mt-1 flex items-center gap-1 text-[11px] text-[#b6bbcd]">
                          {clock(m.createdAt)}
                          {mine && lastMine && (m.seen ? <CheckCheck size={12} style={{ color: LIME }} /> : <Check size={12} />)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
              {status === "waiting" && waitedMinutes >= 3 && (
                <Notice label="Waiting for staff" icon={<Clock />}>
                  Your message is still with the counter. If it’s urgent, wave to staff.
                </Notice>
              )}

            </div>

            <div className="bmg-composer">
              {replies.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-2">
                  {replies.map((reply) => (
                    <button
                      key={reply}
                      type="button"
                      disabled={sending !== null}
                      onClick={() => send(reply)}
                      className="k-up border border-[#2a2a2e] px-3.5 py-1.5 text-sm font-semibold text-[#f2f0ea]/80 transition-colors hover:border-[#d8ff3c]/60 hover:text-[#d8ff3c] disabled:opacity-40"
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
                  aria-label="Message to café staff"
                  placeholder="Message staff or share feedback…"
                  className="min-w-0 flex-1 px-2 text-sm outline-none"
                />
                <button
                  type="submit" aria-label="Send"
                  disabled={!draft.trim() || sending !== null}
                  className="flex items-center gap-2 px-5 font-bold text-[#0b0b0c] disabled:opacity-35"
                  style={{ background: LIME }}
                >
                  <Send size={16} /> <span>Send</span>
                </button>
              </form>
              {draft.length > MAX_MESSAGE_LENGTH - 80 && (
                <p className="mt-1.5 text-right font-mono text-[11px] text-[#b6bbcd]">
                  {draft.length} / {MAX_MESSAGE_LENGTH}
                </p>
              )}
              {error && (
                <Notice label="Message not sent" error dismiss={() => setError(null)}>{error}</Notice>
              )}
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
