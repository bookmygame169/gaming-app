"use client";

import { Notice } from "./Notice";

import { useCallback, useEffect, useState } from "react";
import {
  Award,
  CalendarCheck,
  Check,
  Clock,
  Crown,
  Flame,
  Gamepad2,
  Gift,
  Heart,
  Moon,
  Sunrise,
  Target,
  Timer,
  Trophy,
  Zap,
} from "lucide-react";
import { nextBadge, type Badge, type KioskAwardsView } from "@/lib/kioskAwards";
import { RewardsTab, type RewardsApi } from "./RewardsTab";
import type { KioskRewardsView } from "@/lib/kioskRewards";

const LIME = "#d8ff3c";
const ORANGE = "#ff5c2b";

export type AwardsApi = (action: "view" | "claim", body?: Record<string, unknown>) => Promise<unknown>;

type Section = "overview" | "challenges" | "leaderboard" | "prizes" | "claims";

function hours(minutes: number): string {
  const h = minutes / 60;
  return h >= 10 ? String(Math.round(h)) : h.toFixed(1).replace(/\.0$/, "");
}

export function useAwardsView(api: AwardsApi, active: boolean) {
  const [view, setView] = useState<KioskAwardsView | null>(null);
  const load = useCallback(async () => {
    try {
      setView((await api("view")) as KioskAwardsView);
    } catch {
      // Keep what we had.
    }
  }, [api]);
  useEffect(() => {
    if (!active) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- polling: state is set from the response; the rule cannot see past `await`
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(timer);
  }, [load, active]);
  return { view, reload: load };
}

/**
 * Awards: level and badges, the café's challenges, this month's leaderboard
 * and the prize vault (the loyalty reward menu).
 */
export function AwardsTab({
  initial = "overview",
  api,
  view,
  reload,
  rewardsApi,
  rewardsView,
  reloadRewards,
}: {
  initial?: Section;
  api: AwardsApi;
  view: KioskAwardsView | null;
  reload: () => Promise<void>;
  rewardsApi: RewardsApi;
  rewardsView: KioskRewardsView | null;
  reloadRewards: () => Promise<void>;
}) {
  const [section, setSection] = useState<Section>(initial);
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const loyaltyOn = rewardsView?.enabled === true;

  if (!view) return <p className="py-20 text-center text-[#9b9a94]">Loading your awards…</p>;

  const claim = async (challengeId: string, title: string) => {
    setBusy(challengeId);
    setMessage(null);
    try {
      const result = (await api("claim", { challengeId })) as { points?: number };
      setMessage({ text: `+${result.points ?? 0} points for "${title}"`, good: true });
      await Promise.all([reload(), reloadRewards()]);
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Could not claim.", good: false });
    } finally {
      setBusy(null);
    }
  };

  const sections: { id: Section; label: string; icon: React.ReactNode; show: boolean }[] = [
    { id: "overview", label: "My level", icon: <Award size={15} />, show: true },
    { id: "challenges", label: "Challenges", icon: <Target size={15} />, show: true },
    { id: "leaderboard", label: "Leaderboard", icon: <Crown size={15} />, show: true },
    { id: "claims", label: "My rewards", icon: <Award size={15} />, show: loyaltyOn || section==="claims" },
    { id: "prizes", label: "Prize vault", icon: <Gift size={15} />, show: loyaltyOn || section === "prizes" },
  ];

  return (
    <div className="space-y-6">
      {view.identified ? <ProfileCard view={view} points={rewardsView?.enabled && rewardsView.identified ? rewardsView.available : null} /> : (
        <div className="border border-[#232327] bg-[#111113] p-6">
          <h2 className="k-display k-h2 text-2xl uppercase">Levels, badges and challenges</h2>
          <p className="mt-2 text-[#b5b3ac]">
            Book with your phone number and every hour you play here counts toward your level. Ask at the counter.
          </p>
        </div>
      )}

      <nav className="flex flex-wrap gap-2">
        {sections.filter((s) => s.show).map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={s.id===section} onClick={() => setSection(s.id)}
            className="flex items-center gap-2 px-4 py-2.5 text-sm font-bold"
            style={section === s.id ? { background: LIME, color: "#0b0b0c" } : { background: "rgba(242,240,234,0.05)", color: "rgba(242,240,234,0.65)" }}
          >
            {s.icon}
            {s.label}
          </button>
        ))}
      </nav>

      {message && (
        <Notice label="Awards" error={!message.good} dismiss={() => setMessage(null)}>{message.text}</Notice>
      )}

      <div key={section} className="k-up">
      {section === "overview" &&
        (view.identified ? (
          <Badges view={view} />
        ) : (
          <p className="text-[#9b9a94]">Your badges show here once the café knows who you are.</p>
        ))}

      {section === "challenges" && (
        <Challenges view={view} busy={busy} onClaim={claim} />
      )}

      {section === "leaderboard" && <Leaderboard view={view} />}

      {(section === "prizes" || section === "claims") && <RewardsTab historyOnly={section==="claims"} api={rewardsApi} view={rewardsView} reload={reloadRewards} />}
      </div>
    </div>
  );
}

function ProfileCard({ view, points }: { view: Extract<KioskAwardsView, { identified: true }>; points: number | null }) {
  const { level, stats } = view;
  const pct = Math.min(100, Math.round((level.into / Math.max(1, level.span)) * 100));
  const earned = view.badges.filter((b) => b.earned).length;
  const next = nextBadge(view.badges);
  return (
    <div className="border border-[#232327] bg-[#111113] p-7">
      <div className="flex flex-wrap items-center gap-6">
        <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center gap-1 bg-[#f2f0ea] text-[#0b0b0c]">
          <span className="k-label text-[0.62rem]">LVL</span>
          <span className="k-display text-[2.3rem] leading-none">{level.level}</span>
        </div>
        <div className="min-w-[16rem] flex-1">
          <p className="k-display text-[clamp(2.2rem,2.7vw,3.25rem)] uppercase leading-none" style={{ fontStretch: "120%" }}>{view.name}</p>
          <p className="k-label mt-2" style={{ color: LIME }}>{level.title}</p>
          <div className="mt-4 h-2.5 w-full bg-[#232327]">
            <div className="h-2.5" style={{ width: `${pct}%` }}>
              <div className="k-progress h-2.5" style={{ background: LIME, animationDuration: "1.1s", animationTimingFunction: "cubic-bezier(.2,.7,.2,1)" }} />
            </div>
          </div>
          <p className="mt-1.5 text-sm text-[#9b9a94]">
            {hours(level.span - level.into)} more hours to level {level.level + 1}
          </p>
        </div>
        {next && (
          <div className="flex min-w-[15rem] items-center gap-3 border-l-4 bg-[#ff5c2b]/[0.07] p-4" style={{ borderLeftColor: ORANGE }}>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center bg-[#ff5c2b]/15">
              <BadgeIcon id={next.id} size={22} color={ORANGE} />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: ORANGE }}>Almost there</p>
              <p className="font-bold">{next.name}</p>
              <p className="font-mono text-xs text-[#b5b3ac]">{next.progress}</p>
            </div>
          </div>
        )}
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Hours played" value={hours(stats.minutes)} />
        <Stat label="Visits" value={String(stats.visits)} />
        <Stat label="Week streak" value={String(stats.weekStreak)} icon={stats.weekStreak > 0 ? <Flame size={16} color={ORANGE} /> : null} />
        {points !== null ? <Stat label="Points" value={String(points)} accent /> : <Stat label="Badges" value={`${earned}/${view.badges.length}`} />}
      </div>
      <p className="mt-3 text-xs text-[#9b9a94]">Counts sessions that have ended, over the last year. This one counts once it ends.</p>
    </div>
  );
}

function Stat({ label, value, icon, accent }: { label: string; value: string; icon?: React.ReactNode; accent?: boolean }) {
  return (
    <div className="border border-[#232327] bg-[#0b0b0c]/40 p-[1.05rem]">
      <p className="k-label text-[#9b9a94]">{label}</p>
      <p className="k-display mt-2.5 flex items-center gap-2 text-[2.4rem] leading-none tabular-nums" style={accent ? { color: LIME } : undefined}>
        {value}
        {icon}
      </p>
    </div>
  );
}

const BADGE_ICONS: Record<string, typeof Trophy> = {
  first: Gamepad2,
  regular: CalendarCheck,
  "ten-hours": Clock,
  "fifty-hours": Zap,
  "hundred-hours": Crown,
  marathon: Timer,
  "night-owl": Moon,
  "early-bird": Sunrise,
  weekender: Award,
  streak: Flame,
  loyal: Heart,
};

function BadgeIcon({ id, size, color }: { id: string; size: number; color?: string }) {
  const Icon = BADGE_ICONS[id] ?? Trophy;
  return <Icon size={size} color={color} />;
}

function Badges({ view }: { view: Extract<KioskAwardsView, { identified: true }> }) {
  const earned = view.badges.filter((b) => b.earned);
  const locked = view.badges.filter((b) => !b.earned).sort((a, b) => b.fraction - a.fraction);
  return (
    <div className="space-y-6">
      <BadgeGroup title={`Earned · ${earned.length}`} badges={earned} offset={0} />
      <BadgeGroup title={`Still to unlock · ${locked.length}`} badges={locked} offset={earned.length} />
    </div>
  );
}

function BadgeGroup({ title, badges, offset }: { title: string; badges: Badge[]; offset: number }) {
  if (badges.length === 0) return null;
  return (
    <section>
      <h3 className="mb-3 k-display k-h2 text-[1.4rem] uppercase leading-none text-[#f2f0ea]">{title}</h3>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
        {badges.map((badge, index) => (
          <div
            key={badge.id}
            className="k-up relative flex flex-col items-center overflow-hidden border px-4 pb-4 pt-5 text-center"
            style={{
              animationDelay: `${(offset + index) * 40}ms`,
              borderColor: badge.earned ? "rgba(216,255,60,0.45)" : "rgba(242,240,234,0.08)",
              background: badge.earned ? "radial-gradient(120% 80% at 50% 0%, rgba(216,255,60,0.14), #111113 70%)" : "#111113",
            }}
          >
            <span
              className="flex h-14 w-14 items-center justify-center"
              style={
                badge.earned
                  ? { background: LIME, color: "#0b0b0c", boxShadow: "0 0 30px rgba(216,255,60,0.35)" }
                  : { background: "rgba(242,240,234,0.05)", color: "rgba(242,240,234,0.35)", border: "1px dashed rgba(242,240,234,0.15)" }
              }
            >
              <BadgeIcon id={badge.id} size={24} />
            </span>
            <p className="mt-3 font-bold" style={{ color: badge.earned ? "#f2f0ea" : "rgba(242,240,234,0.7)" }}>{badge.name}</p>
            <p className="mt-0.5 text-xs leading-snug text-[#9b9a94]">{badge.detail}</p>
            {badge.earned ? (
              <p className="mt-3 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider" style={{ color: LIME }}>
                <Check size={12} strokeWidth={3} /> Earned
              </p>
            ) : (
              <div className="mt-3 w-full">
                <div className="h-1.5 w-full bg-[#f2f0ea]/10">
                  <div className="h-1.5" style={{ width: `${Math.round(badge.fraction * 100)}%` }}>
                    <div className="k-progress h-full" style={{ background: badge.fraction >= 0.75 ? ORANGE : "rgba(242,240,234,0.45)", animationDuration: "1.1s" }} />
                  </div>
                </div>
                <p className="mt-1.5 font-mono text-[11px] text-[#b5b3ac]">{badge.progress}</p>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function Challenges({
  view,
  busy,
  onClaim,
}: {
  view: KioskAwardsView;
  busy: string | null;
  onClaim: (id: string, title: string) => void;
}) {
  if (view.challenges.length === 0) {
    return <p className="text-[#9b9a94]">No challenges running right now. Check back soon.</p>;
  }
  const canClaim = view.identified && view.canClaim;
  return (
    <div className="space-y-6">
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      {view.challenges.map((c) => {
        const pct = Math.min(100, Math.round((Math.min(c.done, c.target) / c.target) * 100));
        return (
          <div
            key={c.id}
            className="flex flex-col justify-between border p-5"
            style={{
              borderColor: c.complete && !c.claimed ? "rgba(216,255,60,0.5)" : "rgba(242,240,234,0.1)",
              background: c.complete && !c.claimed ? "radial-gradient(120% 90% at 0% 0%, rgba(216,255,60,0.1), #111113 60%)" : "#111113",
            }}
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center"
                  style={c.complete ? { background: LIME, color: "#0b0b0c" } : { background: "rgba(255,92,43,0.12)", color: ORANGE }}
                >
                  {c.kind === "minutes" ? <Clock size={20} /> : <CalendarCheck size={20} />}
                </span>
                <span className="shrink-0 border border-[#d8ff3c]/30 px-2 py-0.5 font-mono text-sm font-bold" style={{ color: LIME }}>+{c.rewardPoints} pts</span>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-3">
                <p className="text-lg font-bold">{c.title}</p>
                {view.identified && <span className="k-display text-2xl tabular-nums" style={{ color: c.complete ? LIME : "#f2f0ea" }}>{pct}%</span>}
              </div>
              {c.description && <p className="text-sm text-[#b5b3ac]">{c.description}</p>}
              {view.identified && (
                <>
                  <div className="mt-4 h-2 w-full bg-[#f2f0ea]/10">
                    <div className="h-2" style={{ width: `${pct}%` }}>
                      <div className="k-progress h-2" style={{ background: c.complete ? LIME : ORANGE, animationDuration: "1.1s", animationTimingFunction: "cubic-bezier(.2,.7,.2,1)" }} />
                    </div>
                  </div>
                  <p className="mt-1.5 font-mono text-xs text-[#b5b3ac]">{c.progressText}</p>
                </>
              )}
              <p className="mt-2 text-xs text-[#9b9a94]">{c.endsText}</p>
            </div>
            {view.identified && (
              <div className="mt-4">
                {c.claimed ? (
                  <span className="flex items-center gap-1.5 text-sm font-bold" style={{ color: LIME }}>
                    <Check size={15} /> Points claimed
                  </span>
                ) : c.complete && canClaim ? (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => onClaim(c.id, c.title)}
                    className="w-full px-4 py-2.5 text-sm font-black text-[#0b0b0c] disabled:opacity-50"
                    style={{ background: LIME }}
                  >
                    {busy === c.id ? "Claiming…" : `Claim ${c.rewardPoints} points`}
                  </button>
                ) : c.complete ? (
                  <span className="text-sm text-[#9b9a94]">Done! Ask at the counter for your reward.</span>
                ) : null}
              </div>
            )}
          </div>
        );
      })}
    </div>
    <ol className="grid grid-cols-1 gap-px overflow-hidden border border-[#232327] bg-[#f2f0ea]/10 md:grid-cols-3">
      {[
        { n: "1", title: "Play", text: "Your hours and visits here count, on any PC." },
        { n: "2", title: "Watch it fill", text: "Progress updates once a session ends." },
        { n: "3", title: "Claim and spend", text: "Points go to the Prize vault: free time, drinks and more." },
      ].map((step) => (
        <li key={step.n} className="flex items-start gap-3 bg-[#0e0e10] p-4">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center font-mono text-sm font-black text-[#0b0b0c]" style={{ background: LIME }}>
            {step.n}
          </span>
          <span>
            <span className="block font-bold">{step.title}</span>
            <span className="block text-sm text-[#9b9a94]">{step.text}</span>
          </span>
        </li>
      ))}
    </ol>
    </div>
  );
}

function Leaderboard({ view }: { view: KioskAwardsView }) {
  const board = view.leaderboard;
  const month = new Date().toLocaleDateString("en-IN", { month: "long" });
  if (board.top.length === 0) {
    return <p className="text-[#9b9a94]">No one has finished a session in {month} yet. Be the first on the board.</p>;
  }
  const podium = board.top.slice(0, 3);
  const rest = board.top.slice(3);
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_18rem]">
      <div>
        <p className="mb-4 text-sm uppercase tracking-[0.25em] text-[#9b9a94]">Most hours played in {month}</p>
        <div className="grid grid-cols-3 items-end gap-3">
          {[podium[1], podium[0], podium[2]].map((p, i) =>
            p ? (
              <div
                key={p.rank}
                className="flex flex-col items-center border bg-[#111113] p-4 text-center"
                style={{
                  borderColor: p.isYou ? LIME : p.rank === 1 ? "rgba(216,255,60,0.4)" : "rgba(242,240,234,0.1)",
                  minHeight: i === 1 ? "13rem" : "10.5rem",
                }}
              >
                {p.rank === 1 && <Crown size={20} color={LIME} />}
                <span className="font-mono text-sm text-[#9b9a94]">#{p.rank}</span>
                <span className="mt-2 flex h-12 w-12 items-center justify-center rounded-full font-bold text-[#0b0b0c]" style={{ background: p.rank === 1 ? LIME : "#f2f0ea" }}>
                  {p.initials}
                </span>
                <span className="mt-2 font-bold">{p.name}{p.isYou ? " (you)" : ""}</span>
                <span className="k-display text-2xl tabular-nums" style={{ color: p.rank === 1 ? LIME : "#f2f0ea" }}>{hours(p.minutes)}h</span>
              </div>
            ) : (
              <div key={`empty-${i}`} />
            )
          )}
        </div>
        {rest.length > 0 && (
          <ol className="mt-4 divide-y divide-[#f2f0ea]/5 border border-[#232327] bg-[#111113]">
            {rest.map((p) => (
              <li key={p.rank} className="flex items-center justify-between px-4 py-3" style={p.isYou ? { background: "rgba(216,255,60,0.06)" } : undefined}>
                <span className="flex items-center gap-4">
                  <span className="w-6 font-mono text-[#9b9a94]">{p.rank}</span>
                  <span className="font-semibold">{p.name}{p.isYou ? " (you)" : ""}</span>
                </span>
                <span className="font-mono font-bold">{hours(p.minutes)}h</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <aside className="border border-[#232327] bg-[#111113] p-5">
        <p className="text-xs uppercase tracking-[0.25em] text-[#9b9a94]">Your position</p>
        {board.you ? (
          <>
            <p className="mt-2 k-display text-5xl tabular-nums" style={{ color: LIME }}>#{board.you.rank}</p>
            <p className="text-sm text-[#9b9a94]">of {board.players} players · {hours(board.you.minutes)}h this month</p>
            {board.you.rank > 1 && (() => {
              const ahead = board.top.find((r) => r.rank === board.you!.rank - 1);
              return ahead ? (
                <p className="mt-4 text-sm text-[#f2f0ea]/70">
                  {hours(Math.max(1, ahead.minutes - board.you!.minutes + 1))}h more to pass #{ahead.rank}.
                </p>
              ) : null;
            })()}
          </>
        ) : (
          <p className="mt-2 text-sm text-[#b5b3ac]">
            {view.identified ? "Finish a session this month to get on the board." : "Book with your phone number to get on the board."}
          </p>
        )}
        <p className="mt-6 text-xs text-[#9b9a94]">Only first names and an initial are shown.</p>
      </aside>
    </div>
  );
}
