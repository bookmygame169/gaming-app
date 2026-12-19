'use client';

import { useCallback, useEffect, useState } from 'react';
import { KeyRound } from 'lucide-react';

type LoginState = { email: string; username: string | null; updatedAt: string | null };

/**
 * Settings card: a username and password for the owner portal, as a second
 * way in next to Sign in with Google. Made while signed in with Google, and
 * tied to that account.
 */
export function OwnerPasswordLogin() {
  const [state, setState] = useState<LoginState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/owner/password', { credentials: 'include', cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load your login.');
      setState(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load your login.');
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open: state is set from the response
    void load();
  }, [load]);

  const startEditing = () => {
    setUsername(state?.username ?? '');
    setPassword('');
    setConfirm('');
    setError(null);
    setNotice(null);
    setEditing(true);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (password !== confirm) {
      setError('The two passwords are different.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/owner/password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save your login.');
      setEditing(false);
      setNotice(`Saved. You can now sign in as ${data.username}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your login.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/owner/password', { method: 'DELETE', credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not remove your login.');
      setNotice('Removed. Sign in with Google from now on.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove your login.');
    } finally {
      setSaving(false);
    }
  };

  const field =
    'w-full border border-[#f2f0ea]/15 bg-[#f2f0ea]/[0.04] px-3 py-2.5 text-sm text-[#f2f0ea] outline-none focus:border-[#d8ff3c]/60';
  const label = 'mb-1.5 block font-mono text-[9px] uppercase tracking-[0.18em] text-[#f2f0ea]/40';

  return (
    <section className="border border-[#f2f0ea]/10 p-8" aria-labelledby="owner-login-title">
      <div className="mb-5 flex items-center gap-2.5">
        <KeyRound size={14} className="text-[#d8ff3c]" />
        <h2
          id="owner-login-title"
          className="m-0 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#f2f0ea]/50"
        >
          Username &amp; password login
        </h2>
      </div>

      {loadError && <p className="text-sm text-[#ff8a5c]">{loadError}</p>}

      {state && !editing && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-[#f2f0ea]/70">
            {state.username ? (
              <>
                Sign in as <span className="font-semibold text-[#f2f0ea]">{state.username}</span> with your password,
                or with Google ({state.email}).
              </>
            ) : (
              <>
                Make a username and password to sign in without Google, for example on the café&apos;s counter PC.
                It opens the same dashboard as {state.email}.
              </>
            )}
          </div>
          <div className="flex gap-2">
            {state.username && (
              <button
                type="button"
                onClick={remove}
                disabled={saving}
                className="border border-[#f2f0ea]/15 px-4 py-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#f2f0ea]/60 hover:text-[#f2f0ea] disabled:opacity-40"
              >
                Remove
              </button>
            )}
            <button
              type="button"
              onClick={startEditing}
              className="bg-[#d8ff3c] px-5 py-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#0b0b0c] hover:brightness-110"
            >
              {state.username ? 'Change password' : 'Create login'}
            </button>
          </div>
        </div>
      )}

      {editing && (
        <form onSubmit={save} className="grid max-w-xl gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={label} htmlFor="login-username">Username</label>
            <input
              id="login-username"
              className={field}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. playtime"
            />
          </div>
          <div>
            <label className={label} htmlFor="login-password">New password</label>
            <input
              id="login-password"
              type="password"
              className={field}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div>
            <label className={label} htmlFor="login-confirm">Type it again</label>
            <input
              id="login-confirm"
              type="password"
              className={field}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
          <p className="text-xs text-[#f2f0ea]/40 sm:col-span-2">
            At least 8 characters, with letters and a number. After 5 wrong tries, password sign-in pauses for 15
            minutes; Google keeps working.
          </p>
          {error && <p role="alert" className="text-sm text-[#ff8a5c] sm:col-span-2">{error}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="bg-[#d8ff3c] px-5 py-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#0b0b0c] hover:brightness-110 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save login'}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="border border-[#f2f0ea]/15 px-4 py-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#f2f0ea]/60 hover:text-[#f2f0ea]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {!editing && error && <p role="alert" className="mt-3 text-sm text-[#ff8a5c]">{error}</p>}
      {notice && <p className="mt-3 text-sm text-[#d8ff3c]">{notice}</p>}
    </section>
  );
}
