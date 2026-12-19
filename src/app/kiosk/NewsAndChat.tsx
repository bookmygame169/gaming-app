"use client";

import { Notice } from "./Notice";

import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, Megaphone, MessageCircle, Pin, Trophy, X } from "lucide-react";
import { daysUntilLabel, eventDayParts, todayInIndiaIso, type KioskMessage, type KioskNewsItem } from "@/lib/kioskNews";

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

/** Art for a tournament's game, when this PC has a cover for it. */
export type GameArt = (game: string) => { cover: string | null; hero: string | null } | null;

/**
 * A post's picture: the café's own, else the art of a game it mentions
 * (when this PC has that game's art), else none.
 */
function postPicture(item: KioskNewsItem, art: GameArt | undefined): string | null {
  if (item.imageUrl) return item.imageUrl;
  if (!art) return null;
  const found = art(item.game ?? "") ?? art(`${item.title} ${item.body ?? ""}`);
  return found?.hero ?? found?.cover ?? null;
}

/** "Sun 20 Dec · 6:00 PM", or what the café wrote when it cannot be read. */
function seats(item: KioskNewsItem) {
  if (item.capacity == null || item.entered == null || item.capacity <= 0) return item.status;
  return `${item.status ?? "Tournament"} · ${Math.max(0,item.capacity-item.entered)} of ${item.capacity} seats left`;
}

function whenText(item: KioskNewsItem): string | null {
  const parts = eventDayParts(item.date);
  if (!parts) {
    const published = new Date(item.createdAt);
    return item.when ?? (Number.isFinite(published.getTime())
      ? published.toLocaleDateString("en-IN", {day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"})
      : null);
  }
  return [`${parts.weekday} ${parts.day} ${parts.month}`, item.time].filter(Boolean).join(" · ");
}

/** The tournament's own description, without the game and prize already shown as chips. */
function tournamentNote(item: KioskNewsItem): string | null {
  if (item.date === undefined) return item.body;
  return (
    (item.body ?? "")
      .split(" · ")
      .filter((part) => part !== item.game && !(item.prize && part.includes(item.prize)))
      .join(" · ") || null
  );
}

function NewBadge({ large = false }: { large?: boolean }) {
  return (
    <span
      className={`absolute right-3 top-3 z-10 font-black uppercase tracking-wider text-[#0b0b0c] ${large ? "px-2 py-0.5 text-xs" : "px-1.5 py-0.5 text-[10px]"}`}
      style={{ background: ORANGE }}
    >
      New
    </span>
  );
}

/** A tournament: date block, name, game and prize, and how long until it starts. */
function TournamentCard({
  item,
  today,
  art,
  onOpen,
  isNew,
  large = false,
}: {
  item: KioskNewsItem;
  today: string;
  art: GameArt | undefined;
  onOpen?: () => void;
  isNew: boolean;
  large?: boolean;
}) {
  const parts = eventDayParts(item.date);
  const countdown = daysUntilLabel(item.date, today);
  const picture = item.game && art ? art(item.game) : null;
  const backdrop = picture?.hero ?? picture?.cover ?? null;
  const note = tournamentNote(item);
  return (
    <article
      onClick={onOpen}
      className={`group relative flex overflow-hidden border border-[#ff5c2b]/25 bg-[#120c0a] ${onOpen ? "cursor-pointer transition-all hover:-translate-y-0.5 hover:border-[#ff5c2b]/70" : ""}`}
    >
      {backdrop && (
        <>
          <img src={backdrop} alt="" className="absolute inset-0 h-full w-full object-cover opacity-55 transition-transform duration-500 group-hover:scale-105" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#120c0a] via-[#120c0a]/80 to-[#120c0a]/10" />
        </>
      )}
      {isNew && <NewBadge />}
      <div
        className={`relative flex shrink-0 flex-col items-center justify-center border-r border-[#ff5c2b]/25 bg-[#ff5c2b]/10 ${large ? "w-28" : "w-20"}`}
      >
        {parts ? (
          <>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#ff5c2b]">{parts.weekday}</span>
            <span className={`font-black leading-none ${large ? "text-5xl" : "text-4xl"}`}>{parts.day}</span>
            <span className="text-xs font-bold uppercase tracking-wider text-[#b5b3ac]">{parts.month}</span>
          </>
        ) : (
          <Trophy size={28} color={ORANGE} />
        )}
      </div>
      <div className={`relative min-w-0 flex-1 ${large ? "p-6" : "p-4"}`}>
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: ORANGE }}>
          <Trophy size={12} /> Tournament
          {countdown && <span className="bg-[#ff5c2b] px-1.5 py-0.5 text-[10px] text-[#0b0b0c]">{countdown}</span>}
        </div>
        <h3 className={`mt-1.5 font-black leading-tight ${large ? "text-2xl" : "text-lg"}`}>{item.title}</h3>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          {item.game && <span className="border border-white/15 bg-black/30 px-2 py-0.5 font-semibold text-white/80">{item.game}</span>}
          {item.prize && (
            <span className="border border-[#d8ff3c]/40 bg-[#d8ff3c]/10 px-2 py-0.5 font-bold" style={{ color: LIME }}>
              Prize {item.prize}
            </span>
          )}
          {item.time && parts && (
            <span className="flex items-center gap-1 text-white/60">
              <CalendarDays size={12} /> {item.time}
            </span>
          )}
          {seats(item) && <span>{seats(item)}</span>}
          {!parts && item.when && <span className="text-white/60">{item.when}</span>}
        </div>
        {note && <p className={`mt-2 text-sm text-[#b5b3ac] ${large ? "line-clamp-3" : "line-clamp-2"}`}>{note}</p>}
      </div>
    </article>
  );
}

/** A post: its picture, or a designed panel when it has none. */
function PostCard({
  item,
  onOpen,
  isNew,
  compact,
  art,
}: {
  item: KioskNewsItem;
  onOpen?: () => void;
  isNew: boolean;
  compact: boolean;
  art?: GameArt;
}) {
  const picture = postPicture(item, art);
  return (
    <article
      onClick={onOpen}
      className={`group relative flex overflow-hidden border border-[#232327] bg-[#111113] ${onOpen ? "cursor-pointer transition-all hover:-translate-y-0.5 hover:border-[#d8ff3c]/50" : ""}`}
    >
      {isNew && <NewBadge />}
      {!compact &&
        (picture ? (
          // The café's link (https only), or the art of the game it mentions.
          <img src={picture} alt="" className="w-32 shrink-0 object-cover" />
        ) : (
          <div className="flex w-20 shrink-0 items-center justify-center border-r border-[#f2f0ea]/[0.07] bg-[radial-gradient(circle,#2c3410,#111113_75%)]">
            {item.pinned ? <Pin size={24} color={LIME} /> : <Megaphone size={24} color={LIME} />}
          </div>
        ))}
      <div className="min-w-0 flex-1 p-4">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider" style={{ color: LIME }}>
          From the café
        </div>
        <h3 className="mt-1 text-lg font-bold leading-snug">{item.title}</h3>
        {item.body && <p className={`mt-1 text-sm text-[#b5b3ac] ${compact ? "line-clamp-2" : "line-clamp-3"}`}>{item.body}</p>}
      </div>
    </article>
  );
}

export function NewsCards({
  items,
  max = 3,
  compact = false,
  onOpen,
  newIds,
  art,
}: {
  items: KioskNewsItem[];
  max?: number;
  compact?: boolean;
  /** Makes each card open the item in full. */
  onOpen?: (item: KioskNewsItem) => void;
  /** Items that arrived since the customer last looked: marked "New". */
  newIds?: ReadonlySet<string>;
  art?: GameArt;
}) {
  if (items.length === 0) return null;
  const shown = items.slice(0, max);
  const today = todayInIndiaIso();
  // As many columns as cards, up to three, so a short list never leaves a gap.
  const columns = compact ? "grid-cols-1" : shown.length >= 3 ? "md:grid-cols-2 xl:grid-cols-3" : shown.length === 2 ? "md:grid-cols-2" : "";
  return (
    <div className={`grid grid-cols-1 gap-3 ${columns}`}>
      {shown.map((item) =>
        item.kind === "tournament" ? (
          <TournamentCard key={item.id} item={item} today={today} art={art} onOpen={onOpen ? () => onOpen(item) : undefined} isNew={newIds?.has(item.id) ?? false} />
        ) : (
          <PostCard key={item.id} item={item} onOpen={onOpen ? () => onOpen(item) : undefined} isNew={newIds?.has(item.id) ?? false} compact={compact} art={art} />
        )
      )}
    </div>
  );
}

/** Everything the café has posted: the top post large, what is coming up beside it, then the rest. */
export function NewsPage({
  initialId=null, onRead, items,
  cafeName,
  newIds,
  art,
}: {
  initialId?:string|null; onRead?:(id:string)=>void; items: KioskNewsItem[];
  cafeName: string | null;
  newIds?: ReadonlySet<string>;
  art?: GameArt;
}) {
  const [openId, setOpenId] = useState<string | null>(initialId);
  useEffect(()=>{if(openId)onRead?.(openId)},[openId,onRead]);
  const openIndex = openId ? items.findIndex((item) => item.id === openId) : -1;
  const open = (item: KioskNewsItem) => setOpenId(item.id);
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center py-24 text-center">
        <span className="flex h-16 w-16 items-center justify-center border border-[#232327]">
          <Megaphone size={28} className="text-[#f2f0ea]/30" />
        </span>
        <p className="mt-4 text-lg font-bold">Nothing new right now</p>
        <p className="mt-1 text-[#9b9a94]">Offers and tournaments from {cafeName ?? "the café"} show up here.</p>
      </div>
    );
  }
  const today = todayInIndiaIso();
  // Soonest first: tomorrow's league above next week's cup.
  const tournaments = items
    .filter((item) => item.kind === "tournament")
    .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
  const posts = items.filter((item) => item.kind !== "tournament");
  const [lead, ...rest] = posts;
  const sideBySide = tournaments.length > 0 && posts.length > 0;
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-[clamp(2.2rem,2.7vw,3.25rem)] uppercase leading-none" style={{ fontStretch: "120%" }}>News</h1>
          <p className="text-[#9b9a94]">Offers, events and updates from {cafeName ?? "the café"}.</p>
        </div>
        <p className="text-sm text-[#9b9a94]">
          {posts.length} update{posts.length === 1 ? "" : "s"} · {tournaments.length} tournament{tournaments.length === 1 ? "" : "s"}
        </p>
      </div>

      <div className={`grid gap-6 ${sideBySide ? "xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""}`}>
        {lead && (
          <div className="space-y-6">
            <article
              role="button" tabIndex={0} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open(lead)}}} onClick={() => open(lead)}
              className="group relative flex min-h-[22rem] cursor-pointer flex-col justify-end overflow-hidden border border-[#232327] transition-colors hover:border-[#d8ff3c]/40"
              style={{ background: "radial-gradient(120% 120% at 100% 0%, #2c3410, #111113 60%)" }}
            >
              {postPicture(lead, art) ? (
                <>
                  {/* The café's link (https only), or the art of the game it mentions. */}
                  <img src={postPicture(lead, art)!} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60 transition-transform duration-700 group-hover:scale-105" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent" />
                </>
              ) : (
                <div aria-hidden className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#d8ff3c]/10 blur-3xl" />
              )}
              {newIds?.has(lead.id) && <NewBadge large />}
              <div className="relative p-8">
                <Label item={lead} />
                <h2 className="mt-2 max-w-3xl text-balance text-4xl font-black leading-tight xl:text-5xl">{lead.title}</h2>
                {lead.body && <p className="mt-3 max-w-2xl whitespace-pre-line text-lg text-[#f2f0ea]/70">{lead.body}</p>}
                <p className="mt-5 text-sm font-bold" style={{ color: LIME }}>
                  Read more →
                </p>
              </div>
            </article>

            {rest.length > 0 && (
              <section>
                <h2 className="mb-3 k-display k-h2 text-[1.4rem] uppercase leading-none text-[#f2f0ea]">More from the café</h2>
                <NewsCards items={rest} max={rest.length} onOpen={open} newIds={newIds} art={art} />
              </section>
            )}
          </div>
        )}

        {tournaments.length > 0 && (
          <section>
            <h2 className="mb-3 flex items-center gap-2 k-display k-h2 text-[1.4rem] uppercase leading-none text-[#f2f0ea]">
              <Trophy size={14} color={ORANGE} /> Coming up
            </h2>
            <div className={`grid gap-3 ${sideBySide ? "" : "md:grid-cols-2"}`}>
              {tournaments.map((item) => (
                <TournamentCard key={item.id} item={item} today={today} art={art} onOpen={() => open(item)} isNew={newIds?.has(item.id) ?? false} large />
              ))}
            </div>
            <p className="mt-3 text-sm text-[#9b9a94]">Sign up at the counter. Ask staff about teams and rules.</p>
          </section>
        )}
      </div>

      {openIndex >= 0 && (
        <NewsDetail
          item={items[openIndex]}
          position={`${openIndex + 1} / ${items.length}`}
          art={art}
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
  art,
}: {
  item: KioskNewsItem;
  position: string;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
  onClose: () => void;
  art?: GameArt;
}) {
  const picture = postPicture(item, art);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") onPrev?.();
      if (event.key === "ArrowRight") onNext?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onPrev, onNext]);

  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const node=dialog.current;
    node?.showModal();
    return ()=>node?.close();
  },[]);
  const tournament = item.kind === "tournament";
  return (
    <dialog ref={dialog} aria-label={item.title} onCancel={onClose} className="m-auto h-dvh max-h-none w-screen max-w-none text-white k-fade fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-[4vw] backdrop-blur-sm" onClick={onClose}>
      <div
        key={item.id}
        className="k-up grid h-[min(36rem,90dvh)] w-full max-w-5xl overflow-hidden border border-[#2a2a2e] bg-[#111113] shadow-2xl md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
        onClick={(event) => event.stopPropagation()}
      >
        {picture ? (
          <img src={picture} alt="" className="h-full w-full object-cover" />
        ) : (
          <div
            className="flex min-h-56 items-center justify-center"
            style={{ background: tournament ? "radial-gradient(circle, #4a1c0a, #140906 70%)" : "radial-gradient(circle, #2c3410, #0f1106 70%)" }}
          >
            {tournament ? <Trophy size={88} color={ORANGE} strokeWidth={1.4} /> : <Megaphone size={88} color={LIME} strokeWidth={1.4} />}
          </div>
        )}
        <div className="flex min-h-0 flex-col overflow-y-auto p-8">
          <div className="flex items-start justify-between gap-4">
            <Label item={item} />
            <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center border border-[#2a2a2e] text-[#b5b3ac] hover:text-[#f2f0ea]">
              <X size={16} />
            </button>
          </div>
          <h2 className="mt-3 text-3xl font-black leading-tight xl:text-4xl">{item.title}</h2>
          {whenText(item) && (
            <p className="mt-3 flex items-center gap-2 text-[#f2f0ea]/75">
              <CalendarDays size={15} /> {whenText(item)}
            </p>
          )}
          {(item.game || item.prize) && (
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              {item.game && <span className="border border-white/15 px-2.5 py-1 font-semibold text-white/80">{item.game}</span>}
              {item.prize && (
                <span className="border border-[#d8ff3c]/40 bg-[#d8ff3c]/10 px-2.5 py-1 font-bold" style={{ color: LIME }}>
                  Prize {item.prize}
                </span>
              )}
            </div>
          )}
          {(tournament ? tournamentNote(item) : item.body) && (
            <p className="mt-4 whitespace-pre-line leading-relaxed text-[#b5b3ac]">{tournament ? tournamentNote(item) : item.body}</p>
          )}
          {tournament && <>
            <p className="mt-4 capitalize">{seats(item)}</p>
            <p className="mt-2 text-sm text-[#9b9a94]">Contact the counter for entry, fees and rules.</p>
          </>}
          <div className="mt-auto flex items-center justify-between gap-3 pt-8">
            <button type="button" onClick={onClose} className="px-6 py-3 font-black uppercase tracking-wide text-[#0b0b0c]" style={{ background: LIME }}>
              Got it
            </button>
            <div className="flex items-center gap-2 text-sm text-[#9b9a94]">
              <button type="button" disabled={!onPrev} onClick={() => onPrev?.()} aria-label="Previous" className="flex h-11 w-11 items-center justify-center border border-[#2a2a2e] disabled:opacity-25">
                ‹
              </button>
              <span className="font-mono">{position}</span>
              <button type="button" disabled={!onNext} onClick={() => onNext?.()} aria-label="Next" className="flex h-11 w-11 items-center justify-center border border-[#2a2a2e] disabled:opacity-25">
                ›
              </button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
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
export function useKioskChat(api: FeedApi, secondsPlayed: () => number | null, active: boolean, open: boolean) {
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
        const data = (await api("messages", { secondsPlayed: played.current(), markRead })) as { messages?: KioskMessage[] };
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
      const data = (await api("send", { body: text, secondsPlayed: played.current() })) as { messages?: KioskMessage[] };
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
      aria-label={unread > 0 ? `Help, ${unread} new` : "Help"}
      title="Help"
      className="relative flex h-[3.05rem] w-[3.05rem] items-center justify-center border border-[#2a2a2e] text-[#9b9a94] transition-colors hover:bg-[#1c1c20] hover:text-[#f2f0ea]"
    >
      <MessageCircle size={21} />
      {unread > 0 && (
        <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center px-1 text-[11px] font-black text-[#0b0b0c]" style={{ background: ORANGE }}>
          {unread}
        </span>
      )}
    </button>
  );
}

/** A staff reply that arrived while the drawer was shut. */
export function ReplyToast({ message, onOpen }: { message: KioskMessage; onOpen: () => void }) {
  return (
    <Notice label="Café counter" title="Staff replied" icon={<MessageCircle size={24} />}>
      <button type="button" className="bmg-notice-reply" onClick={onOpen}>
        <span className="line-clamp-3">{message.body}</span>
        <span>Open chat →</span>
      </button>
    </Notice>
  );
}
