import { useEffect, useState } from "react";
import { CalendarDays, CheckCircle, Clock, ExternalLink, Gamepad2, IndianRupee, Store } from "lucide-react";
import type { TakenBill } from "../../hooks/useSessionBill";
import { buildAdvanceBookingPaymentMessage, buildBookingTicketMessage, buildWhatsAppUrl, formatDurationLabel } from "../../utils";
import { Card } from "../ui";

const SECONDS = 8;

function whatsAppMessage(booking: TakenBill): string {
  const details = {
    customerName: booking.name,
    cafeName: booking.cafeName,
    date: booking.date,
    startTime: booking.time,
    duration: booking.duration,
    itemsLabel: booking.itemsLabel,
    totalAmount: booking.amount,
  };
  return booking.advance
    ? buildAdvanceBookingPaymentMessage({ ...details, paymentLink: booking.paymentLink })
    : buildBookingTicketMessage({ ...details, paymentMode: booking.paymentMode });
}

/** What was just booked, with a way to send it to the customer. */
export function BookingDone({ booking, onClose }: { booking: TakenBill; onClose: () => void }) {
  const { advance } = booking;
  const color = advance ? "#ff5c2b" : "#d8ff3c";

  // Moves on by itself, unless there is something to read or a link to send.
  const counting = !advance && !booking.snackProblem;
  const [left, setLeft] = useState(SECONDS);
  useEffect(() => {
    if (!counting) return;
    const timer = setTimeout(() => (left > 1 ? setLeft(left - 1) : onClose()), 1000);
    return () => clearTimeout(timer);
  }, [counting, left, onClose]);

  const rows = [
    ...(booking.cafeName ? [{ Icon: Store, label: "Cafe", value: booking.cafeName }] : []),
    { Icon: CalendarDays, label: "Date", value: booking.date },
    { Icon: Clock, label: "Time", value: `${booking.time} (${formatDurationLabel(booking.duration, { long: true })})` },
    { Icon: Gamepad2, label: "Session", value: booking.itemsLabel },
    { Icon: IndianRupee, label: advance ? "Amount due" : "Amount", value: `₹${booking.amount} · ${booking.paymentMode}`, color },
  ];

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center gap-4 border px-5 py-4" style={{ borderColor: `${color}33` }}>
        <div className="flex h-11 w-11 items-center justify-center" style={{ background: `${color}26`, color }}><CheckCircle size={20} /></div>
        <div>
          <p className="text-lg font-semibold text-[#f2f0ea]">{advance ? "Payment link ready" : "Booking confirmed"}</p>
          <p className="text-sm" style={{ color }}>{booking.name}</p>
        </div>
      </div>

      {booking.snackProblem && (
        <p role="alert" className="border border-[#ff5c2b]/30 bg-[#ff5c2b]/10 px-4 py-3 text-sm text-[#ff5c2b]">{booking.snackProblem}</p>
      )}

      <Card className="overflow-hidden" padding="none">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-4 border-b border-[#f2f0ea]/[0.07] px-4 py-3 last:border-b-0">
            <span className="flex items-center gap-2 text-sm text-[#f2f0ea]/40"><row.Icon size={13} color={row.color} />{row.label}</span>
            <span className="text-right text-sm font-medium text-[#f2f0ea]" style={{ color: row.color }}>{row.value}</span>
          </div>
        ))}
      </Card>

      {advance && (
        <a
          href={booking.paymentLink} target="_blank" rel="noopener noreferrer"
          className="flex items-center justify-between px-4 py-3 text-sm text-[#d8ff3c] transition hover:underline"
        >
          <span className="min-w-0 truncate">{booking.paymentLink}</span>
          <ExternalLink size={14} className="shrink-0" />
        </a>
      )}

      {counting && (
        <div className="flex items-center justify-between px-3 py-2">
          <span className="text-xs text-[#f2f0ea]/40">Auto-reset in</span>
          <div className="flex items-center gap-2">
            <span className="mono text-sm font-bold text-[#f2f0ea]">{left}s</span>
            <div className="h-1 w-24 overflow-hidden bg-[#f2f0ea]/[0.08]">
              <div className="h-full bg-[#d8ff3c] transition-all duration-1000" style={{ width: `${(left / SECONDS) * 100}%` }} />
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        {booking.phone ? (
          <a
            href={buildWhatsAppUrl(booking.phone, whatsAppMessage(booking))} target="_blank" rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 bg-[#25D366] px-4 py-3 text-sm font-semibold text-[#f2f0ea] transition-colors hover:bg-[#20b558]"
          >
            {advance ? "Send payment link" : "Send on WhatsApp"}
          </a>
        ) : (
          <div className="flex items-center justify-center px-4 py-3 text-sm text-[#f2f0ea]/40">No phone number</div>
        )}
        <button type="button" onClick={onClose} className="px-4 py-3 text-sm font-semibold text-[#f2f0ea] transition hover:text-[#d8ff3c]">
          New booking
        </button>
      </div>
    </div>
  );
}
