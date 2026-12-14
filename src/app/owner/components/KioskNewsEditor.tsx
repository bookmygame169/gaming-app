'use client';

import { useCallback, useEffect, useState } from 'react';
import { Megaphone, Pin, Plus, Trash2 } from 'lucide-react';
import { ownerApi } from '../ownerApi';

type Post = {
  id: string;
  title: string;
  body: string | null;
  image_url: string | null;
  pinned: boolean;
  expires_at: string | null;
  created_at: string;
};

const inputClass = 'w-full border border-[#f2f0ea]/10 bg-black/20 px-2.5 py-2 text-[12px] text-[#f2f0ea]';

/**
 * Posts shown in the News section of every PC's kiosk: offers, events,
 * notices. Upcoming tournaments appear there by themselves.
 */
export function KioskNewsEditor({ cafeId }: { cafeId: string }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [pinned, setPinned] = useState(false);
  const [endsOn, setEndsOn] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState(() => Date.now());

  const load = useCallback(async () => {
    const res = await fetch(`/api/owner/kiosk-news?cafeId=${encodeURIComponent(cafeId)}`, { credentials: 'include' });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setPosts(data.posts ?? []);
      setLoadedAt(Date.now());
    }
  }, [cafeId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open: state is set from the response; the rule cannot see past `await`
    void load();
  }, [load]);

  const add = async () => {
    setSaving(true);
    setError(null);
    try {
      await ownerApi('/api/owner/kiosk-news', {
        method: 'POST',
        body: {
          cafeId,
          title,
          body,
          imageUrl,
          pinned,
          // The end of that day, India time.
          expiresAt: endsOn ? `${endsOn}T23:59:59+05:30` : null,
        },
        fallbackMessage: 'Could not post',
      });
      setTitle('');
      setBody('');
      setImageUrl('');
      setPinned(false);
      setEndsOn('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await ownerApi(`/api/owner/kiosk-news?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        fallbackMessage: 'Could not delete',
      });
      setPosts((prev) => prev.filter((post) => post.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete');
    }
  };

  const expired = (post: Post) => !!post.expires_at && new Date(post.expires_at).getTime() < loadedAt;

  return (
    <section className="border border-[#f2f0ea]/10 bg-[#111113] p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center bg-[#d8ff3c]/15">
          <Megaphone size={15} className="text-[#d8ff3c]" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-[#f2f0ea]">News on the PCs</h3>
          <p className="text-[11px] text-[#f2f0ea]/40">
            Offers and notices on every PC&apos;s new kiosk screen. Upcoming tournaments show by themselves.
          </p>
        </div>
      </div>

      <div className="space-y-2 border border-[#f2f0ea]/10 p-3">
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Title (e.g. Happy hours: 20% off before 4 pm)" className={inputClass} />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} rows={2} placeholder="Details (optional)" className={inputClass} />
        <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="Picture link (optional, https://…)" className={inputClass} />
        <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#f2f0ea]/60">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} /> Pin to the top
          </label>
          <label className="flex items-center gap-1.5">
            Show until
            <input type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} className="border border-[#f2f0ea]/10 bg-black/20 px-2 py-1 text-[#f2f0ea]" />
          </label>
          <button
            type="button"
            onClick={add}
            disabled={saving || !title.trim()}
            className="ml-auto inline-flex items-center gap-1.5 bg-[#d8ff3c] px-3 py-1.5 text-[12px] font-bold text-[#0b0b0c] disabled:opacity-40"
          >
            <Plus size={13} /> {saving ? 'Posting…' : 'Post'}
          </button>
        </div>
        {error && <p className="text-[12px] text-[#ff5c2b]">{error}</p>}
      </div>

      {posts.length > 0 && (
        <ul className="mt-3 space-y-2">
          {posts.map((post) => (
            <li key={post.id} className="flex items-start justify-between gap-3 border border-[#f2f0ea]/10 px-3 py-2" style={{ opacity: expired(post) ? 0.45 : 1 }}>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#f2f0ea]">
                  {post.pinned && <Pin size={11} className="text-[#d8ff3c]" />}
                  {post.title}
                </div>
                {post.body && <p className="mt-0.5 line-clamp-2 text-[11px] text-[#f2f0ea]/50">{post.body}</p>}
                <p className="mt-0.5 font-mono text-[10px] text-[#f2f0ea]/35">
                  {expired(post)
                    ? 'Ended'
                    : post.expires_at
                      ? `Until ${new Date(post.expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
                      : 'No end date'}
                </p>
              </div>
              <button type="button" onClick={() => remove(post.id)} aria-label="Delete post" className="text-[#f2f0ea]/40 hover:text-[#ff5c2b]">
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
