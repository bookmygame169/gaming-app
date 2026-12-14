import { describe, expect, it } from "vitest";
import {
  nextBadge,
  badgesFor,
  challengeProgress,
  hourOf,
  leaderboard,
  levelFor,
  minutesToReach,
  playerStats,
  publicName,
  type PlayRow,
} from "./kioskAwards";

const row = (date: string, minutes: number, startTime: string | null = "4:00 pm", phone = "9000000001", name: string | null = "Aarav Mehta"): PlayRow => ({
  phone,
  name,
  date,
  startTime,
  minutes,
});

describe("levels", () => {
  it("each level takes an hour longer than the last", () => {
    expect([1, 2, 3, 4, 5].map(minutesToReach)).toEqual([0, 60, 180, 360, 600]);
    expect(levelFor(0)).toMatchObject({ level: 1, title: "Rookie", into: 0, span: 60 });
    expect(levelFor(200)).toMatchObject({ level: 3, title: "Regular", into: 20, span: 180 });
    expect(levelFor(2700).level).toBe(10);
  });
});

describe("player stats and badges", () => {
  // One visit in each of four weeks running up to Monday 14 Dec 2026.
  const rows = [
    row("2026-11-23", 60),
    row("2026-11-30", 300, "10:30 pm"),
    row("2026-12-08", 120, "11:00 am"),
    row("2026-12-14", 90),
  ];

  it("counts visits and a weekly streak", () => {
    expect(playerStats(rows, "2026-12-14")).toEqual({ minutes: 570, visits: 4, weekStreak: 4, months: 2 });
    // A missed week breaks it; the current week not played yet does not.
    expect(playerStats(rows.slice(0, 3), "2026-12-14").weekStreak).toBe(3);
    expect(playerStats(rows.slice(0, 2), "2026-12-14").weekStreak).toBe(0);
  });

  it("awards badges and says what is left", () => {
    const badges = badgesFor(rows, playerStats(rows, "2026-12-14"));
    const get = (id: string) => badges.find((b) => b.id === id)!;
    expect(get("first").earned).toBe(true);
    expect(get("marathon").earned).toBe(true);
    expect(get("streak").earned).toBe(true);
    expect(get("night-owl")).toMatchObject({ earned: false, progress: "1 / 3 nights" });
    expect(get("ten-hours")).toMatchObject({ earned: false, progress: "9 / 10 hours" });
    expect(get("ten-hours")?.fraction).toBeCloseTo(0.95, 1);
    expect(nextBadge(badges)?.id).toBe("ten-hours");
  });

  it("reads start times as typed", () => {
    expect(hourOf("9:30 pm")).toBe(21.5);
    expect(hourOf("12:15 AM")).toBe(0.25);
    expect(hourOf("12 pm")).toBe(12);
    expect(hourOf("later")).toBeNull();
  });
});

describe("challenges", () => {
  const challenge = {
    id: "c1",
    title: "Weekend grind",
    description: null,
    kind: "minutes" as const,
    target: 120,
    startsOn: "2026-12-12",
    endsOn: "2026-12-13",
    rewardPoints: 50,
  };

  it("counts only play inside the window", () => {
    const progress = challengeProgress(challenge, [row("2026-12-11", 500), row("2026-12-12", 90), row("2026-12-13", 60)], false);
    expect(progress).toMatchObject({ done: 150, complete: true, progressText: "120 / 120 min", endsText: "Ends Sun, 13 Dec" });
    expect(challengeProgress({ ...challenge, kind: "visits", target: 3 }, [row("2026-12-12", 10)], false).progressText).toBe("1 / 3 visits");
  });
});

describe("leaderboard", () => {
  it("ranks by minutes and shows only first name and initial", () => {
    const rows = [
      row("2026-12-01", 100, null, "1", "Kabir Singh"),
      row("2026-12-02", 50, null, "2", "Meera"),
      row("2026-12-03", 70, null, "2", "Meera N"),
      row("2026-12-04", 30, null, "3", null),
    ];
    const board = leaderboard(rows, "2", 2);
    expect(board.top.map((r) => [r.rank, r.name, r.minutes, r.isYou])).toEqual([
      [1, "Meera N.", 120, true],
      [2, "Kabir S.", 100, false],
    ]);
    expect(board.players).toBe(3);
    expect(leaderboard(rows, "3").you?.name).toBe("Player");
    expect(publicName("  aarav  ")).toBe("aarav");
  });
});
