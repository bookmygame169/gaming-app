import { useState } from "react";
import { toWholeRupees } from "@/lib/rupees";
import { ownerApi } from "../ownerApi";
import { newLineId, type MembershipPlan, type PaymentMode, type PlanLine } from "../utils/billing";
import { isPhoneNumber } from "../utils/bookingEdit";
import type { BillCustomer } from "./useBillCustomer";
import { useTypedAmount } from "./useTypedAmount";

/** Selling membership plans and day passes. */
export function useMembershipBill({ cafeId, customer, plans, onSold }: {
  cafeId: string;
  customer: BillCustomer;
  plans: MembershipPlan[];
  onSold: (sold: { hasDayPass: boolean }) => void;
}) {
  const [lines, setLines] = useState<PlanLine[]>([]);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("cash");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pricedLines = lines.map((line) => {
    const plan = plans.find((entry) => entry.id === line.planId);
    return { ...line, plan, price: plan ? plan.price * line.quantity : 0 };
  });
  const charge = useTypedAmount(toWholeRupees(pricedLines.reduce((sum, line) => sum + line.price, 0)));

  const problem = () => {
    if (!customer.name.trim()) return "Customer name is required";
    if (!customer.phone.trim()) return "Phone number is required";
    if (!isPhoneNumber(customer.phone)) return "Invalid phone number format";
    return lines.length === 0 ? "Please add at least one membership plan" : null;
  };

  const submit = async () => {
    const found = problem();
    setError(found);
    if (found) return;

    setSaving(true);
    try {
      await ownerApi("/api/owner/membership-checkout", {
        body: {
          cafe_id: cafeId,
          customer_name: customer.name.trim(),
          customer_phone: customer.phone.trim(),
          items: lines.map(({ planId, quantity }) => ({ planId, quantity })),
          final_amount: toWholeRupees(charge.amount),
          payment_mode: paymentMode,
        },
        fallbackMessage: "Please try again.",
      });
      customer.clear();
      setLines([]);
      charge.clear();
      setPaymentMode("cash");
      onSold({ hasDayPass: pricedLines.some((line) => line.plan?.plan_type === "day_pass") });
    } catch (err) {
      setError(`Failed to add membership: ${err instanceof Error ? err.message : "Please try again."}`);
    } finally {
      setSaving(false);
    }
  };

  return {
    plans, lines: pricedLines, charge, paymentMode, setPaymentMode, saving, error, submit,
    addLine: (planId: string = plans[0].id) => setLines((current) => [...current, { id: newLineId(), planId, quantity: 1 }]),
    changeLine: (id: string, patch: Partial<PlanLine>) =>
      setLines((current) => current.map((line) => (line.id === id ? { ...line, ...patch } : line))),
    removeLine: (id: string) => setLines((current) => current.filter((line) => line.id !== id)),
  };
}
export type MembershipBillState = ReturnType<typeof useMembershipBill>;
