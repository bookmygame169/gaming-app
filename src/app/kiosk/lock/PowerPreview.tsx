"use client";

import { useEffect, useRef } from "react";
import { LockKeyhole, Power, RotateCcw } from "lucide-react";

export type PowerAction = "restart" | "shutDown";

/** The demo's restart and shut-down question. Live stations use the owned Windows dialog in ConfirmForm. */
export function PowerPreview({ action, station, close }: { action: PowerAction; station: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const restart = action === "restart";
  const verb = restart ? "Restart" : "Shut down";
  const Icon = restart ? RotateCcw : Power;
  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  return (
    <dialog ref={dialog} className="bmg-end bmg-power" data-action={action}
      aria-labelledby="power-title" aria-describedby="power-note" onCancel={close}>
      <div className="bmg-end-banner">
        <span className="bmg-station">BookMyGame / {station}</span>
        <span className="bmg-end-emblem"><Icon size={34} strokeWidth={2.4} /></span>
      </div>
      <div className="bmg-end-content">
        <h2 className="k-display" id="power-title">{verb} PC?</h2>
        <div id="power-note">
          <p>{restart ? "This PC will restart and return to the lock screen." :
            "This PC will turn off. Press the power button to turn it back on."}</p>
          <div className="bmg-end-lock"><LockKeyhole size={16} /> Demo only · No power commands will be sent</div>
        </div>
        <div className="bmg-end-actions">
          <button type="button" onClick={close}>Cancel</button>
          <button type="button" onClick={close}><Icon size={17} /> {verb}</button>
        </div>
      </div>
    </dialog>
  );
}
