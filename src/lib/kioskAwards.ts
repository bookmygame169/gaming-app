/**
 * Awards on the kiosk: levels, badges, streaks, challenges and the café's
 * leaderboard. All of it is worked out from completed bookings, so nothing
 * here can disagree with what was actually played and paid for.
 */

/** One completed booking, reduced to what awards need. */
export type PlayRow = {
  phone: string; // phoneKey: last ten digits
  name: string | null;
  date: string; // YYYY-MM-DD, the café's booking date
  startTime: string | null; // as typed: "9:30 pm"
  minutes: number;
};

// ---------------------------------------------------------------------------
// Levels: one XP per minute played. Each level takes an hour longer than the
// one before (1h to reach level 2, 2h more for level 3, ...), so early levels
// come quickly and later ones mean something.
// ---------------------------------------------------------------------------

export function minutesToReach(level: number): number {
  const n = Math.max(1, Math.floor(level));
  return 30 * (n - 1) * n;
}

export function levelFor(minutes: number): { level: number; title: string; into: number; span: number } {
  let level = 1;
  while (minutesToReach(level + 1) <= minutes && level < 99) level += 1;
  const start = minutesToReach(level);
  const span = minutesToReach(level + 1) - start;
  return { level, title: titleFor(level), into: Math.max(0, minutes - start), span };
}

function titleFor(level: number): string {
  if (level >= 15) return "Legend";
  if (level >= 10) return "Veteran";
  if (level >= 6) return "Grinder";
  if (level >= 3) return "Regular";
  return "Rookie";
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

function dayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
}

/** Monday-based week number, so "this week" matches how people talk about it. */
function weekNumber(date: string): number {
  return Math.floor((dayNumber(date) + 3) / 7);
}

function isWeekend(date: string): boolean {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return weekday === 0 || weekday === 6;
}

/** "9:30 pm" → 21.5; null when it cannot be read. */
export function hourOf(startTime: string | null): number | null {
  const match = /^\s*(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?\s*$/i.exec(startTime ?? "");
  if (!match) return null;
  let hour = Number(match[1]) % 12;
  if (match[3].toLowerCase() === "p") hour += 12;
  return hour + Number(match[2] ?? 0) / 60;
}

// ---------------------------------------------------------------------------
// One player's numbers
// ---------------------------------------------------------------------------

export type PlayerStats = {
  minutes: number;
  visits: number;
  /** Weeks in a row with a visit, counting this week or last. */
  weekStreak: number;
  months: number;
};

export function playerStats(rows: PlayRow[], today: string): PlayerStats {
  const days = new Set(rows.map((r) => r.date));
  const weeks = new Set([...days].map(weekNumber));
  const months = new Set([...days].map((d) => d.slice(0, 7)));

  // A streak survives until a whole week goes by without a visit.
  let week = weekNumber(today);
  if (!weeks.has(week)) week -= 1;
  let weekStreak = 0;
  while (weeks.has(week)) {
    weekStreak += 1;
    week -= 1;
  }

  return {
    minutes: rows.reduce((sum, r) => sum + Math.max(0, r.minutes), 0),
    visits: days.size,
    weekStreak,
    months: months.size,
  };
}

// ---------------------------------------------------------------------------
// Badges
// ---------------------------------------------------------------------------

export type Badge = {
  id: string;
  name: string;
  detail: string;
  earned: boolean;
  progress: string | null;
  /** How far along, 0 to 1. */
  fraction: number;
};

/** The locked badge closest to being earned, for an "almost there" nudge. */
export function nextBadge(badges: Badge[]): Badge | null {
  return badges.filter((b) => !b.earned).sort((a, b) => b.fraction - a.fraction)[0] ?? null;
}

export function badgesFor(rows: PlayRow[], stats: PlayerStats): Badge[] {
  const hours = stats.minutes / 60;
  const lateDays = new Set(rows.filter((r) => (hourOf(r.startTime) ?? 0) >= 22).map((r) => r.date)).size;
  const earlyDays = new Set(rows.filter((r) => { const h = hourOf(r.startTime); return h !== null && h < 12; }).map((r) => r.date)).size;
  const weekendDays = new Set(rows.filter((r) => isWeekend(r.date)).map((r) => r.date)).size;
  const longest = rows.reduce((max, r) => Math.max(max, r.minutes), 0);

  const count = (id: string, name: string, detail: string, have: number, need: number, unit: string): Badge => ({
    id,
    name,
    detail,
    earned: have >= need,
    progress: have >= need ? null : `${Math.floor(have)} / ${need} ${unit}`,
    fraction: Math.max(0, Math.min(1, have / need)),
  });

  return [
    count("first", "First game", "Play here for the first time", stats.visits, 1, "visits"),
    count("regular", "Regular", "Play on 10 different days", stats.visits, 10, "days"),
    count("ten-hours", "10 hours", "Play 10 hours in total", hours, 10, "hours"),
    count("fifty-hours", "50 hours", "Play 50 hours in total", hours, 50, "hours"),
    count("hundred-hours", "Centurion", "Play 100 hours in total", hours, 100, "hours"),
    count("marathon", "Marathon", "Play 4 hours in one go", longest / 60, 4, "hours"),
    count("night-owl", "Night owl", "Start a session after 10 pm, 3 times", lateDays, 3, "nights"),
    count("early-bird", "Early bird", "Start before noon, 3 times", earlyDays, 3, "mornings"),
    count("weekender", "Weekender", "Play on 5 weekend days", weekendDays, 5, "days"),
    count("streak", "On a roll", "Play 4 weeks in a row", stats.weekStreak, 4, "weeks"),
    count("loyal", "Loyal", "Play here in 6 different months", stats.months, 6, "months"),
  ];
}

// ---------------------------------------------------------------------------
// Challenges
// ---------------------------------------------------------------------------

export type Challenge = {
  id: string;
  title: string;
  description: string | null;
  kind: "minutes" | "visits";
  target: number;
  startsOn: string;
  endsOn: string;
  rewardPoints: number;
};

export type ChallengeProgress = Challenge & {
  done: number;
  complete: boolean;
  claimed: boolean;
  /** "120 / 120 min", "2 / 3 visits". */
  progressText: string;
  /** "Ends Sun 20 Dec". */
  endsText: string;
};

export function challengeProgress(challenge: Challenge, rows: PlayRow[], claimed: boolean): ChallengeProgress {
  const inWindow = rows.filter((r) => r.date >= challenge.startsOn && r.date <= challenge.endsOn);
  const done =
    challenge.kind === "minutes"
      ? inWindow.reduce((sum, r) => sum + Math.max(0, r.minutes), 0)
      : new Set(inWindow.map((r) => r.date)).size;
  const shown = Math.min(done, challenge.target);
  const unit = challenge.kind === "minutes" ? "min" : challenge.target === 1 ? "visit" : "visits";
  const end = new Date(`${challenge.endsOn}T00:00:00Z`);
  return {
    ...challenge,
    done,
    complete: done >= challenge.target,
    claimed,
    progressText: `${shown} / ${challenge.target} ${unit}`,
    endsText: `Ends ${end.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}`,
  };
}

// ---------------------------------------------------------------------------
// Leaderboard
// ---------------------------------------------------------------------------

export type LeaderRow = { rank: number; name: string; initials: string; minutes: number; isYou: boolean };

/** "Kabir Singh" → "Kabir S." Only a first name and an initial ever reach a shared screen. */
export function publicName(name: string | null): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Player";
  const first = parts[0].slice(0, 14);
  return parts.length > 1 ? `${first} ${parts[parts.length - 1][0].toUpperCase()}.` : first;
}

export function leaderboard(rows: PlayRow[], you: string | null, size = 10): { top: LeaderRow[]; you: LeaderRow | null; players: number } {
  const byPhone = new Map<string, { minutes: number; name: string | null }>();
  for (const row of rows) {
    const entry = byPhone.get(row.phone) ?? { minutes: 0, name: null };
    entry.minutes += Math.max(0, row.minutes);
    if (row.name?.trim()) entry.name = row.name;
    byPhone.set(row.phone, entry);
  }

  const ranked = [...byPhone.entries()]
    .filter(([, e]) => e.minutes > 0)
    .sort((a, b) => b[1].minutes - a[1].minutes || a[0].localeCompare(b[0]))
    .map(([phone, e], i) => {
      const name = publicName(e.name);
      return {
        rank: i + 1,
        name,
        initials: name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase(),
        minutes: e.minutes,
        isYou: phone === you,
      };
    });

  return { top: ranked.slice(0, size), you: ranked.find((r) => r.isYou) ?? null, players: ranked.length };
}

/** What /api/stations/kiosk-awards returns for "view". */
export type KioskAwardsView =
  | { identified: false; leaderboard: ReturnType<typeof leaderboard>; challenges: ChallengeProgress[] }
  | {
      identified: true;
      name: string;
      level: ReturnType<typeof levelFor>;
      stats: PlayerStats;
      badges: Badge[];
      challenges: ChallengeProgress[];
      /** False when the café has points switched off: challenges show, but cannot pay out. */
      canClaim: boolean;
      leaderboard: ReturnType<typeof leaderboard>;
    };
