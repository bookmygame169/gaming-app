"use client";

import { Wifi, WifiOff } from "lucide-react";
import { LIME, ORANGE } from "@/lib/brandColors";
import { useNow } from "../hooks/useNow";

const stationTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true,
});
const stationDate = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short",
});

/** The time on the lock screen, ticking by itself so the rest of the screen does not redraw. */
export function StationClock({ connected }: { connected: boolean }) {
  const now = useNow();
  const parts = stationTime.formatToParts(now);
  const hour = parts.find((part) => part.type === "hour")!.value;
  const minute = parts.find((part) => part.type === "minute")!.value;
  const period = parts.find((part) => part.type === "dayPeriod")?.value;
  const instant = new Date(now);
  const Signal = connected ? Wifi : WifiOff;
  return (
    <div className="bmg-station-clock">
      <svg className="bmg-dial" viewBox="0 0 40 40" aria-hidden="true" fill="none" strokeLinecap="round">
        <circle cx="20" cy="20" r="17" stroke="#ffffff24" strokeWidth="2.5" />
        <circle cx="20" cy="20" r="17" stroke="currentColor" strokeWidth="2.5" transform="rotate(-90 20 20)"
          pathLength="60" strokeDasharray={`${instant.getSeconds()} 60`} />
        <path d="M20 20V13" stroke="white" strokeWidth="2.6" transform={`rotate(${Number(hour)*30 + Number(minute)/2} 20 20)`} />
        <path d="M20 20V9" stroke="currentColor" strokeWidth="2" transform={`rotate(${Number(minute)*6} 20 20)`} />
        <circle cx="20" cy="20" r="2" fill="white" />
      </svg>
      <time dateTime={instant.toISOString()}>
        <span>{hour}:{minute} <b>{period}</b></span>
        <small>{stationDate.format(now)} · IST</small>
      </time>
      <span className="bmg-signal" role="img" aria-label={connected ? "Online" : "Offline"}>
        <Signal size={17} color={connected ? LIME : ORANGE} />
      </span>
    </div>
  );
}
