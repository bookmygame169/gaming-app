/**
 * Pricing for the kiosk shop. The server prices every cart itself from the
 * café's stock list; nothing the PC sends about prices is believed.
 */

export type CartRequest = { id: string; quantity: number }[];

export type StockRow = {
  id: string;
  name: string;
  category: string | null;
  price: number | string | null;
  stock_quantity: number | string | null;
  is_available: boolean | null;
  image_url?: string | null;
};

export type PricedLine = {
  inventory_item_id: string;
  name: string;
  quantity: number;
  unit_price: number;
};

export type ShopCoupon = {
  discount_type: string | null;
  discount_value: number | string | null;
  max_discount_amount: number | string | null;
};

/** Largest quantity of one item in one order: a typo, not a party. */
export const MAX_QUANTITY = 20;
export const MAX_LINES = 30;

function wholeNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

/** Rupees, rounded; anything odd is 0. */
export function rupees(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
}

/** Merges repeats, drops junk, and caps quantities. Null if nothing is left. */
export function normalizeCart(raw: unknown): Map<string, number> | null {
  if (!Array.isArray(raw)) return null;
  const cart = new Map<string, number>();
  for (const entry of raw.slice(0, MAX_LINES * 2)) {
    if (!entry || typeof entry !== "object") continue;
    const id = String((entry as Record<string, unknown>).id ?? "").trim();
    const quantity = wholeNumber((entry as Record<string, unknown>).quantity);
    if (!/^[0-9a-f-]{36}$/i.test(id) || quantity <= 0) continue;
    cart.set(id, Math.min(MAX_QUANTITY, (cart.get(id) ?? 0) + quantity));
  }
  if (cart.size === 0 || cart.size > MAX_LINES) return null;
  return cart;
}

export function isSellable(row: StockRow): boolean {
  return row.is_available !== false && wholeNumber(row.stock_quantity) > 0 && rupees(row.price) > 0;
}

/** Prices a cart from the stock list, or says what is wrong with it. */
export function priceCart(
  cart: Map<string, number>,
  stock: StockRow[]
): { lines: PricedLine[]; subtotal: number } | { error: string } {
  const byId = new Map(stock.map((row) => [row.id, row]));
  const lines: PricedLine[] = [];

  for (const [id, quantity] of cart) {
    const row = byId.get(id);
    if (!row || !isSellable(row)) {
      return { error: `${row?.name ?? "An item"} is no longer available.` };
    }
    const left = wholeNumber(row.stock_quantity);
    if (quantity > left) {
      return { error: `Only ${left} ${row.name} left.` };
    }
    lines.push({ inventory_item_id: id, name: row.name, quantity, unit_price: rupees(row.price) });
  }

  return { lines, subtotal: lines.reduce((sum, line) => sum + line.unit_price * line.quantity, 0) };
}

/** What a coupon takes off this subtotal. 0 for a coupon that only gives game time. */
export function couponDiscount(subtotal: number, coupon: ShopCoupon): number {
  const value = Number(coupon.discount_value) || 0;
  let discount = 0;
  if (coupon.discount_type === "percentage") {
    discount = Math.round((subtotal * Math.min(100, Math.max(0, value))) / 100);
    const cap = Number(coupon.max_discount_amount);
    if (Number.isFinite(cap) && cap > 0) discount = Math.min(discount, Math.round(cap));
  } else if (coupon.discount_type === "flat") {
    discount = Math.round(Math.max(0, value));
  }
  return Math.min(subtotal, Math.max(0, discount));
}

/**
 * The line totals with the discount taken off, shared by value. booking_orders
 * has no discount column, and its total_price is what the bill and the reports
 * add up, so the discount has to live in those totals. They always sum to
 * subtotal - discount; the rounding leftover goes on the biggest line.
 */
export function spreadDiscount(lines: PricedLine[], discount: number): number[] {
  const gross = lines.map((line) => line.unit_price * line.quantity);
  const subtotal = gross.reduce((a, b) => a + b, 0);
  if (discount <= 0 || subtotal <= 0) return gross;

  const off = gross.map((g) => Math.floor((g * Math.min(discount, subtotal)) / subtotal));
  let leftover = Math.min(discount, subtotal) - off.reduce((a, b) => a + b, 0);
  const order = gross.map((g, i) => i).sort((a, b) => gross[b] - gross[a]);
  for (const i of order) {
    if (leftover <= 0) break;
    const room = gross[i] - off[i];
    const take = Math.min(room, leftover);
    off[i] += take;
    leftover -= take;
  }
  return gross.map((g, i) => g - off[i]);
}

/** The dashboard stores categories as keys; customers read words. */
const CATEGORY_NAMES: Record<string, string> = {
  snacks: "Snacks",
  cold_drinks: "Cold drinks",
  hot_drinks: "Hot drinks",
  combo: "Combos",
};

export function shopCategoryName(category: string | null | undefined): string {
  const key = (category ?? "").trim();
  if (!key) return "Other";
  return CATEGORY_NAMES[key.toLowerCase()] ?? key;
}
