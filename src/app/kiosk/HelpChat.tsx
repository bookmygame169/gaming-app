"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle } from "lucide-react";
import type { KioskMessage } from "@/lib/kioskNews";
import { ORANGE } from "@/lib/brandColors";
import { Notice } from "./Notice";

/** Calls /api/stations/kiosk-feed (or the demo). Throws with the server's message. */
export type ChatApi = (action: "messages" | "send", body?: Record<string, unknown>) => Promise<unknown>;

/**
 * This session's chat with the counter. Polls fast while the drawer is open,
 * slowly otherwise; empty while locked, so a new customer starts clean.
 */
export function useKioskChat(api: ChatApi, secondsPlayed: () => number | null, open: boolean) {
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
     
    void load(open);
    const timer = window.setInterval(() => void load(open), open ? 4000 : 15_000);
    return () => window.clearInterval(timer);
  }, [open, load]);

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
