import { useState } from "react";

/** The amount to charge: the total, unless the owner typed another. A new total clears what was typed. */
export function useTypedAmount(total: number) {
  const [typed, setTyped] = useState<number | null>(null);
  const [typedFor, setTypedFor] = useState(total);
  if (typedFor !== total) {
    setTypedFor(total);
    setTyped(null);
  }

  return {
    total,
    amount: typed ?? total,
    change: (value: number) => setTyped(value === total ? null : Math.max(0, value)),
    clear: () => setTyped(null),
  };
}
export type TypedAmount = ReturnType<typeof useTypedAmount>;
