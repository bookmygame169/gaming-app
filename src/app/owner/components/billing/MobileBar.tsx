import type { SessionBill } from "../../hooks/useSessionBill";
import { Button } from "../ui";

const CHIP = "border px-3 py-2 text-sm font-semibold transition-colors";

/** The total and the confirm button, always in reach on a phone. */
export function MobileBar({ bill }: { bill: SessionBill }) {
  return (
    <div className="bill-mobile fixed left-0 right-0 z-50 flex items-center gap-3 border-t border-[#f2f0ea]/10 bg-[#0d0d14]/95 px-4 py-3 backdrop-blur-md">
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-medium text-[#f2f0ea]/40">Total</p>
        <p className="text-xl font-bold leading-none text-[#f2f0ea]">₹{bill.charge.amount}</p>
      </div>
      <div className="flex gap-2">
        {bill.advance ? (
          <span className={`${CHIP} border-[#ff5c2b]/30 bg-[#ff5c2b]/15 text-[#ff5c2b]`}>UPI</span>
        ) : (
          <>
            <button
              type="button"
              onClick={() => bill.setPaymentMode(bill.paymentMode === "cash" ? "upi" : "cash")}
              className={`${CHIP} border-[#d8ff3c]/30 bg-[#d8ff3c]/15 text-[#d8ff3c]`}
            >
              {bill.paymentMode === "cash" ? "Cash" : "UPI"}
            </button>
            <button
              type="button"
              onClick={() => bill.setPayWhen(bill.payWhen === "now" ? "end" : "now")}
              className={`${CHIP} whitespace-nowrap border-[#f2f0ea]/20 text-[#f2f0ea]/80`}
            >
              {bill.payWhen === "now" ? "Paid now" : "Pay at end"}
            </button>
          </>
        )}
        <Button onClick={bill.submit} loading={bill.saving} className="px-5 py-2 text-sm font-bold">
          {bill.advance ? "Create link" : "Confirm"}
        </Button>
      </div>
    </div>
  );
}
