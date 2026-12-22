"use client";

import { useCallback, useState, type ReactNode } from "react";
import { ShoppingBag, WifiOff } from "lucide-react";
import type { KioskSettings, PageMessage } from "@/lib/kioskBridge";
import type { KioskCustomer } from "@/lib/kioskState";
import { filterTiles, type LibraryTile } from "@/lib/kioskLibrary";
import type { TimeApi } from "../AddTimeSheet";
import { stationLabel } from "../Brand";
import { HelpCenter } from "../HelpCenter";
import { ChatButton, ReplyToast, useKioskChat, type ChatApi } from "../HelpChat";
import { LibraryTab } from "../library/LibraryTab";
import { Notice } from "../Notice";
import { SettingsTab, type SettingMessage } from "../SettingsTab";
import { ShopTab, type Cart, type ShopApi } from "../ShopTab";
import { Spotlight } from "../Spotlight";
import type { SessionTab } from "../Taskbar";
import { EndSessionDialog } from "./EndSessionDialog";
import { driftSeconds, LiveTimeSheet, SessionTaskbar, type ClockSnapshot } from "./SessionClock";
import { SessionHeader } from "./SessionHeader";

const QUIET_KEY = "bmg-quiet";

/** In a session: who is playing, how long is left, and the games. */
export function SessionScreen({
  host,
  hostAt,
  customer,
  stationName,
  tiles,
  shopApi,
  timeApi,
  chatApi,
  settings,
  changeSetting,
  send,
  launchCard,
  webEndConfirmation,
}: ClockSnapshot & {
  customer: KioskCustomer | null;
  stationName: string;
  tiles: LibraryTile[];
  shopApi: ShopApi;
  timeApi: TimeApi;
  chatApi: ChatApi;
  settings: KioskSettings | null;
  changeSetting: (message: SettingMessage) => void;
  send: (message: PageMessage) => void;
  /** What is starting, or why it did not. */
  launchCard: ReactNode;
  /** Whether this page asks before ending; older agents ask in their own window. */
  webEndConfirmation: boolean;
}) {
  const station = stationLabel(stationName);
  const [tab, setTab] = useState<SessionTab>("home");
  const [quiet, setQuiet] = useState(() => localStorage.getItem(QUIET_KEY) === "true");
  const [ending, setEnding] = useState(false);

  // Kept here so it survives a trip to the games and back.
  const [cart, setCart] = useState<Cart>({});
  const [cartPack, setCartPack] = useState<{ label: string; requestId: string } | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const cartCount = Object.values(cart).reduce((a, b) => a + b, cartPack ? 1 : 0);

  const [selectedPack, setSelectedPack] = useState<string | null>(null);
  const [addTimeOpen, setAddTimeOpen] = useState(false);
  const openAddTime = useCallback(() => setAddTimeOpen(true), []);
  // Stable, so the sheet's own timers are not restarted by every clock tick.
  const closeAddTime = useCallback(() => {
    setAddTimeOpen(false);
    setSelectedPack(null);
  }, []);

  const [chatOpen, setChatOpen] = useState(false);
  const chat = useKioskChat(
    chatApi,
    () => (host.secondsPlayed === null ? null : host.secondsPlayed + driftSeconds(hostAt)),
    chatOpen,
  );

  const launch = (tile: LibraryTile) => {
    const outOfTime = !host.openEnded && host.secondsLeft !== null && host.secondsLeft <= driftSeconds(hostAt);
    if (tile.name === host.runningGame) send({ type: "returnToGame" });
    else if (outOfTime) openAddTime();
    else send({ type: "launch", id: tile.id });
  };

  return (
    <div className="bmg-shell flex h-full flex-col" data-quiet={quiet}>
      <SessionHeader
        tab={tab}
        openTab={setTab}
        cartCount={cartCount}
        inert={checkingOut}
        host={host}
        hostAt={hostAt}
        openAddTime={openAddTime}
        customer={customer}
        stationName={stationName}
        quiet={quiet}
        toggleQuiet={() => {
          localStorage.setItem(QUIET_KEY, String(!quiet));
          setQuiet(!quiet);
        }}
        openHelp={() => setChatOpen(true)}
        endSession={() => (webEndConfirmation ? setEnding(true) : send({ type: "endSession", flag: false }))}
      />

      {ending && (
        <EndSessionDialog
          station={station}
          running={host.runningGame}
          onClose={() => setEnding(false)}
          onEnd={() => {
            setEnding(false);
            send({ type: "endSessionConfirmed", value: host.sessionGeneration ?? 0 });
          }}
        />
      )}

      {!checkingOut && !chatOpen && !addTimeOpen && (
        <div className="bmg-help" data-shop={tab === "shop"}>
          {tab === "shop" && (
            <button className="shop-jump" onClick={() => document.getElementById("shop-cart")?.focus()}>
              <ShoppingBag size={16} /> View cart · {cartCount}
            </button>
          )}
          <ChatButton unread={chat.unread} onClick={() => setChatOpen(true)} />
        </div>
      )}

      {/* Keyed by tab: each screen slides in when opened. */}
      <main data-page={tab} key={tab} className="flex-1 overflow-y-auto px-[2.5vw] pb-[4vh] pt-[3.5vh]">
        <div className="k-up">
          {tab === "home" && (
            <Spotlight
              games={filterTiles(tiles, "games", "")}
              running={host.runningGame}
              launch={launch}
              library={() => setTab("library")}
              station={station}
              prices={host.prices}
              buy={openAddTime}
            />
          )}
          {tab === "library" && (
            <LibraryTab station={station} tiles={tiles} running={host.runningGame} onLaunch={launch} />
          )}
          {tab === "shop" && (
            <ShopTab
              api={shopApi}
              stationLabel={station}
              cart={cart}
              setCart={setCart}
              setCheckingOut={setCheckingOut}
              gameTime={{
                prices: host.prices,
                selected: cartPack,
                select: setCartPack,
                api: timeApi,
                walletBalance: customer?.walletBalance ?? null,
                onBuy: (label) => {
                  setSelectedPack(label);
                  openAddTime();
                },
              }}
            />
          )}
          {tab === "settings" && <SettingsTab station={station} settings={settings} change={changeSetting} />}
        </div>
      </main>

      <div className="bmg-taskbar-dock" inert={checkingOut}>
        <SessionTaskbar
          host={host}
          hostAt={hostAt}
          tab={tab}
          setTab={setTab}
          tiles={tiles}
          send={send}
          openAddTime={openAddTime}
        />
      </div>

      {addTimeOpen && (
        <LiveTimeSheet
          selectedPack={selectedPack}
          onBought={() => { if (selectedPack) setCartPack(null); }}
          host={host}
          hostAt={hostAt}
          api={timeApi}
          onClose={closeAddTime}
          onOtherWay={() => send({ type: "addTime" })}
          station={station}
        />
      )}

      {chatOpen && (
        <HelpCenter
          messages={chat.messages}
          onSend={chat.send}
          onClose={() => setChatOpen(false)}
          stationLabel={station}
          onAddTime={openAddTime}
          onOpenShop={() => setTab("shop")}
          onOpenSettings={() => setTab("settings")}
        />
      )}

      <div className="bmg-notice-stack">
        {!host.connected && (
          <Notice label="Station offline" icon={<WifiOff size={23} />} error>
            Check with staff before paying or adding time.
          </Notice>
        )}
        {launchCard}
        {!checkingOut && !chatOpen && chat.unread > 0 && chat.latestStaff && (
          <ReplyToast message={chat.latestStaff} onOpen={() => setChatOpen(true)} />
        )}
      </div>
    </div>
  );
}
