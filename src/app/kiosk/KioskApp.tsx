"use client";

import "./kiosk.css";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { Gamepad2 } from "lucide-react";
import { LIME } from "@/lib/brandColors";
import type { KioskMedia } from "@/lib/kioskBridge";
import { buildTiles } from "@/lib/kioskLibrary";
import { useHost } from "./hooks/useHost";
import { useKioskState } from "./hooks/useKioskState";
import { useLaunch } from "./hooks/useLaunch";
import { useStationApis } from "./hooks/useStationApis";
import { DEMO_KIOSK } from "./kioskDemo";
import { LaunchNotice } from "./LaunchNotice";
import { LockScreen } from "./lock/LockScreen";
import { SessionScreen } from "./session/SessionScreen";
import { Shell } from "./Shell";
import { useKioskHealth } from "./useKioskHealth";
import { WalletPinPad } from "./WalletPin";

/** The kiosk: the lock screen while nobody is playing, the session screen while somebody is. */
export default function KioskApp() {
  const params = useSearchParams();
  const demo = params.get("demo");
  // ?covers=0 shows a café that has not set any covers yet.
  const demoNoCovers = params.get("covers") === "0";

  const host = useHost(demo);
  const { hasBridge, hello, state, stateAt, media: ownMedia, session } = host;
  const isDemo = hasBridge === false && !!demo;
  const demoState = useMemo(
    () => (isDemo ? { ...DEMO_KIOSK, covers: demoNoCovers ? {} : DEMO_KIOSK.covers } : null),
    [isDemo, demoNoCovers],
  );
  const customerState = useKioskState(host, demoState);
  const { kiosk } = customerState;

  const repairs = kiosk?.repairs?.images;
  const media = useMemo<KioskMedia | null>(
    () => (repairs ? { type: "media", icons: ownMedia?.icons ?? {}, covers: ownMedia?.covers ?? {}, repairs } : ownMedia),
    [repairs, ownMedia],
  );
  const games = state?.games;
  const covers = kiosk?.covers;
  const tiles = useMemo(() => buildTiles(games ?? [], media, covers ?? {}), [games, media, covers]);

  useKioskHealth(hello, state, stateAt, kiosk, media);
  const { shopApi, timeApi, chatApi, pinAsk } = useStationApis(demo, host, customerState);
  const { note, dismiss, send } = useLaunch(demo, host, tiles);

  if (hasBridge === null) return <Shell />;

  if (!hasBridge && !demo) {
    return (
      <Shell>
        <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
          <Gamepad2 size={40} color={LIME} />
          <h1 className="text-2xl font-bold">BookMyGame kiosk</h1>
          <p className="max-w-md text-sm text-[#9b9a94]">
            This screen runs inside the BookMyGame lock app on a café&apos;s gaming PC.
          </p>
        </div>
      </Shell>
    );
  }

  if (!state) {
    return (
      <Shell>
        <div className="flex h-full items-center justify-center text-sm text-[#9b9a94]">Starting…</div>
      </Shell>
    );
  }

  const stationName = kiosk?.stationName ?? hello?.stationName ?? "This PC";

  return (
    <Shell>
      {/* Keep the dedicated lock window ready behind the game menu. The
          real host state still controls session actions and idle updates. */}
      {state.locked || hello?.screen === "lock" ? (
        <LockScreen
          previewOnly={isDemo}
          host={state}
          cafeName={kiosk?.cafeName ?? null}
          stationName={stationName}
          send={send}
          tiles={tiles}
        />
      ) : (
        <SessionScreen
          // A new player starts afresh: no cart, chat or open tab from the last one.
          key={`${session}:${kiosk?.bookingId}`}
          host={state}
          hostAt={stateAt}
          customer={kiosk?.customer ?? null}
          stationName={stationName}
          tiles={tiles}
          shopApi={shopApi}
          timeApi={timeApi}
          chatApi={chatApi}
          settings={host.settings}
          changeSetting={host.changeSetting}
          send={send}
          launchCard={note && <LaunchNotice note={note} demo={isDemo} dismiss={dismiss} />}
          webEndConfirmation={isDemo || hello?.webEndConfirmation === true}
        />
      )}
      {pinAsk && (
        <WalletPinPad
          key={`${pinAsk.need}:${pinAsk.message}`}
          need={pinAsk.need}
          message={pinAsk.message}
          amount={pinAsk.amount}
          busy={pinAsk.busy}
          onSubmit={(pin) => pinAsk.answer(pin)}
          onCancel={() => pinAsk.answer(null)}
        />
      )}
    </Shell>
  );
}
