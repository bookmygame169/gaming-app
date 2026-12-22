import { useEffect, useRef, useState } from "react";
import { phoneKey } from "@/lib/phone";
import { ownerApi } from "../ownerApi";

export type CustomerSuggestion = { name: string; phone: string; visits?: number; last_visit?: string };

/** What a customer already has with the café. */
export type CustomerAccount = {
  loyalty: { balance: number; worthRupees: number; canRedeem: boolean } | null;
  membership: { planName: string; hoursRemaining: number; isUnlimited?: boolean } | null;
  wallet: { balance: number } | null;
};
type Field = "name" | "phone";

const findCustomers = (cafeId: string, search?: string) =>
  ownerApi<CustomerSuggestion[]>(`/api/owner/coupons/customers?${new URLSearchParams({ cafeId, ...(search && { search }) })}`, { method: "GET" });

/**
 * The customer on a bill: typing their name or phone, suggestions while typing,
 * and what they already have. None of the lookups may ever block a sale, so a
 * failed one just shows nothing.
 */
export function useBillCustomer(cafeId: string, initial?: { name: string; phone: string }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [suggestions, setSuggestions] = useState<{ field: Field; people: CustomerSuggestion[] } | null>(null);
  const [regulars, setRegulars] = useState<CustomerSuggestion[]>([]);
  const [found, setFound] = useState<{ key: string; account: CustomerAccount } | null>(null);

  // Each search gets a number, so a slow answer cannot replace a newer one.
  const search = useRef<{ number: number; timer?: ReturnType<typeof setTimeout> }>({ number: 0 });
  const stopSearch = () => {
    search.current.number += 1;
    clearTimeout(search.current.timer);
  };
  useEffect(() => {
    const current = search.current;
    return () => clearTimeout(current.timer);
  }, []);

  const closeSuggestions = () => {
    stopSearch();
    setSuggestions(null);
  };

  const type = (field: Field, value: string) => {
    (field === "name" ? setName : setPhone)(value);
    stopSearch();
    if (value.trim().length < 2) return setSuggestions(null);

    const { number } = search.current;
    search.current.timer = setTimeout(() => {
      findCustomers(cafeId, value)
        .then((people) => {
          if (number === search.current.number) setSuggestions({ field, people: people.slice(0, 5) });
        })
        .catch(() => {});
    }, 300);
  };

  const pick = (customer: CustomerSuggestion) => {
    closeSuggestions();
    setName(customer.name);
    setPhone(customer.phone);
  };

  const clear = () => pick({ name: "", phone: "" });

  useEffect(() => {
    let cancelled = false;
    findCustomers(cafeId).then((people) => { if (!cancelled) setRegulars(people); }).catch(() => {});
    return () => { cancelled = true; };
  }, [cafeId]);

  const key = phoneKey(phone);
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      ownerApi<CustomerAccount & { found: boolean }>(
        `/api/owner/customer-lookup?${new URLSearchParams({ cafeId, phone: key })}`, { method: "GET" })
        .then((account) => { if (!cancelled && account.found) setFound({ key, account }); })
        .catch(() => {});
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [key, cafeId]);

  return {
    name, phone, type, pick, clear, suggestions, closeSuggestions,
    /** Kept with the phone it was looked up for, so another customer never sees it. */
    account: key && found?.key === key ? found.account : null,
    visits: key ? regulars.find((customer) => phoneKey(customer.phone) === key) ?? null : null,
  };
}
export type BillCustomer = ReturnType<typeof useBillCustomer>;
