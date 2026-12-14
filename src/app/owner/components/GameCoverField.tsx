'use client';

import { useRef, useState } from 'react';
import { Check, ImageOff, Link2, Loader2, Search, Upload, X } from 'lucide-react';
import { uploadCafeImage } from '../utils/uploads';
import type { CoverCandidate } from '@/lib/gameCovers';

export type CoverSearch = { results: CoverCandidate[]; best: number | null };

export async function searchGameCovers(cafeId: string, query: string): Promise<CoverSearch> {
  const res = await fetch(
    `/api/owner/game-covers?cafeId=${encodeURIComponent(cafeId)}&q=${encodeURIComponent(query)}`,
    { credentials: 'include' }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not search covers');
  return { results: Array.isArray(data.results) ? data.results : [], best: data.best ?? null };
}

/**
 * One game's cover in the PC game menu editor: what it is now, and three ways
 * to change it - pick from Steam, upload a picture, or paste a link.
 */
export function GameCoverField({
  cafeId,
  gameName,
  value,
  onChange,
}: {
  cafeId: string;
  gameName: string;
  value: string;
  onChange: (url: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CoverCandidate[] | null>(null);
  const [busy, setBusy] = useState<'search' | 'upload' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showLink, setShowLink] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const search = async (term: string) => {
    if (!term.trim()) return;
    setBusy('search');
    setError(null);
    try {
      const found = await searchGameCovers(cafeId, term.trim());
      setResults(found.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not search covers');
      setResults(null);
    } finally {
      setBusy(null);
    }
  };

  const openPicker = () => {
    const term = gameName.trim();
    setOpen(true);
    setQuery(term);
    setResults(null);
    if (term) void search(term);
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy('upload');
    setError(null);
    try {
      const { url } = await uploadCafeImage(cafeId, file, 'cover');
      onChange(url);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload that image');
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="flex gap-3">
      <div className="relative aspect-[2/3] w-16 shrink-0 overflow-hidden border border-[#f2f0ea]/10 bg-black/30">
        {value ? (
          <img src={value} alt={`${gameName || 'Game'} cover`} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[#f2f0ea]/25">
            <ImageOff size={16} />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold text-[#f2f0ea]/55">
            {value ? 'Kiosk cover set' : 'No cover yet'}
          </span>
          <button
            type="button"
            onClick={openPicker}
            disabled={!gameName.trim()}
            className="inline-flex items-center gap-1 border border-[#d8ff3c]/40 px-2 py-1 text-[11px] font-bold text-[#d8ff3c] hover:bg-[#d8ff3c]/10 disabled:opacity-40"
          >
            <Search size={11} /> Find cover
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy === 'upload'}
            className="inline-flex items-center gap-1 border border-[#f2f0ea]/15 px-2 py-1 text-[11px] font-semibold text-[#f2f0ea]/70 hover:border-[#f2f0ea]/35"
          >
            {busy === 'upload' ? <Loader2 size={11} className="animate-spin" /> : <Upload size={11} />} Upload
          </button>
          <button
            type="button"
            onClick={() => setShowLink((v) => !v)}
            className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] text-[#f2f0ea]/45 hover:text-[#f2f0ea]/75"
          >
            <Link2 size={11} /> Link
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] text-[#f2f0ea]/45 hover:text-[#ff5c2b]"
            >
              <X size={11} /> Remove
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => upload(e.target.files?.[0])}
          />
        </div>

        {showLink && (
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="https://… (portrait works best)"
            className="mt-2 w-full border border-[#f2f0ea]/10 bg-black/20 px-2.5 py-1.5 text-[12px] text-[#f2f0ea]"
          />
        )}

        {error && !open && <p className="mt-1.5 text-[11px] text-[#ff5c2b]">{error}</p>}

        {open && (
          <div className="mt-2 border border-[#f2f0ea]/10 bg-black/30 p-2.5">
            <form
              className="flex gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                void search(query);
              }}
            >
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Steam"
                className="min-w-0 flex-1 border border-[#f2f0ea]/10 bg-black/20 px-2.5 py-1.5 text-[12px] text-[#f2f0ea]"
              />
              <button type="submit" className="bg-[#d8ff3c] px-2.5 text-[11px] font-bold text-[#0b0b0c]">
                Search
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="px-1.5 text-[#f2f0ea]/45 hover:text-[#f2f0ea]"
              >
                <X size={14} />
              </button>
            </form>

            {busy === 'search' ? (
              <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[#f2f0ea]/45">
                <Loader2 size={12} className="animate-spin" /> Searching Steam…
              </p>
            ) : error ? (
              <p className="mt-2 text-[11px] text-[#ff5c2b]">{error}</p>
            ) : results && results.length === 0 ? (
              <p className="mt-2 text-[11px] text-[#f2f0ea]/50">
                Nothing on Steam for that. Try another spelling, or upload a picture of the cover.
              </p>
            ) : results ? (
              <div className="mt-2.5 grid grid-cols-4 gap-2 sm:grid-cols-6">
                {results.map((r) => {
                  const chosen = value === r.cover;
                  return (
                    <button
                      key={r.appId}
                      type="button"
                      title={r.name}
                      onClick={() => {
                        onChange(r.cover);
                        setOpen(false);
                      }}
                      className="group text-left"
                    >
                      <div
                        className="relative aspect-[2/3] overflow-hidden border-2"
                        style={{ borderColor: chosen ? '#d8ff3c' : 'transparent' }}
                      >
                        <img src={r.cover} alt={r.name} loading="lazy" className="h-full w-full object-cover transition-transform group-hover:scale-105" />
                        {chosen && (
                          <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center bg-[#d8ff3c]">
                            <Check size={11} color="#0b0b0c" strokeWidth={3} />
                          </span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-[10px] leading-tight text-[#f2f0ea]/60">{r.name}</p>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
