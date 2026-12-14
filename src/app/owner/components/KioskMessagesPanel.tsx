'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import { ownerApi } from '../ownerApi';

type Thread = {
  stationName: string;
  unread: number;
  lastAt: string;
  messages: { id: string; sender: string; body: string; createdAt: string }[];
};

const QUICK_REPLIES = ['On my way', 'Coming in 2 minutes', 'Sorted - try again now'];

/**
 * Chat with customers at the PCs. Shows while a conversation from the last
 * 12 hours had a message in the last 30 minutes, or is unread.
 */
export function KioskMessagesPanel({ cafeId }: { cafeId?: string | null }) {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const lastSeenUnread = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (!cafeId) return;
    try {
      const res = await fetch(`/api/owner/kiosk-messages?cafeId=${encodeURIComponent(cafeId)}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { threads?: Thread[] };
      const next = data.threads ?? [];
      const unread = next.reduce((sum, t) => sum + t.unread, 0);
      if (lastSeenUnread.current !== null && unread > lastSeenUnread.current) beep();
      lastSeenUnread.current = unread;
      setThreads(next);
      setNow(Date.now());
    } catch {
      // Try again on the next tick.
    }
  }, [cafeId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- polling: state is set from the response; the rule cannot see past `await`
    void load();
    const timer = window.setInterval(() => void load(), 10_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const recent = threads.filter((t) => t.unread > 0 || now - new Date(t.lastAt).getTime() < 30 * 60 * 1000);
  if (recent.length === 0) return null;

  const openThread = async (stationName: string) => {
    setOpen(open === stationName ? null : stationName);
    setError(null);
    const thread = threads.find((t) => t.stationName === stationName);
    if (thread && thread.unread > 0 && cafeId) {
      await ownerApi('/api/owner/kiosk-messages', {
        method: 'POST',
        body: { cafeId, stationName, action: 'read' },
      }).catch(() => undefined);
      void load();
    }
  };

  const send = async (stationName: string, text: string) => {
    if (!cafeId || !text.trim()) return;
    setError(null);
    try {
      await ownerApi('/api/owner/kiosk-messages', {
        method: 'POST',
        body: { cafeId, stationName, body: text },
        fallbackMessage: 'Could not send',
      });
      setDraft('');
      void load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send');
    }
  };

  const totalUnread = recent.reduce((sum, t) => sum + t.unread, 0);

  return (
    <section className="border border-[#f2f0ea]/10 bg-[#111113] p-4" style={{ borderLeft: `2px solid ${totalUnread ? '#ff5c2b' : '#f2f0ea33'}` }}>
      <div className="mb-3 flex items-center gap-2">
        <MessageCircle size={15} className={totalUnread ? 'text-[#ff5c2b]' : 'text-[#f2f0ea]/50'} />
        <span className="font-mono text-[10.5px] tracking-[0.18em]" style={{ color: totalUnread ? '#ff5c2b' : 'rgba(242,240,234,0.5)' }}>
          {totalUnread ? `${totalUnread} NEW MESSAGE${totalUnread > 1 ? 'S' : ''} FROM PCS` : 'MESSAGES FROM PCS'}
        </span>
      </div>

      <div className="space-y-2">
        {recent.map((thread) => {
          const last = thread.messages[thread.messages.length - 1];
          const isOpen = open === thread.stationName;
          return (
            <div key={thread.stationName} className="border border-[#f2f0ea]/10 bg-black/20">
              <button type="button" onClick={() => openThread(thread.stationName)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left">
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-[#f2f0ea]">{thread.stationName.toUpperCase()}</div>
                  {!isOpen && last && (
                    <div className="truncate text-[11px] text-[#f2f0ea]/50">
                      {last.sender === 'staff' ? 'You: ' : ''}
                      {last.body}
                    </div>
                  )}
                </div>
                {thread.unread > 0 && (
                  <span className="bg-[#ff5c2b] px-1.5 font-mono text-[10px] font-bold text-[#0b0b0c]">{thread.unread}</span>
                )}
              </button>

              {isOpen && (
                <div className="border-t border-[#f2f0ea]/10 px-3 py-2">
                  <div className="max-h-56 space-y-1.5 overflow-y-auto">
                    {thread.messages.map((m) => (
                      <div key={m.id} className={`flex ${m.sender === 'staff' ? 'justify-end' : 'justify-start'}`}>
                        <span
                          className="max-w-[85%] whitespace-pre-wrap px-2.5 py-1.5 text-[12px]"
                          style={m.sender === 'staff' ? { background: '#d8ff3c', color: '#0b0b0c' } : { background: 'rgba(242,240,234,0.08)', color: '#f2f0ea' }}
                        >
                          {m.body}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {QUICK_REPLIES.map((q) => (
                      <button key={q} type="button" onClick={() => send(thread.stationName, q)} className="border border-[#f2f0ea]/15 px-2 py-1 text-[11px] text-[#f2f0ea]/70 hover:text-[#d8ff3c]">
                        {q}
                      </button>
                    ))}
                  </div>
                  <form
                    className="mt-2 flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void send(thread.stationName, draft);
                    }}
                  >
                    <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={500} placeholder="Reply…" className="flex-1 border border-[#f2f0ea]/10 bg-black/20 px-2.5 py-1.5 text-[12px] text-[#f2f0ea]" />
                    <button type="submit" disabled={!draft.trim()} className="bg-[#d8ff3c] px-2.5 text-[#0b0b0c] disabled:opacity-40" aria-label="Send reply">
                      <Send size={13} />
                    </button>
                  </form>
                  {error && <p className="mt-1 text-[11px] text-[#ff5c2b]">{error}</p>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
    osc.onended = () => void ctx.close();
  } catch {
    // No sound is fine.
  }
}
