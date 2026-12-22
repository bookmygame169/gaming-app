"use client";

import { Clock, Plus } from "lucide-react";
import { formatClock, type KioskHostState } from "@/lib/kioskBridge";
import { AddTimeSheet } from "../AddTimeSheet";
import { useNow } from "../hooks/useNow";
import { Taskbar } from "../Taskbar";

// Only the clock and an open purchase sheet need a local tick. The agent
// remains authoritative and replaces this snapshot on every state message.
export type ClockSnapshot = { host: KioskHostState; hostAt: number };
export function driftSeconds(hostAt: number, now = Date.now()) {
  return Math.max(0, Math.floor((now - hostAt) / 1000));
}
function useStationClock({ host, hostAt }: ClockSnapshot) {
  const now = useNow();
  const drift = driftSeconds(hostAt, now);
  return {
    now,
    secondsLeft: host.openEnded || host.secondsLeft === null ? null : Math.max(0, host.secondsLeft - drift),
    secondsPlayed: host.secondsPlayed === null ? null : host.secondsPlayed + drift,
  };
}
export function LiveTimeSheet({ host, hostAt, ...props }: ClockSnapshot & React.ComponentProps<typeof AddTimeSheet>) {
  const clock = useStationClock({ host, hostAt });
  return <AddTimeSheet {...props} {...clock} />;
}
export function SessionClock({ host, hostAt, openAddTime }: ClockSnapshot & { openAddTime: () => void }) {
  const { secondsLeft, secondsPlayed } = useStationClock({ host, hostAt });
  const lowTime = secondsLeft !== null && secondsLeft <= 300;
  return (
    <button className="bmg-clock" onClick={openAddTime} data-low={lowTime} title="Add time">
      <span>
        <i /> Session <b>{secondsPlayed === null ? "—" : formatClock(secondsPlayed)}</b>
      </span>
      <strong>
        <Clock size={15} />
        {host.openEnded ? "Plan" : secondsLeft === null ? "—" : formatClock(secondsLeft)}{" "}
        {lowTime ? "left · Low" : "left"} <Plus size={14} />
      </strong>
    </button>
  );
}

/** The taskbar, with its own one-second clock so the rest of the screen does not re-render. */
export function SessionTaskbar({
  host,
  hostAt,
  ...props
}: ClockSnapshot & Omit<React.ComponentProps<typeof Taskbar>, "timeLeft" | "lowTime" | "windows" | "runningGame" | "connected">) {
  const { secondsLeft } = useStationClock({ host, hostAt });
  return (
    <Taskbar
      {...props}
      windows={host.windows}
      runningGame={host.runningGame}
      connected={host.connected}
      timeLeft={host.openEnded ? "Plan" : secondsLeft === null ? "—" : formatClock(secondsLeft)}
      lowTime={secondsLeft !== null && secondsLeft <= 300}
    />
  );
}
