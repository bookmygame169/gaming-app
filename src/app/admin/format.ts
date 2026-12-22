export const formatCurrency = (amount: number) => `₹${amount.toLocaleString()}`;

export const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export const fullName = (person: { first_name: string | null; last_name: string | null }) =>
  [person.first_name, person.last_name].filter(Boolean).join(" ");

/** "online", "walkin" or "membership": older rows say "walk_in", newer ones "walk-in". */
export const sourceOf = (booking: { source?: string | null }) =>
  (booking.source || "").toLowerCase().replace(/[-_]/g, "");
