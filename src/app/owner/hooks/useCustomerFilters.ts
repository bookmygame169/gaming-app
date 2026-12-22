import { useState } from "react";

/** The Customers tab's search and filters, kept while the owner visits other tabs. */
export function useCustomerFilters() {
  const [customerSearch, setCustomerSearch] = useState("");
  const [hasSubscription, setHasSubscription] = useState(false);
  const [hasMembership, setHasMembership] = useState(false);
  const [customerSortBy, setCustomerSortBy] = useState<"name" | "sessions" | "totalSpent" | "lastVisit">("lastVisit");
  const [customerSortOrder, setCustomerSortOrder] = useState<"asc" | "desc">("desc");

  return {
    customerSearch, setCustomerSearch,
    hasSubscription, setHasSubscription,
    hasMembership, setHasMembership,
    customerSortBy, setCustomerSortBy,
    customerSortOrder, setCustomerSortOrder,
  };
}
