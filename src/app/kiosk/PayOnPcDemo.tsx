"use client";

import { Notice } from "./Notice";

import { useEffect, useRef, useState } from "react";
import { Check, Clock, QrCode, Store } from "lucide-react";
import type { KioskHostState } from "@/lib/kioskBridge";

const stages = ["Your details", "Time pack", "Payment", "Review", "Approval"];
const titles = ["Your details", "Choose a time pack", "Choose payment", "Review your session", "Awaiting approval"];

// Browser-only preview of the Windows PayNowForm. No customer data or payment requests.
export function PayOnPcDemo({
  station,
  prices,
  close,
}: {
  station: string;
  prices: KioskHostState["prices"];
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const [pack, setPack] = useState<number | null>(null);
  const [upi, setUpi] = useState(false);
  const choice = pack === null ? null : prices[pack];
  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);
  const methods = ["Pay at the counter", "Pay online by UPI"];
  return (
    <dialog className="bmg-pc-demo" ref={dialog} aria-labelledby="pc-title" onCancel={close}>
      <aside>
        <div className="bmg-station">BookMyGame</div>
        <strong className="k-display">{station}</strong>
        <ol>
          {stages.map((label, i) => (
            <li key={label} aria-current={i === step ? "step" : undefined} data-done={i < step}>
              <b>{i < step ? <Check size={16} /> : `0${i + 1}`}</b>
              <span>{label}</span>
            </li>
          ))}
        </ol>
        <small className="k-label">Pay on this PC</small>
      </aside>
      <section key={step}>
        <h2 id="pc-title" className="k-display">
          {titles[step]}
        </h2>
        <p>Demo only · Sample details · No payments or requests sent</p>
        {step === 0 && (
          <>
            <label>
              Player name
              <input readOnly value="Aarav" />
            </label>
            <label>
              Mobile number
              <input readOnly value="0000000000" />
            </label>
            <div className="pc-hint">
              <strong>Already have a membership?</strong>Scan the code on the lock screen to use your hours.
            </div>
          </>
        )}
        {step === 1 &&
          prices.map((p, i) => (
            <button key={p.label} aria-pressed={pack === i} onClick={() => setPack(i)}>
              <Clock size={18} />
              {p.label}
              <b>{p.price}</b>
            </button>
          ))}
        {step === 2 &&
          methods.map((method, i) => (
            <button key={method} aria-pressed={upi === Boolean(i)} onClick={() => setUpi(Boolean(i))}>
              {i ? <QrCode size={20} /> : <Store size={20} />}
              {method}
              <b>{choice?.price}</b>
            </button>
          ))}
        {step === 3 && (
          <dl>
            {[
              ["Name", "Aarav"],
              ["Mobile", "0000000000"],
              ["Station", station],
              ["Time pack", choice?.label],
              ["Payment", methods[Number(upi)]],
              ["Amount", choice?.price],
            ].map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {step === 4 && (
          <Notice label="Demo request" icon={<Clock />} title={`${station} · ${choice?.label} · ${choice?.price}`}>
            {upi ? "On a live station, scan the UPI code to pay." : "Pay at the café counter."} Staff approval unlocks
            the PC.
          </Notice>
        )}
        <footer>
          {step < 4 && <button onClick={() => (step ? setStep(step - 1) : close())}>{step ? "Back" : "Cancel"}</button>}
          <button disabled={step === 1 && !choice} onClick={() => (step === 4 ? close() : setStep(step + 1))}>
            {step === 4 ? "Close" : step === 3 ? "Preview request" : "Next"}
          </button>
        </footer>
      </section>
    </dialog>
  );
}
