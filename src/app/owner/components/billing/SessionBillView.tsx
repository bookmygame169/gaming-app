import type { ReactNode } from "react";
import { Gamepad2, Plus } from "lucide-react";
import type { BillCustomer } from "../../hooks/useBillCustomer";
import type { SessionBill } from "../../hooks/useSessionBill";
import { formatDurationLabel } from "../../utils";
import { consoleLabel, type UpiPayee } from "../../utils/billing";
import { CustomerPanel } from "./CustomerPanel";
import { ConsoleChoice, SessionLine } from "./SessionLine";
import { SnackPicker } from "./SnackPicker";
import { Breakdown, ChargeBox, PAYMENT_OPTIONS, Switch, TICKET_SECTION, TicketHeader, TicketNote, TicketSubmit, UpiQr } from "./Ticket";

/** The walk-in and advance screen: the bill on the left, its summary on the right. */
export function SessionBillView({ bill, customer, payee }: { bill: SessionBill; customer: BillCustomer; payee: UpiPayee }) {
  return (
    <div className="bill-layout">
      <div className="flex flex-col gap-3.5">
        <CustomerPanel customer={customer} phoneRequired={bill.advance} />
        {bill.lines.length === 0 ? <ConsolePicker bill={bill} /> : (
          <>
            <div className="space-y-3">
              {bill.lines.map((line, index) => <SessionLine key={line.id} bill={bill} line={line} number={index + 1} />)}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => bill.addLine()}
                className="bill-add whitespace-nowrap border border-dashed border-[#f2f0ea]/[0.22] px-4 py-3 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/70 transition-colors hover:border-[#d8ff3c] hover:text-[#d8ff3c]"
              >
                <Plus size={15} /> Add console
              </button>
              <span className="min-w-[10px] flex-1" />
              <span className="self-center font-mono text-[10.5px] text-[#b7b5c5]">Same bill and start time</span>
            </div>
          </>
        )}
        <SnackPicker bill={bill} />
      </div>
      <div><SessionTicket bill={bill} payee={payee} /></div>
    </div>
  );
}

function ConsolePicker({ bill }: { bill: SessionBill }) {
  return (
    <section className="bill-picker">
      <h2><Gamepad2 size={19} /> Choose a console</h2>
      <div>
        {bill.consoles.map((type) => (
          <button key={type} type="button" onClick={() => bill.addLine(type)}>
            <ConsoleChoice type={type} count={bill.stationsOf(type).length} />
          </button>
        ))}
      </div>
      {bill.consoles.length === 0 && <p>Add a station in Stations to start billing.</p>}
    </section>
  );
}

function SessionTicket({ bill, payee }: { bill: SessionBill; payee: UpiPayee }) {
  const { advance, charge, payWhen } = bill;
  const empty = bill.lines.length === 0;

  return (
    <div className="bill-ticket">
      <TicketHeader
        label={advance ? "Customer pays" : payWhen === "now" ? "Collect now" : "Collect at session end"}
        amount={charge.amount} paymentMode={bill.paymentMode}
      />

      <Breakdown empty={empty ? "Choose a console to start a session." : null} total={charge.total}>
        {bill.lines.map((line) => (
          <div key={line.id}>
            <span>{[consoleLabel(line.console), line.station?.toUpperCase(), line.game].filter(Boolean).join(" · ")}
              <small>{line.quantity} {line.quantity === 1 ? "player" : "players"} · {formatDurationLabel(line.duration)}</small>
            </span>
            <b>₹{line.price}</b>
          </div>
        ))}
        {bill.snacks.map(({ item, qty }) => (
          <div key={item.id}><span>{qty} × {item.name}</span><b>₹{qty * item.price}</b></div>
        ))}
      </Breakdown>

      <div className={`grid grid-cols-2 gap-2.5 ${TICKET_SECTION}`}>
        <TimeField type="time" value={bill.startTime} onChange={bill.setStartTime}>
          START {!advance && (bill.startsNow ? <span className="text-[#d8ff3c]">· NOW</span> : (
            <button
              type="button"
              onClick={(event) => { event.preventDefault(); bill.setStartTime(null); }}
              className="text-[#d8ff3c] hover:underline"
            >
              USE NOW
            </button>
          ))}
        </TimeField>
        <div className="flex flex-col gap-1.5">
          <span className="font-mono text-[9px] tracking-[0.16em] text-[#f2f0ea]/[0.38]">ENDS</span>
          <span className="font-mono text-[12.5px] text-[#d8ff3c]">{bill.endTime}</span>
        </div>
      </div>
      {advance && <div className={TICKET_SECTION}><TimeField type="date" value={bill.date} onChange={bill.setDate}>DATE</TimeField></div>}

      <div className={`flex flex-col gap-2.5 ${TICKET_SECTION}`}>
        <span className="font-mono text-[9.5px] tracking-[0.2em] text-[#f2f0ea]/[0.42]">PAYMENT</span>
        {advance ? (
          <p className="font-mono text-[10.5px] leading-[1.5] text-[#ff5c2b]">
            Locked to UPI. Share the link and confirm once it shows in Paytm Business.
          </p>
        ) : (
          <>
            <Switch options={PAYMENT_OPTIONS} value={bill.paymentMode} onChange={bill.setPaymentMode} />
            <Switch options={[{ id: "now", label: "PAID NOW" }, { id: "end", label: "PAY AT END" }]} value={payWhen} onChange={bill.setPayWhen} />
          </>
        )}
        <ChargeBox charge={charge} />
      </div>
      {!advance && bill.paymentMode === "upi" && <UpiQr payee={payee} amount={charge.amount} reference="walkin00" />}

      <div className="flex flex-col gap-2 px-[18px] pb-4 pt-3.5">
        <TicketSubmit error={bill.error} disabled={bill.saving || empty} onClick={bill.submit}>
          {bill.saving ? "CREATING…"
            : advance ? "CREATE PAYMENT LINK →"
            : payWhen === "now" ? `TAKE ₹${charge.amount} · START SESSION →`
            : `START SESSION · ₹${charge.amount} AT END →`}
        </TicketSubmit>
        <div className="grid grid-cols-2 gap-2">
          <PlainButton onClick={bill.reset} disabled={bill.saving}>RESET</PlainButton>
          <PlainButton onClick={() => window.print()} disabled={empty}>PRINT BILL</PlainButton>
        </div>
        <TicketNote>
          {advance
            ? "The link holds the machines for the date and time above. Nothing starts until the money shows in Paytm Business and you confirm it."
            : "Starting the session books the machines and opens the tab. Snacks come off stock as the bill is taken."}
        </TicketNote>
      </div>
    </div>
  );
}

function TimeField({ type, value, onChange, children }: { type: "time" | "date"; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-center gap-2 font-mono text-[9px] tracking-[0.16em] text-[#f2f0ea]/[0.38]">{children}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full bg-transparent font-mono text-[12.5px] text-[#f2f0ea] focus:outline-none"
        style={{ colorScheme: "dark" }}
      />
    </label>
  );
}

function PlainButton({ onClick, disabled, children }: { onClick: () => void; disabled: boolean; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="border border-[#f2f0ea]/[0.16] py-[11px] font-mono text-[10.5px] tracking-[0.14em] text-[#f2f0ea]/60 transition-colors hover:border-[#f2f0ea] hover:text-[#f2f0ea] disabled:opacity-40"
    >
      {children}
    </button>
  );
}
