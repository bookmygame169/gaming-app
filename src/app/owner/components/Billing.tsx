"use client";

import { useState } from "react";
import { BadgeCheck, CalendarDays, CupSoda, Gamepad2 } from "lucide-react";
import type { CafeRow } from "@/types/database";
import { getCafePayee } from "@/lib/upi";
import { useBillCustomer } from "../hooks/useBillCustomer";
import { useMembershipBill } from "../hooks/useMembershipBill";
import { useSessionBill } from "../hooks/useSessionBill";
import { useStableHandler } from "../hooks/useStableHandler";
import type { MembershipPlan } from "../utils/billing";
import type { ConsolePricingMap, StationPricingRecord } from "../utils/pricing";
import { BookingDone } from "./billing/BookingDone";
import { MembershipBillView } from "./billing/MembershipBillView";
import { MobileBar } from "./billing/MobileBar";
import { SessionBillView } from "./billing/SessionBillView";
import "./billing.css";

const MODES = [
  { id: "gaming", label: "Walk-in", Icon: Gamepad2 },
  { id: "advance", label: "Advance", Icon: CalendarDays },
  { id: "membership", label: "Membership", Icon: BadgeCheck },
] as const;

interface BillingProps {
  cafe: CafeRow;
  initialCustomer?: { name: string; phone: string; mode: "gaming" | "membership" };
  isMobile: boolean;
  consolePricing: ConsolePricingMap[string];
  stationPricing: StationPricingRecord[];
  membershipPlans: MembershipPlan[];
  onSuccess: () => void;
  onMembershipSuccess: (sold: { hasDayPass: boolean }) => void;
  onSnackOnlySale: () => void;
}

/** The counter: walk-in sessions, advance bookings paid by link, and memberships. */
export function Billing({
  cafe, initialCustomer, isMobile, consolePricing, stationPricing, membershipPlans, onSuccess, onMembershipSuccess, onSnackOnlySale,
}: BillingProps) {
  const [mode, setMode] = useState<(typeof MODES)[number]["id"]>(initialCustomer?.mode ?? "gaming");
  const customer = useBillCustomer(cafe.id, initialCustomer);
  const session = useSessionBill({ cafe, customer, advance: mode === "advance", consolePricing, stationPricing });
  const membership = useMembershipBill({ cafeId: cafe.id, customer, plans: membershipPlans, onSold: onMembershipSuccess });
  const payee = getCafePayee(cafe);

  const closeTaken = useStableHandler(() => {
    session.closeTaken();
    onSuccess();
  });

  const showBar = isMobile && mode !== "membership" && !session.taken && session.lines.length > 0;

  return (
    <div className={`bill-desk ${showBar ? "pb-24" : isMobile ? "pb-20" : ""}`}>
      <div className="bill-modes" role="group" aria-label="Billing mode">
        {MODES.map(({ id, label, Icon }) => (
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}><Icon size={18} />{label}</button>
        ))}
        <button type="button" onClick={onSnackOnlySale}><CupSoda size={18} />Snack only</button>
      </div>

      {mode === "membership" ? <MembershipBillView bill={membership} customer={customer} payee={payee} />
        : session.taken ? <BookingDone booking={session.taken} onClose={closeTaken} />
        : <SessionBillView bill={session} customer={customer} payee={payee} />}
      {showBar && <MobileBar bill={session} />}
    </div>
  );
}
