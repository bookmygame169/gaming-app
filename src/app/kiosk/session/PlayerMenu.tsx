import { ChevronDown, ChevronRight, Eclipse, MessageSquare, Power, SlidersHorizontal, Wallet } from "lucide-react";
import type { KioskCustomer } from "@/lib/kioskState";
import { stationLabel } from "../Brand";

export type PlayerMenuProps = {
  customer: KioskCustomer | null;
  stationName: string;
  /** Whether the artwork is dimmed. */
  quiet: boolean;
  toggleQuiet: () => void;
  openTab: (tab: "shop" | "settings") => void;
  openHelp: () => void;
  endSession: () => void;
};

/** The player's button and what it opens: who is playing, wallet, settings, help and leaving. */
export function PlayerMenu({ customer, stationName, quiet, toggleQuiet, openTab, openHelp, endSession }: PlayerMenuProps) {
  const station = stationLabel(stationName);
  const badge = customer?.initials || stationName.slice(0, 2);
  return (
    <>
      <button popoverTarget="player-menu" aria-label="Player profile" className="bmg-profile">
        <b>{badge}</b>
        <ChevronDown size={16} />
      </button>
      <div
        popover="auto"
        id="player-menu"
        className="bmg-menu"
        onClickCapture={(e) => {
          if ((e.target as Element).closest("button:not([aria-pressed])")) e.currentTarget.hidePopover();
        }}
      >
        <div className="bmg-player-card">
          <b aria-hidden="true">{badge}</b>
          <div>
            <span className="bmg-station">{station}</span>
            <strong>{customer?.firstName || "Guest"}</strong>
          </div>
          {customer?.plan && (
            <p>
              {customer.plan.name}
              <span>{customer.plan.hoursRemaining === null ? "Unlimited" : customer.plan.hoursRemaining + "h left"}</span>
            </p>
          )}
        </div>
        {customer && (
          <button className="bmg-player-wallet" onClick={() => openTab("shop")}>
            <Wallet size={18} /> Wallet
            <strong>₹{customer.walletBalance.toLocaleString("en-IN")}</strong>
          </button>
        )}
        <button onClick={() => openTab("settings")}>
          <SlidersHorizontal size={18} /> Station settings <ChevronRight size={16} />
        </button>
        <button
          aria-pressed={quiet}
          onClick={toggleQuiet}
        >
          <Eclipse size={18} /> Dim artwork
          <span className="bmg-art-switch" aria-hidden="true" />
        </button>
        <button onClick={() => openHelp()}>
          <MessageSquare size={18} /> Feedback &amp; support <ChevronRight size={16} />
        </button>
        <button className="bmg-signout" onClick={endSession}>
          <Power size={18} /> End session
        </button>
        <p><kbd>Win + D</kbd> Return to BookMyGame during play.</p>
        <p>Manage your account and password on your personal device.</p>
      </div>
    </>
  );
}
