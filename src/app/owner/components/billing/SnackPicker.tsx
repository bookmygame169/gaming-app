import { CupSoda } from "lucide-react";
import type { SessionBill } from "../../hooks/useSessionBill";

const LOW_STOCK = 6;

/** Snacks and drinks billed onto the same tab. */
export function SnackPicker({ bill }: { bill: SessionBill }) {
  if (bill.snackStock.length === 0) return null;

  return (
    <div className="bill-snacks">
      <div className="flex items-center gap-3 border-b border-[#f2f0ea]/[0.08] px-[15px] py-3">
        <span className="font-mono text-[9.5px] tracking-[0.16em] text-[#b7b5c5]"><CupSoda size={17} /> Snacks &amp; drinks</span>
        <span className="flex-1" />
        <span className="font-mono text-[11px]" style={{ color: bill.snackTotal > 0 ? "#d8ff3c" : "rgba(242,240,234,.35)" }}>
          {bill.snackTotal > 0 ? `₹${bill.snackTotal}` : "—"}
        </span>
      </div>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(210px,1fr))" }}>
        {bill.snackStock.map((snack) => {
          const qty = bill.snackQty[snack.id] || 0;
          const left = snack.stock_quantity;
          return (
            <div key={snack.id} data-picked={qty > 0} className="flex items-center gap-2.5 border-b border-r border-[#f2f0ea]/[0.05] px-[15px] py-[11px]">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-[13px] font-bold text-[#f2f0ea]">{snack.name}</span>
                <span className="font-mono text-[10px]" style={{ color: left <= LOW_STOCK ? "#ff5c2b" : "#bbb9c7" }}>
                  ₹{snack.price} · {left <= 0 ? "out of stock" : left <= LOW_STOCK ? `${left} left · low` : "in stock"}
                </span>
              </div>
              <span className="flex-1" />
              <div className="flex items-center gap-px bg-[#f2f0ea]/10">
                <StepButton label={`Remove ${snack.name}`} disabled={qty === 0} onClick={() => bill.setSnack(snack.id, qty - 1)}>−</StepButton>
                <span className="flex h-7 w-[30px] items-center justify-center bg-[#17171a] font-mono text-[12px]" style={{ color: qty > 0 ? "#d8ff3c" : "rgba(242,240,234,.4)" }}>
                  {qty}
                </span>
                {/* Selling past the stock would drive the count negative. */}
                <StepButton label={`Add ${snack.name}`} disabled={qty >= left} onClick={() => bill.setSnack(snack.id, qty + 1)}>＋</StepButton>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StepButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-label={label} onClick={onClick}
      disabled={disabled}
      className="flex h-7 w-7 items-center justify-center bg-[#17171a] font-mono text-[13px] text-[#f2f0ea]/70 transition-colors hover:bg-[#232328] hover:text-[#f2f0ea] disabled:opacity-30"
    >
      {children}
    </button>
  );
}
