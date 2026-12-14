/**
 * How shop items look on the kiosk when the café has no photos: an icon
 * picked from the item's name, and time packs read as hours and price.
 */

export type ItemArt =
  | "coffee"
  | "energy"
  | "soda"
  | "water"
  | "noodles"
  | "sandwich"
  | "pizza"
  | "fries"
  | "chips"
  | "sweet"
  | "icecream"
  | "bakery"
  | "food";

const RULES: [RegExp, ItemArt][] = [
  [/coffee|tea|chai|latte|cappuccino|espresso/, "coffee"],
  [/red ?bull|monster|energy|sting/, "energy"],
  [/water|bisleri|aquafina/, "water"],
  [/coke|cola|pepsi|sprite|fanta|thums|limca|soda|juice|drink|shake|lassi|mojito/, "soda"],
  [/maggi|noodle|ramen|soup|pasta/, "noodles"],
  [/sandwich|burger|wrap|roll|sub\b|frankie/, "sandwich"],
  [/pizza/, "pizza"],
  [/fries|nugget|momo|samosa|pakora/, "fries"],
  [/lays|chips|kurkure|doritos|nachos|popcorn|bingo/, "chips"],
  [/kit ?kat|dairy milk|chocolate|candy|snickers|munch|5 ?star|cookie|biscuit|oreo/, "sweet"],
  [/ice ?cream|kulfi|cone|sundae/, "icecream"],
  [/puff|croissant|muffin|cake|brownie|pastry/, "bakery"],
];

export function itemArt(name: string, category: string): ItemArt {
  const text = name.toLowerCase();
  for (const [pattern, art] of RULES) if (pattern.test(text)) return art;
  const cat = category.toLowerCase();
  if (/drink|beverage/.test(cat)) return "soda";
  if (/snack/.test(cat)) return "chips";
  if (/dessert|sweet/.test(cat)) return "sweet";
  return "food";
}

export type TimePack = {
  label: string;
  price: string;
  /** "2" and "HOURS" from "2 hours"; null when the label is not a length of time. */
  amount: string | null;
  unit: string | null;
  bestValue: boolean;
  /** Rupees an hour, when the label is a length of time and the price a number. */
  perHour: number | null;
};

function hoursOf(label: string): number | null {
  const h = label.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/i);
  if (h) return Number(h[1]);
  const m = label.match(/(\d+)\s*(?:m|min|mins|minutes)\b/i);
  if (m) return Number(m[1]) / 60;
  return null;
}

function rupees(price: string): number | null {
  const digits = price.replace(/[^0-9.]/g, "");
  return digits ? Number(digits) : null;
}

/**
 * The café's time prices as cards. "Best value" goes to the one cheapest per
 * hour, and only when it is strictly cheaper than every other.
 */
export function timePacks(prices: { label: string; price: string }[]): TimePack[] {
  const rates = prices.map((row) => {
    const hours = hoursOf(row.label);
    const cost = rupees(row.price);
    return hours && cost !== null ? cost / hours : null;
  });
  const known = rates.filter((r): r is number => r !== null);
  const best = known.length >= 2 ? Math.min(...known) : null;
  const bestCount = best === null ? 0 : known.filter((r) => r === best).length;

  return prices.map((row, i) => {
    const match = row.label.match(/^\s*(\d+(?:\.\d+)?)\s*(.*)$/);
    return {
      label: row.label,
      price: row.price,
      amount: match ? match[1] : null,
      unit: match && match[2] ? match[2].trim().toUpperCase() : null,
      bestValue: best !== null && bestCount === 1 && rates[i] === best,
      perHour: rates[i] === null ? null : Math.round(rates[i] as number),
    };
  });
}
