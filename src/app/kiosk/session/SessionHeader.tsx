import type { ReactNode } from "react";
import { LayoutGrid, Library, ShoppingBag, SlidersHorizontal } from "lucide-react";
import { LIME } from "@/lib/brandColors";
import { BrandMark, stationLabel } from "../Brand";
import type { SessionTab } from "../Taskbar";
import { PlayerMenu, type PlayerMenuProps } from "./PlayerMenu";
import { SessionClock, type ClockSnapshot } from "./SessionClock";

/** The bar along the top of every session screen: the tabs, the time left and the player. */
export function SessionHeader({
  tab,
  openTab,
  cartCount,
  inert,
  host,
  hostAt,
  openAddTime,
  ...menu
}: ClockSnapshot & Omit<PlayerMenuProps, "openTab"> & {
  tab: SessionTab;
  openTab: (tab: SessionTab) => void;
  cartCount: number;
  /** True while a payment is on screen: nothing here can be pressed. */
  inert: boolean;
  openAddTime: () => void;
}) {
  return (
    <header className="k-session-bar" inert={inert}>
      <button type="button" onClick={() => openTab("home")} aria-label="BookMyGame home" className="bmg-brand">
        <BrandMark />
        <span className="flex flex-col gap-1.5 text-left text-[12px]">
          <span className="k-display leading-none" style={{ fontStretch: "125%" }}>BOOKMY<span className="text-[#d8ff3c]">GAME</span></span>
          <span className="k-label text-[12px] text-[#d8ff3c]">{stationLabel(menu.stationName)}</span>
        </span>
      </button>
      <nav aria-label="Launcher">
        <TopTab active={tab === "home"} onClick={() => openTab("home")} icon={<LayoutGrid size={20} />} label="Home" />
        <TopTab
          active={tab === "library"}
          onClick={() => openTab("library")}
          icon={<Library size={20} />}
          label="Games & Apps"
        />
        <TopTab active={tab === "shop"} onClick={() => openTab("shop")} icon={<ShoppingBag size={20} />} label="Shop">
          {cartCount > 0 && (
            <span
              className="k-cart-count px-1.5 py-1 text-xs font-extrabold leading-none text-[#0b0b0c]"
              style={{ background: LIME }}
            >
              {cartCount}
            </span>
          )}
        </TopTab>
      </nav>
      <div className="bmg-player">
        <button
          type="button"
          onClick={() => openTab("settings")}
          aria-label="Settings"
          title="Screen, sound and mouse"
          className="flex h-[3.05rem] w-[3.05rem] items-center justify-center border transition-colors hover:bg-[#1c1c20]"
          style={{ borderColor: tab === "settings" ? LIME : "#2a2a2e", color: tab === "settings" ? LIME : "#9b9a94" }}
        >
          <SlidersHorizontal size={21} />
        </button>
        <SessionClock host={host} hostAt={hostAt} openAddTime={openAddTime} />
        <PlayerMenu {...menu} openTab={openTab} />
      </div>
    </header>
  );
}

/** A tab in the top bar: tall, caps, a lime bar under the one that is open. */
function TopTab({
  active,
  onClick,
  icon,
  label,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className="bmg-tab"
    >
      {icon}
      <span>{label}</span>
      {children}
    </button>
  );
}
