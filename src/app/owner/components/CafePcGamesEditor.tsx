'use client';

import { useCallback, useEffect, useState } from 'react';
import { Gamepad2, Loader2, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { ownerApi } from '../ownerApi';
import { GameCoverField, searchGameCovers } from './GameCoverField';

type GameRow = {
  id?: string;
  name: string;
  exe_path: string;
  arguments: string;
  process_name: string;
  cover_url: string;
  sort_order: number;
};

interface CafePcGamesEditorProps {
  cafeId?: string;
  onEditingChange?: (editing: boolean) => void;
}

const EMPTY_ROW = (): GameRow => ({
  name: '',
  exe_path: '',
  arguments: '',
  process_name: '',
  cover_url: '',
  sort_order: 0,
});

export function CafePcGamesEditor({ cafeId, onEditingChange }: CafePcGamesEditorProps) {
  const [games, setGames] = useState<GameRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [filling, setFilling] = useState(false);
  const [unsaved, setUnsaved] = useState(false);

  useEffect(() => {
    onEditingChange?.(unsaved || saving || filling);
  }, [onEditingChange, unsaved, saving, filling]);

  const editGames = (update: (rows: GameRow[]) => GameRow[]) => {
    setGames(update);
    setUnsaved(true);
    setSuccess(null);
  };

  const setCover = (index: number, url: string) => {
    setGames((prev) => prev.map((row, i) => (i === index ? { ...row, cover_url: url } : row)));
    setUnsaved(true);
    setSuccess(null);
  };

  /**
   * Every game without a cover gets the one that clearly matches its name on
   * Steam. Games with no clear match are left alone for the owner to pick or
   * upload, and nothing is saved until they press Save.
   */
  const fillAllCovers = async () => {
    if (!cafeId) return;
    setFilling(true);
    setError(null);
    setSuccess(null);
    const missing = games
      .map((game, index) => ({ game, index }))
      .filter(({ game }) => game.name.trim() && !game.cover_url.trim());
    let found = 0;
    for (const { game, index } of missing) {
      try {
        const { results, best } = await searchGameCovers(cafeId, game.name.trim());
        const match = results.find((r) => r.appId === best);
        if (match) {
          found += 1;
          setCover(index, match.cover);
        }
      } catch {
        // One game failing to search should not stop the rest.
      }
    }
    setFilling(false);
    if (missing.length === 0) {
      setSuccess('Every game already has a cover.');
    } else {
      const left = missing.length - found;
      setSuccess(
        `Found ${found} of ${missing.length} cover${missing.length === 1 ? '' : 's'}.` +
          (left > 0 ? ` Use Find cover or Upload for the other ${left}.` : '') +
          (found > 0 ? ' Press Save games to keep them.' : '')
      );
    }
  };

  const load = useCallback(async () => {
    if (!cafeId) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/owner/cafe-games?cafeId=${encodeURIComponent(cafeId)}`, {
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(data.error || 'Could not load games');

      const rows = Array.isArray(data.games) ? data.games : [];
      setGames(
        rows.map((row: GameRow, index: number) => ({
          id: row.id,
          name: row.name || '',
          exe_path: row.exe_path || '',
          arguments: row.arguments || '',
          process_name: row.process_name || '',
          cover_url: row.cover_url || '',
          sort_order: row.sort_order ?? index + 1,
        }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load games');
    } finally {
      setLoading(false);
    }
  }, [cafeId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open: state is set from the response; the rule cannot see past `await`
    load();
  }, [load]);

  const save = async () => {
    if (!cafeId) return;

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      await ownerApi('/api/owner/cafe-games', {
        method: 'PUT',
        body: {
          cafeId,
          games: games.map((game, index) => ({
            name: game.name,
            exe_path: game.exe_path,
            arguments: game.arguments || null,
            process_name: game.process_name || null,
            cover_url: game.cover_url.trim() || null,
            sort_order: index + 1,
          })),
        },
        fallbackMessage: 'Could not save games',
      });
      setUnsaved(false);
      setSuccess('Saved. Covers show on the kiosk within a minute. For new games or paths, restart the lock app on each PC (or reboot).');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save games');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className=" border border-[#f2f0ea]/10 bg-[#111113] p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center bg-[#d8ff3c]/15">
            <Gamepad2 size={15} className="text-[#d8ff3c]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#f2f0ea]">PC game menu</h3>
            <p className="text-[11px] text-[#f2f0ea]/40">
              Games customers see after unlock — Valorant, GTA, etc. (not Notepad)
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fillAllCovers}
            disabled={filling || loading || games.length === 0}
            className="inline-flex items-center gap-1.5 border border-[#d8ff3c]/40 px-3 py-2 text-[12px] font-bold text-[#d8ff3c] hover:bg-[#d8ff3c]/10 disabled:opacity-40"
          >
            {filling ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
            {filling ? 'Finding covers…' : 'Find covers for all'}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving || loading || games.length === 0}
            className="inline-flex items-center gap-1.5 bg-[#d8ff3c] px-3 py-2 text-[12px] font-bold text-[#0b0b0c] transition-colors hover:bg-[#d8ff3c] disabled:opacity-40"
          >
            <Save size={13} />
            {saving ? 'Saving…' : unsaved ? 'Save games •' : 'Save games'}
          </button>
        </div>
      </div>

      {error && (
        <p className="mb-3 border border-[#ff5c2b]/25 bg-[#ff5c2b]/10 px-3 py-2 text-[12px] text-[#ff5c2b]">
          {error}
        </p>
      )}

      {success && (
        <p className="mb-3 border border-[#d8ff3c]/25 bg-[#d8ff3c]/10 px-3 py-2 text-[12px] text-[#d8ff3c]">
          {success}
        </p>
      )}

      {loading ? (
        <p className="text-[12px] text-[#f2f0ea]/40">Loading games…</p>
      ) : (
        <div className="space-y-3">
          {games.map((game, index) => (
            <div
              key={game.id || `row-${index}`}
              className=" border border-[#f2f0ea]/[0.07] bg-transparent p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-[#f2f0ea]/40">
                  Game {index + 1}
                </span>
                <button
                  type="button"
                  onClick={() => editGames((prev) => prev.filter((_, i) => i !== index))}
                  className="text-[#f2f0ea]/40 hover:text-[#ff5c2b]"
                  aria-label="Remove game"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <input
                value={game.name}
                onChange={(e) =>
                  editGames((prev) =>
                    prev.map((row, i) => (i === index ? { ...row, name: e.target.value } : row))
                  )
                }
                placeholder="Game name (e.g. Valorant)"
                className="w-full border border-[#f2f0ea]/10 bg-black/20 px-2.5 py-2 text-[12px] text-[#f2f0ea]"
              />
              <input
                value={game.exe_path}
                onChange={(e) =>
                  editGames((prev) =>
                    prev.map((row, i) => (i === index ? { ...row, exe_path: e.target.value } : row))
                  )
                }
                placeholder="Exe path (e.g. C:\Riot Games\...\RiotClientServices.exe)"
                className="w-full border border-[#f2f0ea]/10 bg-black/20 px-2.5 py-2 text-[12px] text-[#f2f0ea]"
              />
              <input
                value={game.arguments}
                onChange={(e) =>
                  editGames((prev) =>
                    prev.map((row, i) => (i === index ? { ...row, arguments: e.target.value } : row))
                  )
                }
                placeholder="Arguments (optional, e.g. Steam -applaunch 730)"
                className="w-full border border-[#f2f0ea]/10 bg-black/20 px-2.5 py-2 text-[12px] text-[#f2f0ea]"
              />
              <input
                value={game.process_name}
                onChange={(e) =>
                  editGames((prev) =>
                    prev.map((row, i) =>
                      i === index ? { ...row, process_name: e.target.value } : row
                    )
                  )
                }
                placeholder="Process name without .exe (e.g. VALORANT-Win64-Shipping)"
                className="w-full border border-[#f2f0ea]/10 bg-black/20 px-2.5 py-2 text-[12px] text-[#f2f0ea]"
              />
              {cafeId && (
                <GameCoverField
                  cafeId={cafeId}
                  gameName={game.name}
                  value={game.cover_url}
                  onChange={(url) => setCover(index, url)}
                />
              )}
            </div>
          ))}

          <button
            type="button"
            onClick={() => editGames((prev) => [...prev, { ...EMPTY_ROW(), sort_order: prev.length + 1 }])}
            className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#d8ff3c] hover:text-[#d8ff3c]"
          >
            <Plus size={14} />
            Add game
          </button>

          <p className="text-[11px] text-[#f2f0ea]/40 leading-relaxed">
            Paths must match how games are installed <strong>on your PCs</strong>. After saving,
            restart the lock app on each gaming PC so it downloads the new list. Covers show on the
            kiosk screen without a restart: Find cover searches Steam, and for games that are not on
            Steam (Valorant, League) upload a picture of the cover.
          </p>
        </div>
      )}
    </section>
  );
}
