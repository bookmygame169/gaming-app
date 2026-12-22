import { useEffect, useRef } from "react";
import { LockKeyhole, Power } from "lucide-react";

/** Asked once before the PC locks. */
export function EndSessionDialog({
  station,
  running,
  onClose,
  onEnd,
}: {
  station: string;
  running: string | null;
  onClose: () => void;
  onEnd: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  return (
    <dialog className="bmg-end" ref={dialog} onCancel={onClose} aria-labelledby="end-title" aria-describedby="end-note">
      <div className="bmg-end-banner">
        <span className="bmg-station">BookMyGame</span>
        <span className="bmg-end-emblem" aria-hidden="true"><Power size={34} strokeWidth={2.4} /></span>
      </div>
      <div className="bmg-end-content">
        <h2 className="k-display" id="end-title">End <em>session?</em></h2>
        <div id="end-note">
          <p>Save your progress{running ? <> in <strong>{running}</strong></> : null} before you leave.</p>
          <div className="bmg-end-lock">
            <LockKeyhole size={17} />
            <span><strong>{station}</strong> will lock when you end this session.</span>
          </div>
        </div>
        <div className="bmg-end-actions">
          <button type="button" onClick={() => onClose()}>Keep playing</button>
          <button
            type="button"
            onClick={onEnd}
          >
            <Power size={17} /> End session
          </button>
        </div>
      </div>
    </dialog>
  );
}
