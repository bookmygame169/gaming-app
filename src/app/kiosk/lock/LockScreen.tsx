"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowRight, LoaderCircle, MapPin, Power, RotateCcw, WifiOff } from "lucide-react";
import type { KioskHostState, PageMessage } from "@/lib/kioskBridge";
import { filterTiles, type LibraryTile } from "@/lib/kioskLibrary";
import { timePacks } from "@/lib/kioskShopLook";
import { BrandMark, stationLabel } from "../Brand";
import { Notice } from "../Notice";
import { PayOnPcDemo } from "../PayOnPcDemo";
import { usePictures } from "../usePictures";
import { LockLibrary } from "./LockLibrary";
import { PowerPreview, type PowerAction } from "./PowerPreview";
import { StationClock } from "./StationClock";

/** Locked: which machine this is and how to get on it. */
export function LockScreen({
  previewOnly,
  host,
  cafeName,
  stationName,
  send,
  tiles,
}: {
  host: KioskHostState;
  cafeName: string | null;
  stationName: string;
  send: (message: PageMessage) => void;
  tiles: LibraryTile[];
  previewOnly: boolean;
}) {
  const [powerPreview, setPowerPreview] = useState<PowerAction | null>(null);
  const requestPower = (type: PowerAction) => {
    if (previewOnly) setPowerPreview(type);
    else send({ type });
  };
  const [showPayment, setShowPayment] = useState(false);
  const games = filterTiles(tiles, "games", "");
  const { usable, failed } = usePictures();
  const backdrop = games.map((game) => usable(game.hero)).find(Boolean);
  const label = stationLabel(stationName);
  // "PC 07" in two colours: the word, then the number in lime.
  const split = label.match(/^(.*?)(\d+)$/);
  const packs = timePacks(host.prices).slice(0, 3);

  return (
    <div className="k-lock relative flex h-full flex-col">
      <header className="relative flex items-center justify-between">
        <div className="bmg-lock-identity">
          <BrandMark />
          <span className="bmg-lock-wordmark k-display">BOOKMY<em>GAME</em></span>
          {cafeName?.trim() && (
            <div className="bmg-lock-venue">
              <MapPin size={16} aria-hidden="true" />
              <span title={cafeName}>{cafeName}</span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-8">
          <StationClock connected={host.connected} />
          <div className="bmg-power-controls" role="group" aria-label="Station power">
            <button type="button" aria-haspopup="dialog" onClick={() => requestPower("restart")}>
              <span><RotateCcw size={17} /></span> Restart
            </button>
            <button type="button" aria-haspopup="dialog" onClick={() => requestPower("shutDown")}>
              <span><Power size={17} /></span> Shut down
            </button>
          </div>
        </div>
      </header>

      <main>
        <section className="k-welcome">
          <div className="bmg-station-plate" data-online={host.connected}>
            {backdrop && <img className="bmg-station-art" src={backdrop} alt="" onError={failed(backdrop)} />}
            <p role="status" className="bmg-availability">
              {host.connected ? "Available to play" : "Offline · Ask at the counter"}
            </p>
            <h1 className="k-station" aria-label={label}
              style={{ "--station-size": `${92 / Math.max(5, label.length)}cqw` } as React.CSSProperties}>
              {split ? <>{split[1].trim()} <em>{split[2]}</em></> : label}
            </h1>
          </div>
          {games.length > 0 && <LockLibrary games={games} />}
        </section>

        <section aria-label="Start a session" className="k-checkout">
          <div className="bmg-lock-title">
            <span className="bmg-station">{label} / Quick start</span>
            <h2 className="k-display">Start <em>session</em></h2>
          </div>
          <div className="bmg-lock-scan">
            {host.connected && host.scanUrl ? (
              <>
                <QRCodeSVG value={host.scanUrl} size={220} level="M" marginSize={4} title={`Scan to start on ${label}`} />
                <p><strong>Scan with your phone</strong>Choose a pack and pay by UPI or wallet. Your session starts after confirmation.</p>
              </>
            ) : (
              <Notice label={host.connected ? "Session QR" : "Station offline"} error={!host.connected}
                icon={host.connected ? <LoaderCircle className="animate-spin" /> : <WifiOff />}>
                {host.connected ? "Getting your QR code…" : "Please ask at the counter."}
              </Notice>
            )}
          </div>
          {packs.length > 0 && (
            <div className="bmg-lock-packs">
              {packs.map((pack) => (
                <div key={pack.label} data-best={pack.bestValue}>
                  <strong>{pack.label}</strong>
                  <b>{pack.price}</b>
                  {pack.perHour && <small>₹{pack.perHour} / hr</small>}
                  {pack.bestValue && <span>Best value</span>}
                </div>
              ))}
            </div>
          )}
          {host.canPayHere && (
            <button
              type="button"
              onClick={() => previewOnly ? setShowPayment(true) : send({ type: "payNow" })}
              className="bmg-lock-pay"
            >
              Pay on this PC
              <ArrowRight size={26} strokeWidth={2.6} />
            </button>
          )}
        </section>
      </main>

      {previewOnly && powerPreview && (
        <PowerPreview action={powerPreview} station={label} close={() => setPowerPreview(null)} />
      )}
      {previewOnly && showPayment && (
        <PayOnPcDemo station={label} prices={host.prices} close={() => setShowPayment(false)} />
      )}
    </div>
  );
}
