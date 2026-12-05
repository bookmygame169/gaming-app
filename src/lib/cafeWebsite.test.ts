import { describe, expect, it } from "vitest";
import {
  cafeJsonLd,
  cafeShortUrl,
  indianPhone,
  isOpenNow,
  parseOpeningHours,
  schemaOpeningHours,
  whatsappLink,
} from "./cafeWebsite";

/** A moment in India time, as a Date. */
const ist = (iso: string) => new Date(`${iso}+05:30`);

describe("parseOpeningHours", () => {
  it("reads the format Café details saves", () => {
    expect(parseOpeningHours("Mon-Sun: 10:00 AM - 10:00 PM")).toEqual({ fromDay: 0, toDay: 6, opens: 600, closes: 1320 });
  });

  it("reads hours with no days as every day", () => {
    expect(parseOpeningHours("10 AM - 11 PM")).toEqual({ fromDay: 0, toDay: 6, opens: 600, closes: 1380 });
  });

  it("handles closing after midnight", () => {
    expect(parseOpeningHours("2:00 PM - 2:00 AM")?.closes).toBe(26 * 60);
  });

  it("gives up on anything else rather than guess", () => {
    expect(parseOpeningHours("Open daily, call to confirm")).toBeNull();
    expect(parseOpeningHours("")).toBeNull();
    expect(parseOpeningHours(null)).toBeNull();
  });
});

describe("isOpenNow", () => {
  const hours = parseOpeningHours("Mon-Sun: 10:00 AM - 10:00 PM");

  it("is open inside the hours and closed outside", () => {
    expect(isOpenNow(hours, ist("2026-12-05T10:00:00"))).toBe(true);
    expect(isOpenNow(hours, ist("2026-12-05T21:59:00"))).toBe(true);
    expect(isOpenNow(hours, ist("2026-12-05T22:00:00"))).toBe(false);
    expect(isOpenNow(hours, ist("2026-12-05T09:30:00"))).toBe(false);
  });

  it("counts after-midnight hours as the night before", () => {
    const late = parseOpeningHours("Fri-Sat: 2 PM - 2 AM");
    expect(isOpenNow(late, ist("2026-12-05T01:00:00"))).toBe(true); // Sat 1 AM, Fri night
    expect(isOpenNow(late, ist("2026-12-06T01:00:00"))).toBe(true); // Sun 1 AM, Sat night
    expect(isOpenNow(late, ist("2026-12-07T01:00:00"))).toBe(false); // Mon 1 AM, nothing Sun night
  });

  it("is unknown without hours", () => {
    expect(isOpenNow(null)).toBeNull();
  });
});

describe("schemaOpeningHours", () => {
  it("writes Google's format", () => {
    expect(schemaOpeningHours(parseOpeningHours("Mon-Sun: 10:00 AM - 10:00 PM"))).toBe("Mo-Su 10:00-22:00");
    expect(schemaOpeningHours(parseOpeningHours("Sat-Sat: 9 AM - 1 AM"))).toBe("Sa 09:00-01:00");
  });
});

describe("phone links", () => {
  it("accepts Indian mobiles in any common form", () => {
    expect(indianPhone("9315319103")).toBe("+919315319103");
    expect(indianPhone("+91 93153 19103")).toBe("+919315319103");
    expect(indianPhone("09315319103")).toBe("+919315319103");
    expect(indianPhone("12345")).toBeNull();
  });

  it("builds a WhatsApp chat with a first message", () => {
    expect(whatsappLink("+919315319103", "PlayTime")).toBe(
      "https://wa.me/919315319103?text=Hi%20PlayTime%2C%20I'd%20like%20to%20know%20about%20booking%20a%20seat."
    );
    expect(whatsappLink(null, "PlayTime")).toBeNull();
  });
});

describe("cafeShortUrl", () => {
  it("uses the slug at the top of the site", () => {
    expect(cafeShortUrl({ id: "x", slug: "playtime-gaming-cafe" })).toBe("https://www.bookmygame.co.in/playtime-gaming-cafe");
    expect(cafeShortUrl({ id: "abc", slug: null })).toBe("https://www.bookmygame.co.in/cafes/abc");
  });
});

describe("cafeJsonLd", () => {
  it("describes the café as a business with what is known", () => {
    const data = cafeJsonLd({
      id: "x",
      slug: "playtime-gaming-cafe",
      name: "PlayTime Gaming Cafe",
      address: "Devli road, Khanpur",
      city: "Delhi",
      phone: "9315319103",
      opening_hours: "Mon-Sun: 10:00 AM - 10:00 PM",
      rating: { average: 4.666, count: 12 },
    });
    expect(data).toMatchObject({
      "@type": "EntertainmentBusiness",
      url: "https://www.bookmygame.co.in/cafes/playtime-gaming-cafe",
      telephone: "+919315319103",
      openingHours: "Mo-Su 10:00-22:00",
      address: { addressLocality: "Delhi", addressCountry: "IN" },
      aggregateRating: { ratingValue: 4.7, reviewCount: 12 },
    });
  });

  it("leaves out what it does not know", () => {
    const data = cafeJsonLd({ id: "x", name: "Cafe", opening_hours: "ask us", rating: { average: 0, count: 0 } });
    expect(data).not.toHaveProperty("openingHours");
    expect(data).not.toHaveProperty("aggregateRating");
    expect(data).not.toHaveProperty("telephone");
  });
});
