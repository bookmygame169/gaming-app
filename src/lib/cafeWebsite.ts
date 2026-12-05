/**
 * The café page as the café's own website: what Google reads about it, and
 * the small facts a visitor looks for first (open now? call? WhatsApp?).
 *
 * Everything here works from what the owner already typed in Café details -
 * free text included - and quietly leaves a fact out rather than guess it.
 */

export const SITE_URL = "https://www.bookmygame.co.in";

const DAY_CODES = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
const DAY_NAMES: Record<string, number> = {
  mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6,
};

export type ParsedHours = {
  /** 0 = Monday … 6 = Sunday, inclusive, may wrap (Fri–Mon). */
  fromDay: number;
  toDay: number;
  /** Minutes after midnight. `closes` may be past 24h for after-midnight closing. */
  opens: number;
  closes: number;
};

function toMinutes(hour: string, minute: string | undefined, meridiem: string): number {
  let h = Number(hour) % 12;
  if (meridiem.toUpperCase() === "PM") h += 12;
  return h * 60 + (Number(minute) || 0);
}

/**
 * Reads hours typed like "Mon-Sun: 10:00 AM - 10:00 PM" or "10 AM - 11 PM".
 * Null when the text is anything else, so nothing wrong is ever shown.
 */
export function parseOpeningHours(text: string | null | undefined): ParsedHours | null {
  if (!text) return null;
  const match = text.match(
    /^\s*(?:([A-Za-z]{3})[a-z]*\s*[-–to]+\s*([A-Za-z]{3})[a-z]*\s*:?\s*)?(\d{1,2})(?:[:.](\d{2}))?\s*(AM|PM)\s*[-–to]+\s*(\d{1,2})(?:[:.](\d{2}))?\s*(AM|PM)\s*$/i
  );
  if (!match) return null;

  const [, fromName, toName, oh, om, omer, ch, cm, cmer] = match;
  const fromDay = fromName ? DAY_NAMES[fromName.toLowerCase()] : 0;
  const toDay = toName ? DAY_NAMES[toName.toLowerCase()] : 6;
  if (fromDay === undefined || toDay === undefined) return null;

  const opens = toMinutes(oh, om, omer);
  let closes = toMinutes(ch, cm, cmer);
  if (closes <= opens) closes += 24 * 60; // e.g. 2 PM - 2 AM

  return { fromDay, toDay, opens, closes };
}

function dayIncluded(hours: ParsedHours, day: number): boolean {
  return hours.fromDay <= hours.toDay
    ? day >= hours.fromDay && day <= hours.toDay
    : day >= hours.fromDay || day <= hours.toDay;
}

/** Whether the café is open at `now`, in India time. Null when hours are unknown. */
export function isOpenNow(hours: ParsedHours | null, now: Date = new Date()): boolean | null {
  if (!hours) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const day = DAY_NAMES[get("weekday").toLowerCase().slice(0, 3)] ?? 0;
  const minute = Number(get("hour")) * 60 + Number(get("minute"));

  // Today's hours, or yesterday's running on past midnight.
  if (dayIncluded(hours, day) && minute >= hours.opens && minute < hours.closes) return true;
  const yesterday = (day + 6) % 7;
  return hours.closes > 24 * 60 && dayIncluded(hours, yesterday) && minute < hours.closes - 24 * 60;
}

function hhmm(minutes: number): string {
  const m = minutes % (24 * 60);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** schema.org openingHours, e.g. "Mo-Su 10:00-22:00". */
export function schemaOpeningHours(hours: ParsedHours | null): string | null {
  if (!hours) return null;
  const days = hours.fromDay === hours.toDay
    ? DAY_CODES[hours.fromDay]
    : `${DAY_CODES[hours.fromDay]}-${DAY_CODES[hours.toDay]}`;
  return `${days} ${hhmm(hours.opens)}-${hhmm(hours.closes)}`;
}

/** An Indian mobile as +91XXXXXXXXXX, or null if it does not look like one. */
export function indianPhone(raw: string | null | undefined): string | null {
  const digits = (raw || "").replace(/\D/g, "");
  const local = digits.length === 12 && digits.startsWith("91") ? digits.slice(2)
    : digits.length === 11 && digits.startsWith("0") ? digits.slice(1)
    : digits;
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : null;
}

export function whatsappLink(phone: string | null, cafeName: string): string | null {
  if (!phone) return null;
  const text = `Hi ${cafeName}, I'd like to know about booking a seat.`;
  return `https://wa.me/${phone.replace("+", "")}?text=${encodeURIComponent(text)}`;
}

export function cafePageUrl(cafe: { slug?: string | null; id: string }): string {
  return `${SITE_URL}/cafes/${cafe.slug || cafe.id}`;
}

/** The short address a café can print and put in its Instagram bio. */
export function cafeShortUrl(cafe: { slug?: string | null; id: string }): string {
  return cafe.slug ? `${SITE_URL}/${cafe.slug}` : cafePageUrl(cafe);
}

type JsonLdInput = {
  id: string;
  slug?: string | null;
  name: string;
  description?: string | null;
  address?: string | null;
  city?: string | null;
  phone?: string | null;
  cover_url?: string | null;
  opening_hours?: string | null;
  instagram?: string | null;
  mapsUrl?: string | null;
  priceRange?: string | null;
  rating?: { average: number; count: number } | null;
};

/** What Google reads to show the café as a business: address, hours, rating. */
export function cafeJsonLd(cafe: JsonLdInput): Record<string, unknown> {
  const hours = schemaOpeningHours(parseOpeningHours(cafe.opening_hours));
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "EntertainmentBusiness",
    name: cafe.name,
    url: cafePageUrl(cafe),
  };
  if (cafe.description) data.description = cafe.description;
  if (cafe.cover_url) data.image = cafe.cover_url;
  const phone = indianPhone(cafe.phone);
  if (phone) data.telephone = phone;
  if (cafe.address) {
    data.address = {
      "@type": "PostalAddress",
      streetAddress: cafe.address,
      ...(cafe.city ? { addressLocality: cafe.city } : {}),
      addressCountry: "IN",
    };
  }
  if (hours) data.openingHours = hours;
  if (cafe.mapsUrl) data.hasMap = cafe.mapsUrl;
  if (cafe.instagram) data.sameAs = [cafe.instagram];
  if (cafe.priceRange) data.priceRange = cafe.priceRange;
  if (cafe.rating && cafe.rating.count > 0) {
    data.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Math.round(cafe.rating.average * 10) / 10,
      reviewCount: cafe.rating.count,
      bestRating: 5,
      worstRating: 1,
    };
  }
  return data;
}
