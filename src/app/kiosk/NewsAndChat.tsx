"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, Megaphone, MessageCircle, Pin, Send, Trophy, X } from "lucide-react";
import { MAX_MESSAGE_LENGTH, QUICK_MESSAGES, type KioskMessage, type KioskNewsItem } from "@/lib/kioskNews";

const LIME = "#d8ff3c";
const ORANGE = "#ff5c2b";

/** Calls /api/stations/kiosk-feed (or the demo). Throws with the server's message. */
export type FeedApi = (action: "news" | "messages" | "send", body?: Record<string, unknown>) => Promise<unknown>;

// ---------------------------------------------------------------------------
// News
// ---------------------------------------------------------------------------

/** The café's news, refreshed every five minutes. */
export function useKioskNews(api: FeedApi, enabled: boolean): KioskNewsItem[] {
  const [items, setItems] = useState<KioskNewsItem[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const load = async () => {
      try {
        const data = (await api("news")) as { items?: KioskNewsItem[] };
        setItems(data.items ?? []);
      } catch {
        // Keep what we had.
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 5 * 60_000);
    return () => window.clearInterval(timer);
  }, [api, enabled]);
  return items;
}

export function NewsCards({
  items,
  max = 3,
  compact = false,
  onOpen,
  newIds,
}: {
  items: KioskNewsItem[];
  max?: number;
  compact?: boolean;
  /** Makes each card open the item in full. */
  onOpen?: (item: KioskNewsItem) => void;
  /** Items that arrived since the customer last looked: marked "New". */
  newIds?: ReadonlySet<string>;
}) {
  if (items.length === 0) return null;
  return (
    <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2 xl:grid-cols-3"}`}>
      {items.slice(0, max).map((item) => (
        <article
          key={item.id}
          onClick={onOpen ? () => onOpen(item) : undefined}
          className={`relative flex overflow-hidden border border-[#f2f0ea]/10 bg-[#111113] ${onOpen ? "cursor-pointer transition-all hover:-translate-y-0.5 hover:border-[#d8ff3c]/50" : ""}`}
        >
          {newIds?.has(item.id) && (
            <span className="absolute right-2 top-2 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#0b0b0c]" style={{ background: ORANGE }}>
              New
            </span>
          )}
          {item.imageUrl && !compact && (
            // A link the café set in its dashboard; https only.
            <img src={item.imageUrl} alt="" className="h-auto w-32 shrink-0 object-cover" />
          )}
          <div className="min-w-0 p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider" style={{ color: item.kind === "tournament" ? ORANGE : LIME }}>
              {item.kind === "tournament" ? (
                <>
                  <Trophy size={12} /> Tournament
                </>
              ) : item.pinned ? (
                <>
                  <Pin size={12} /> From the café
                </>
              ) : (
                "From the café"
              )}
            </div>
            <h3 className="mt-1 text-lg font-bold leading-snug">{item.title}</h3>
            {item.when && (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-[#f2f0ea]/70">
                <CalendarDays size={13} /> {item.when}
              </p>
            )}
            {item.body && <p className={`mt-1 text-sm text-[#f2f0ea]/55 ${compact ? "line-clamp-2" : "line-clamp-3"}`}>{item.body}</p>}
          </div>
        </article>
      ))}
    </div>
  );
}

/** Everything the café has posted: the newest (or pinned) one large, tournaments, then the rest. */
export function NewsPage({
  items,
  cafeName,
  newIds,
}: {
  items: KioskNewsItem[];
  cafeName: string | null;
  newIds?: ReadonlySet<string>;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const openIndex = openId ? items.findIndex((item) => item.id === openId) : -1;
  const open = (item: KioskNewsItem) => setOpenId(item.id);
  if (items.length === 0) {
    return <p className="py-20 text-center text-[#f2f0ea]/40">Nothing new from the café right now.</p>;
  }
  const [lead, ...rest] = items;
  const tournaments = rest.filter((item) => item.kind === "tournament");
  const posts = rest.filter((item) => item.kind !== "tournament");
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-black">News</h1>
        <p className="text-[#f2f0ea]/50">Offers, events and updates from {cafeName ?? "the café"}.</p>
      </div>

      <article
        onClick={() => open(lead)}
        className={`relative grid cursor-pointer overflow-hidden border border-[#f2f0ea]/10 transition-colors hover:border-[#d8ff3c]/40 ${lead.imageUrl ? "bg-[#111113] md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : ""}`}
        style={lead.imageUrl ? undefined : { background: lead.kind === "tournament" ? "linear-gradient(110deg, #3a1608, #111113 60%)" : "linear-gradient(110deg, #23290b, #111113 60%)" }}
      >
        {lead.imageUrl && (
          // A link the café set in its dashboard; https only.
          <img src={lead.imageUrl} alt="" className="h-full max-h-80 w-full object-cover" />
        )}
        <div className="p-7 md:p-9">
          <Label item={lead} />
          <h2 className="mt-2 max-w-4xl text-3xl font-black leading-tight xl:text-4xl">{lead.title}</h2>
          {lead.when && (
            <p className="mt-2 flex items-center gap-2 text-[#f2f0ea]/75">
              <CalendarDays size={15} /> {lead.when}
            </p>
          )}
          {lead.body && <p className="mt-3 whitespace-pre-line text-[#f2f0ea]/65">{lead.body}</p>}
          {lead.kind === "tournament" && <p className="mt-4 text-sm text-[#f2f0ea]/45">Ask at the counter to sign up.</p>}
        </div>
        {newIds?.has(lead.id) && (
          <span className="absolute right-3 top-3 px-2 py-0.5 text-xs font-black uppercase tracking-wider text-[#0b0b0c]" style={{ background: ORANGE }}>
            New
          </span>
        )}
      </article>

      {tournaments.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.25em] text-[#f2f0ea]/40">Tournaments</h2>
          <NewsCards items={tournaments} max={tournaments.length} onOpen={open} newIds={newIds} />
        </section>
      )}
      {posts.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.25em] text-[#f2f0ea]/40">Earlier</h2>
          <NewsCards items={posts} max={posts.length} onOpen={open} newIds={newIds} />
        </section>
      )}

      {openIndex >= 0 && (
        <NewsDetail
          item={items[openIndex]}
          position={`${openIndex + 1} / ${items.length}`}
          onPrev={openIndex > 0 ? () => setOpenId(items[openIndex - 1].id) : null}
          onNext={openIndex < items.length - 1 ? () => setOpenId(items[openIndex + 1].id) : null}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}

/** One item in full, over the page; arrows step through the rest. */
function NewsDetail({
  item,
  position,
  onPrev,
  onNext,
  onClose,
}: {
  item: KioskNewsItem;
  position: string;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") onPrev?.();
      if (event.key === "ArrowRight") onNext?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onPrev, onNext]);

  const tournament = item.kind === "tournament";
  return (
    <div className="k-fade fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-[4vw] backdrop-blur-sm" onClick={onClose}>
      <div
        key={item.id}
        className="k-up grid w-full max-w-5xl overflow-hidden border border-[#f2f0ea]/15 bg-[#111113] shadow-2xl md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
        onClick={(event) => event.stopPropagation()}
      >
        {item.imageUrl ? (
          <img src={item.imageUrl} alt="" className="h-full max-h-[60vh] w-full object-cover" />
        ) : (
          <div
            className="flex min-h-56 items-center justify-center"
            style={{ background: tournament ? "radial-gradient(circle, #4a1c0a, #140906 70%)" : "radial-gradient(circle, #2c3410, #0f1106 70%)" }}
          >
            {tournament ? <Trophy size={88} color={ORANGE} strokeWidth={1.4} /> : <Megaphone size={88} color={LIME} strokeWidth={1.4} />}
          </div>
        )}
        <div className="flex flex-col p-8">
          <div className="flex items-start justify-between gap-4">
            <Label item={item} />
            <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center border border-[#f2f0ea]/15 text-[#f2f0ea]/60 hover:text-[#f2f0ea]">
              <X size={16} />
            </button>
          </div>
          <h2 className="mt-3 text-3xl font-black leading-tight xl:text-4xl">{item.title}</h2>
          {item.when && (
            <p className="mt-3 flex items-center gap-2 text-[#f2f0ea]/75">
              <CalendarDays size={15} /> {item.when}
            </p>
          )}
          {item.body && <p className="mt-4 whitespace-pre-line leading-relaxed text-[#f2f0ea]/65">{item.body}</p>}
          {tournament && <p className="mt-4 text-sm text-[#f2f0ea]/45">Ask at the counter to sign up.</p>}
          <div className="mt-auto flex items-center justify-between gap-3 pt-8">
            <button type="button" onClick={onClose} className="px-6 py-3 font-black text-[#0b0b0c]" style={{ background: LIME }}>
              Got it
            </button>
            <div className="flex items-center gap-2 text-sm text-[#f2f0ea]/50">
              <button type="button" disabled={!onPrev} onClick={() => onPrev?.()} aria-label="Previous" className="flex h-9 w-9 items-center justify-center border border-[#f2f0ea]/15 disabled:opacity-25">
                ‹
              </button>
              <span className="font-mono">{position}</span>
              <button type="button" disabled={!onNext} onClick={() => onNext?.()} aria-label="Next" className="flex h-9 w-9 items-center justify-center border border-[#f2f0ea]/15 disabled:opacity-25">
                ›
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Label({ item }: { item: KioskNewsItem }) {
  return (
    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: item.kind === "tournament" ? ORANGE : LIME }}>
      {item.kind === "tournament" ? <Trophy size={13} /> : item.pinned ? <Pin size={13} /> : <Megaphone size={13} />}
      {item.kind === "tournament" ? "Tournament" : "From the café"}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------

/**
 * This session's chat with the counter. Polls fast while the drawer is open,
 * slowly otherwise; empty while locked, so a new customer starts clean.
 */
export function useKioskChat(api: FeedApi, secondsPlayed: number | null, active: boolean, open: boolean) {
  const [messages, setMessages] = useState<KioskMessage[]>([]);
  const [seenStaff, setSeenStaff] = useState(0);
  // Read when a request goes out; it changes every second.
  const played = useRef(secondsPlayed);
  useEffect(() => {
    played.current = secondsPlayed;
  }, [secondsPlayed]);

  const load = useCallback(
    async (markRead: boolean) => {
      try {
        const data = (await api("messages", { secondsPlayed: played.current, markRead })) as { messages?: KioskMessage[] };
        setMessages(data.messages ?? []);
      } catch {
        // Keep what we had.
      }
    },
    [api]
  );

  useEffect(() => {
    if (!active) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- a locked PC shows no chat
      setMessages([]);
      setSeenStaff(0);
      return;
    }
    void load(open);
    const timer = window.setInterval(() => void load(open), open ? 4000 : 15_000);
    return () => window.clearInterval(timer);
  }, [active, open, load]);

  const staffCount = messages.filter((m) => m.sender === "staff").length;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opening the drawer is reading them
    if (open) setSeenStaff(staffCount);
  }, [open, staffCount]);

  const send = useCallback(
    async (text: string) => {
      const data = (await api("send", { body: text, secondsPlayed: played.current })) as { messages?: KioskMessage[] };
      setMessages(data.messages ?? []);
    },
    [api]
  );

  const unread = Math.max(0, staffCount - seenStaff);
  const latestStaff = [...messages].reverse().find((m) => m.sender === "staff") ?? null;
  return { messages, unread, latestStaff, send };
}

export function ChatButton({ unread, onClick }: { unread: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative flex items-center gap-1.5 border border-[#f2f0ea]/12 px-3 py-1.5 text-sm font-semibold hover:border-[#d8ff3c]/50"
    >
      <MessageCircle size={14} />
      Help
      {unread > 0 && (
        <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-black text-[#0b0b0c]" style={{ background: ORANGE }}>
          {unread}
        </span>
      )}
    </button>
  );
}

export function ChatDrawer({
  messages,
  onSend,
  onClose,
  stationLabel,
}: {
  messages: KioskMessage[];
  onSend: (text: string) => Promise<void>;
  onClose: () => void;
  stationLabel: string;
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const send = async (text: string) => {
    if (!text.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      await onSend(text);
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/50" onClick={onClose}>
      <aside className="flex h-full w-full max-w-md flex-col border-l border-[#f2f0ea]/10 bg-[#0f0f11]" onClick={(e) => e.stopPropagation()}>
        <header className="flex items-center justify-between border-b border-[#f2f0ea]/10 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold">Message the counter</h2>
            <p className="text-xs text-[#f2f0ea]/45">Staff see it on their screen with {stationLabel}.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close">
            <X size={20} className="text-[#f2f0ea]/60" />
          </button>
        </header>

        <div className="flex-1 space-y-2 overflow-y-auto px-5 py-4">
          {messages.length === 0 ? (
            <p className="pt-6 text-center text-sm text-[#f2f0ea]/40">Need something? Tap a message below or type your own.</p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`flex ${m.sender === "customer" ? "justify-end" : "justify-start"}`}>
                <div
                  className="max-w-[85%] whitespace-pre-wrap px-3 py-2 text-sm"
                  style={m.sender === "customer" ? { background: LIME, color: "#0b0b0c" } : { background: "rgba(242,240,234,0.08)" }}
                >
                  {m.sender === "staff" && <div className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-[#f2f0ea]/45">Staff</div>}
                  {m.body}
                </div>
              </div>
            ))
          )}
          <div ref={bottom} />
        </div>

        <div className="border-t border-[#f2f0ea]/10 px-5 py-4">
          <div className="mb-3 flex flex-wrap gap-2">
            {QUICK_MESSAGES.map((text) => (
              <button
                key={text}
                type="button"
                disabled={sending}
                onClick={() => send(text)}
                className="border border-[#f2f0ea]/15 px-2.5 py-1.5 text-xs text-[#f2f0ea]/75 hover:border-[#d8ff3c]/50 hover:text-[#f2f0ea] disabled:opacity-40"
              >
                {text}
              </button>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void send(draft);
            }}
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={MAX_MESSAGE_LENGTH}
              placeholder="Type a message…"
              autoFocus
              className="flex-1 border border-[#f2f0ea]/12 bg-[#111113] px-3 py-2.5 text-sm outline-none focus:border-[#d8ff3c]/60"
            />
            <button type="submit" disabled={!draft.trim() || sending} className="px-4 text-[#0b0b0c] disabled:opacity-40" style={{ background: LIME }} aria-label="Send">
              <Send size={16} />
            </button>
          </form>
          {error && (
            <p className="mt-2 text-xs" style={{ color: ORANGE }}>
              {error}
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}

/** A staff reply that arrived while the drawer was shut. */
export function ReplyToast({ message, onOpen }: { message: KioskMessage; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="fixed right-[2vw] top-[11vh] z-30 max-w-sm border border-[#d8ff3c]/40 bg-[#111113]/95 px-5 py-4 text-left shadow-2xl"
    >
      <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: LIME }}>
        Staff replied
      </div>
      <div className="mt-1 line-clamp-3 text-sm">{message.body}</div>
    </button>
  );
}
