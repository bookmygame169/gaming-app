import { Search, User } from "lucide-react";
import { formatDayMonth } from "@/lib/timeUtils";
import type { BillCustomer } from "../../hooks/useBillCustomer";

/** Who the bill is for, with suggestions while typing and what they already have. */
export function CustomerPanel({ customer, phoneRequired }: { customer: BillCustomer; phoneRequired: boolean }) {
  return (
    <div className="bill-customer">
      <h2><User size={17} /> Customer
        <span><Search size={14} />{customer.visits || customer.account ? "Known customer" : "Auto lookup"}</span>
      </h2>
      <CustomerInput customer={customer} field="name" label="Customer name" className="text-sm font-semibold placeholder:font-normal" maxLength={100} />
      <CustomerInput
        customer={customer} field="phone" label={phoneRequired ? "Phone number (required)" : "Phone number"}
        className="font-mono text-[13px]" maxLength={15} inputMode="tel"
      />
      <CustomerBadges customer={customer} />
    </div>
  );
}

function CustomerInput({ customer, field, label, className, ...input }: {
  customer: BillCustomer;
  field: "name" | "phone";
  label: string;
  className: string;
  maxLength: number;
  inputMode?: "tel";
}) {
  const people = customer.suggestions?.field === field ? customer.suggestions.people : [];

  return (
    <div className="relative">
      <input
        {...input}
        value={customer[field]}
        onChange={(event) => customer.type(field, event.target.value)}
        onBlur={customer.closeSuggestions}
        placeholder={label} aria-label={label}
        className={`w-full border border-[#f2f0ea]/[0.14] bg-[#111113] px-3.5 py-3 text-[#f2f0ea] outline-none transition-colors placeholder:text-[#f2f0ea]/30 focus:border-[#d8ff3c] ${className}`}
      />
      {people.length > 0 && (
        <div className="absolute left-0 top-full z-[200] mt-2 max-h-56 w-full overflow-y-auto border border-[#f2f0ea]/10 bg-[#111113]">
          {people.map((person, index) => (
            <button
              key={`${person.phone}-${index}`}
              type="button"
              // Keeps the box focused, so its blur does not close the list first.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => customer.pick(person)}
              className="flex w-full items-center gap-3 border-b border-[#f2f0ea]/[0.07] px-4 py-3 text-left transition last:border-b-0 hover:bg-[#f2f0ea]/[0.04]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center bg-[#d8ff3c]/12 text-xs font-bold text-[#d8ff3c]">
                {person.name.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-[#f2f0ea]">{person.name}</span>
                <span className="mono block text-[11px] text-[var(--muted)]">{person.phone}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Shown while the bill is being made, because nobody opens another tab
 * mid-sale. Wallet and membership first: charging someone again for time they
 * have already paid for is the mistake worth preventing.
 */
function CustomerBadges({ customer: { account, visits } }: { customer: BillCustomer }) {
  const { wallet, membership, loyalty } = account ?? {};
  const badges = [
    wallet && wallet.balance > 0 && { text: `₹${wallet.balance} in wallet`, bright: true },
    membership && {
      text: `${membership.planName} · ${membership.isUnlimited ? "unlimited" : membership.hoursRemaining > 0 ? `${membership.hoursRemaining}h left` : "active"}`,
      bright: true,
    },
    loyalty && loyalty.balance > 0 && {
      text: `${loyalty.balance} points${loyalty.canRedeem ? ` · can take ₹${loyalty.worthRupees} off` : " · not enough to use yet"}`,
      bright: loyalty.canRedeem,
    },
    visits?.visits && { text: `${visits.visits} visit${visits.visits === 1 ? "" : "s"}`, bright: false },
    visits?.last_visit && { text: `Last ${formatDayMonth(visits.last_visit)}`, bright: false },
  ].filter((badge) => !!badge);
  if (badges.length === 0) return null;

  return (
    <div className="col-span-full flex flex-wrap items-center gap-2">
      {badges.map(({ text, bright }) => (
        <span key={text} className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${bright ? "bg-[#d8ff3c]/12 text-[#d8ff3c]" : "bg-[#f2f0ea]/[0.06] text-[#f2f0ea]/70"}`}>
          {text}
        </span>
      ))}
    </div>
  );
}
