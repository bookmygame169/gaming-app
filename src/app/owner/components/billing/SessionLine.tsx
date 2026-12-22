import type { ReactNode } from "react";
import { CircleDot, Gamepad2, Headset, Monitor } from "lucide-react";
import { gamesForConsole } from "@/lib/gamePricing";
import type { SessionBill } from "../../hooks/useSessionBill";
import { formatDurationLabel, normaliseConsoleType } from "../../utils";
import { consoleLabel, type BillLine, type PricedLine } from "../../utils/billing";

const DURATIONS = [30, 60, 90, 120, 150, 180, 240, 300];
const PLAYERS = [1, 2, 3, 4];

export function ConsoleChoice({ type, count }: { type: string; count: number }) {
  const Icon = type === "pc" ? Monitor : type === "vr" ? Headset : ["pool", "snooker"].includes(type) ? CircleDot : Gamepad2;
  return (
    <>
      <Icon size={21} aria-hidden />
      <strong>{consoleLabel(type)}</strong>
      <span>{count} {count === 1 ? "station" : "stations"}</span>
    </>
  );
}

/** One console on the bill: what it is, for how many, how long and where. */
export function SessionLine({ bill, line, number }: { bill: SessionBill; line: PricedLine; number: number }) {
  const change = (patch: Partial<BillLine>) => bill.changeLine(line.id, patch);
  const games = gamesForConsole(bill.games, normaliseConsoleType(line.console));
  const stations = bill.stationsOf(line.console);

  return (
    <div className="bill-line">
      <div className="flex items-center gap-3 border-b border-[#f2f0ea]/[0.08] px-[15px] py-3">
        <span className="whitespace-nowrap font-mono text-[9.5px] tracking-[0.16em] text-[#f2f0ea]/35">LINE {number}</span>
        <span className="text-[15px] font-extrabold tracking-[-0.01em] text-[#f2f0ea]">
          {consoleLabel(line.console)}
          {line.game && <span className="ml-1.5 text-[#ff5c2b]">· {line.game}</span>}
        </span>
        <span className="truncate font-mono text-[11px] text-[#b7b5c5]">
          {line.quantity}P · {formatDurationLabel(line.duration)} · {line.station ? line.station.toUpperCase() : "auto station"}
        </span>
        <span className="flex-1" />
        <span className="whitespace-nowrap font-mono text-[13px] text-[#d8ff3c]">₹{line.price}</span>
        <button
          type="button"
          onClick={() => bill.removeLine(line.id)}
          title="Remove this line"
          className="px-[7px] py-1 font-mono text-xs text-[#f2f0ea]/35 transition-colors hover:text-[#ff5c2b]"
        >
          ✕
        </button>
      </div>

      <Row label="CONSOLE">
        {bill.consoles.map((type) => (
          <button key={type} type="button" className="bill-console" aria-pressed={line.console === type} onClick={() => change({ console: type })}>
            <ConsoleChoice type={type} count={bill.stationsOf(type).length} />
          </button>
        ))}
      </Row>

      {/* Only for a console that has a game priced above it, e.g. GTA 6 on PS5. */}
      {games.length > 0 && (
        <Row label="GAME">
          <Choice on={!line.game} onClick={() => change({ game: undefined })}>Normal</Choice>
          {games.map((game) => (
            <Choice key={game.id} on={line.game === game.name} color="#ff5c2b" onClick={() => change({ game: game.name })}>
              {game.name} <span className="text-[9.5px] opacity-70">₹{game.hourPrice}/hr{game.perPlayer ? " each" : ""}</span>
            </Choice>
          ))}
        </Row>
      )}

      <Row label="PLAYERS">
        {PLAYERS.map((players) => (
          <Choice key={players} on={line.quantity === players} onClick={() => change({ quantity: players })}>{players}P</Choice>
        ))}
      </Row>

      <Row label="DURATION">
        {DURATIONS.map((duration) => (
          <Choice key={duration} on={line.duration === duration} onClick={() => change({ duration })}>{formatDurationLabel(duration)}</Choice>
        ))}
      </Row>

      {/* Only when one machine is being booked. Above that the server picks them. */}
      {line.quantity === 1 && stations.length > 0 && (
        <Row label="STATION">
          {[undefined, ...stations].map((station) => (
            <Choice key={station ?? "any"} on={line.station === station} onClick={() => change({ station })}>{(station ?? "Any").toUpperCase()}</Choice>
          ))}
          <div className="mt-2 w-full font-mono text-[10.5px] leading-[1.6] text-[#b7b5c5]">
            Any assigns the first available station. A specific station must be free at the selected time.
          </div>
        </Row>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="bill-row grid grid-cols-1 items-start gap-2 border-b border-[#f2f0ea]/[0.05] px-[15px] py-[11px] last:border-b-0 sm:grid-cols-[74px_minmax(0,1fr)] sm:gap-2.5 sm:items-center">
      <div className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-[#f2f0ea]/[0.42]">{label}</div>
      <div className="flex min-w-0 flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Choice({ on, color = "#d8ff3c", onClick, children }: { on: boolean; color?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on} onClick={onClick}
      className="min-w-[42px] border px-[11px] py-2 text-center font-mono text-[11px] transition-colors"
      style={on ? { background: `${color}1f`, borderColor: color, color } : { borderColor: "rgba(242,240,234,.14)", color: "#c1bfce" }}
    >
      {children}
    </button>
  );
}
