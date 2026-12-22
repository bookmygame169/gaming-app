import { useState } from "react";
import { useAdminDashboard } from "../context/AdminDashboardContext";
import { adminApi, errorText, orAlert, updateCafe } from "../adminApi";
import { priceGroups, type StationType } from "../stationTypes";
import type { CafeRow, FormMessage } from "../types";
import { useAdminData } from "./useAdminData";

type PriceRow = { station_type: string | null } & Record<string, unknown>;
/** Station type → price column → what is typed in its box. */
type PriceForm = Record<string, Record<string, string>>;

/** All stations of a type share one price, so the first station of each type speaks for it. */
export function priceFormFrom(rows: PriceRow[]): PriceForm {
  const form: PriceForm = {};
  for (const row of rows) {
    const type = row.station_type;
    if (!type || form[type]) continue;
    const columns = priceGroups(type).flatMap((group) => group.fields.map((field) => field.column));
    form[type] = Object.fromEntries(columns.map((column) => [column, String(row[column] ?? "")]));
  }
  return form;
}

/** How many stations a café has and what they cost. */
export function useCafeStations(cafe: CafeRow) {
  const { setCafes, setError } = useAdminDashboard();
  const prices = useAdminData<PriceForm>({
    key: `station-pricing-${cafe.id}`,
    load: async () => priceFormFrom((await adminApi(`station-pricing?cafeId=${cafe.id}`, "GET")).pricing || []),
    empty: {},
    onError: () => setError("Failed to load station prices"),
  });
  const [savingCount, setSavingCount] = useState(false);
  const [savingPrices, setSavingPrices] = useState(false);
  const [message, setMessage] = useState<FormMessage>(null);

  return {
    prices: prices.data,
    loadingPrices: prices.loading,
    reloadPrices: prices.reload,
    setPrice: (type: string, column: string, value: string) =>
      prices.setData((form) => ({ ...form, [type]: { ...form[type], [column]: value } })),
    savingCount,
    savingPrices,
    message,

    changeCount: async (key: StationType["key"], change: number) => {
      setSavingCount(true);
      await orAlert("Failed to update station count", async () => {
        const count = Math.max(0, (cafe[key] || 0) + change);
        await updateCafe(cafe.id, { [key]: count });
        setCafes((rows) => rows.map((row) => (row.id === cafe.id ? { ...row, [key]: count } : row)));
      });
      setSavingCount(false);
    },

    savePrices: async (stationType: string, count: number) => {
      setSavingPrices(true);
      setMessage(null);
      try {
        const typed = prices.data[stationType] || {};
        const rates = priceGroups(stationType)
          .flatMap((group) => group.fields)
          .map(({ column }) => [column, typed[column]?.trim() ? Number(typed[column]) || 0 : null]);
        await adminApi("station-pricing", "POST", { cafeId: cafe.id, stationType, count, ...Object.fromEntries(rates) });
        setMessage({ type: "success", text: `Saved pricing for all ${count} ${stationType} station${count !== 1 ? "s" : ""}` });
      } catch (err) {
        setMessage({ type: "error", text: errorText(err, "Failed to save") });
      } finally {
        setSavingPrices(false);
      }
    },
  };
}
