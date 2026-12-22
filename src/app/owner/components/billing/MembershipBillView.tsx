import { BadgeCheck, Plus, X } from "lucide-react";
import type { BillCustomer } from "../../hooks/useBillCustomer";
import type { MembershipBillState } from "../../hooks/useMembershipBill";
import { planLength, type UpiPayee } from "../../utils/billing";
import { Button, Card } from "../ui";
import { CustomerPanel } from "./CustomerPanel";
import { Breakdown, ChargeBox, PAYMENT_OPTIONS, Switch, TICKET_SECTION, TicketHeader, TicketNote, TicketSubmit, UpiQr } from "./Ticket";

const LABEL = "font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#f2f0ea]/[0.42]";
const TAG = "px-2 py-1 font-mono text-[9.5px] tracking-[0.1em]";

/** The membership screen: the plans on the left, the summary on the right. */
export function MembershipBillView({ bill, customer, payee }: { bill: MembershipBillState; customer: BillCustomer; payee: UpiPayee }) {
  const empty = bill.lines.length === 0;
  return (
    <div className="bill-layout">
      <div className="space-y-5">
        <CustomerPanel customer={customer} phoneRequired />
        <Card className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2><BadgeCheck size={17} />Membership cart</h2>
            {!empty && <Button size="sm" variant="secondary" onClick={() => bill.addLine()}><Plus size={14} /> Add Plan</Button>}
          </div>
          {bill.plans.length === 0 ? (
            <div className="border border-dashed border-[#f2f0ea]/10 px-4 py-10 text-center">
              <p className="text-sm text-[#f2f0ea]/50">No membership plans configured.</p>
              <p className="mt-1 text-xs text-[#f2f0ea]/40">Add plans in the Memberships tab first.</p>
            </div>
          ) : empty ? <PlanPicker bill={bill} /> : (
            <div className="space-y-3">{bill.lines.map((line) => <PlanCard key={line.id} bill={bill} line={line} />)}</div>
          )}
        </Card>
      </div>

      <div>
        <div className="bill-ticket">
          <TicketHeader label="Due now" amount={bill.charge.amount} paymentMode={bill.paymentMode} />
          <Breakdown empty={empty ? "Choose a plan to start your bill." : null} total={bill.charge.total}>
            {bill.lines.map(({ id, quantity, plan, price }) => (
              <div key={id}><span>{quantity} × {plan?.name || "Plan unavailable"}</span><b>{plan ? `₹${price}` : "—"}</b></div>
            ))}
          </Breakdown>
          <div className={`flex flex-col gap-2.5 ${TICKET_SECTION}`}>
            <span className="font-mono text-[9.5px] tracking-[0.2em] text-[#f2f0ea]/[0.42]">PAYMENT</span>
            <Switch options={PAYMENT_OPTIONS} value={bill.paymentMode} onChange={bill.setPaymentMode} />
            <ChargeBox charge={bill.charge} />
          </div>
          {bill.paymentMode === "upi" && <UpiQr payee={payee} amount={bill.charge.amount} reference="member00" />}
          <div className="flex flex-col gap-2 px-[18px] pb-4 pt-3.5">
            <TicketSubmit
              error={bill.error}
              disabled={bill.saving || empty || !customer.name.trim() || !customer.phone.trim()}
              onClick={bill.submit}
            >
              {bill.saving ? "SELLING…" : `SELL PASS · ₹${bill.charge.amount}`}
            </TicketSubmit>
            <TicketNote>The pass starts the moment it is sold and runs for the plan&apos;s own validity.</TicketNote>
          </div>
        </div>
      </div>
    </div>
  );
}

function PlanPicker({ bill }: { bill: MembershipBillState }) {
  return (
    <div className="border border-[#f2f0ea]/10 bg-[#111113] p-3">
      <div className="mb-3 flex items-center justify-between gap-3 px-1">
        <div>
          <div className={LABEL}>Available plans</div>
          <div className="text-sm font-medium text-[#f2f0ea]">Start the checkout with the plan you want to sell</div>
        </div>
        <span className={`${TAG} bg-[#f2f0ea]/[0.05] text-[#f2f0ea]/70`}>{bill.plans.length} plan{bill.plans.length === 1 ? "" : "s"}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {bill.plans.map((plan) => (
          <button
            key={plan.id}
            type="button"
            onClick={() => bill.addLine(plan.id)}
            className="border border-[#f2f0ea]/10 bg-[#0b0b0c] p-4 text-left transition-colors duration-150 hover:border-[#d8ff3c]"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="flex h-10 w-10 items-center justify-center bg-[#d8ff3c]/14 text-sm font-bold text-[#d8ff3c]">
                {plan.console_type?.slice(0, 2).toUpperCase() || "PL"}
              </span>
              <span className={`${TAG} bg-[#d8ff3c]/12 text-[#d8ff3c]`}>₹{plan.price}</span>
            </div>
            <div className="mt-4 text-sm font-semibold text-[#f2f0ea]">{plan.name}</div>
            <div className="mt-1 text-[11px] text-[var(--muted)]">{planLength(plan)} · {plan.validity_days} days</div>
          </button>
        ))}
      </div>
    </div>
  );
}

function PlanCard({ bill, line }: { bill: MembershipBillState; line: MembershipBillState["lines"][number] }) {
  const { id, plan, quantity } = line;
  const step = "flex h-9 w-9 items-center justify-center text-[#f2f0ea] transition-colors hover:text-[#d8ff3c]";

  return (
    <div className="bill-plan border border-[#f2f0ea]/10 bg-[#111113] p-4">
      <div className="flex items-start justify-between gap-3">
        <label className="min-w-0 flex-1">
          <span className={`mb-1.5 block ${LABEL}`}>Plan</span>
          <select
            value={line.planId}
            onChange={(event) => bill.changeLine(id, { planId: event.target.value })}
            className="w-full border border-white/[0.07] bg-[#f2f0ea]/[0.04] px-3 py-2.5 text-sm text-[#f2f0ea] focus:border-[#d8ff3c]/30 focus:outline-none"
            style={{ colorScheme: "dark" }}
          >
            {bill.plans.map((option) => <option key={option.id} value={option.id} className="bg-[#111113] text-[#f2f0ea]">{option.name}</option>)}
          </select>
        </label>
        <button
          type="button"
          onClick={() => bill.removeLine(id)}
          title="Remove this plan"
          className="flex h-8 w-8 items-center justify-center border border-[#f2f0ea]/10 text-[#f2f0ea]/50 transition-all duration-200 hover:border-[#ff5c2b]/30 hover:text-[#ff5c2b]"
        >
          <X size={14} />
        </button>
      </div>
      {plan && (
        <div className="mt-2 flex flex-wrap gap-2">
          {[plan.console_type?.toUpperCase(), planLength(plan), `${plan.validity_days} days`].filter(Boolean).map((text) => (
            <span key={text} className={`${TAG} bg-[#f2f0ea]/[0.06] text-[#f2f0ea]/70`}>{text}</span>
          ))}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-3 border border-[#f2f0ea]/10 bg-[#111113] px-3.5 py-3">
        <div>
          <div className={LABEL}>Quantity</div>
          <div className="mt-2 flex items-center gap-2">
            <button type="button" aria-label="One fewer" onClick={() => bill.changeLine(id, { quantity: Math.max(1, quantity - 1) })} className={step}>-</button>
            <span className="mono w-10 text-center text-sm font-semibold text-[#f2f0ea]">{quantity}</span>
            <button type="button" aria-label="One more" onClick={() => bill.changeLine(id, { quantity: Math.min(20, quantity + 1) })} className={step}>+</button>
          </div>
        </div>
        <div className="text-right">
          <div className={LABEL}>Line total</div>
          <div className="mono text-base font-semibold text-[#f2f0ea]">₹{line.price}</div>
          {plan && quantity > 1 && <div className="text-[11px] text-[var(--muted)]">₹{plan.price} each</div>}
        </div>
      </div>
    </div>
  );
}
