// src/app/cafes/[id]/page.tsx

import { supabase } from "@/lib/supabaseClient";
import { loadCafeGames } from "@/lib/gamePricing";
import dynamicImport from "next/dynamic";
import Link from "next/link";
import CafeHeroImage from "@/components/CafeHeroImage";
import type { Metadata } from "next";
import {
  cafeJsonLd,
  cafePageUrl,
  indianPhone,
  isOpenNow,
  parseOpeningHours,
  whatsappLink,
} from "@/lib/cafeWebsite";

// Lazy load heavy components
const CafeGallery = dynamicImport(() => import("@/components/CafeGallery"), {
  loading: () => (
    <div className="px-5 py-6 font-mono text-xs tracking-[0.2em] text-[#f2f0ea]/35">
      LOADING PHOTOS…
    </div>
  ),
});

const CafeDetailsAccordion = dynamicImport(() => import("@/components/CafeDetailsAccordion"), {
  loading: () => (
    <div className="px-5 py-6 font-mono text-xs tracking-[0.2em] text-[#f2f0ea]/35">
      LOADING DETAILS…
    </div>
  ),
});

const LiveAvailability = dynamicImport(() => import("@/components/LiveAvailability"), {
  loading: () => null,
});

const CafeReviews = dynamicImport(() => import("@/components/CafeReviews"), {
  loading: () => (
    <div className="px-5 py-6 font-mono text-xs tracking-[0.2em] text-[#f2f0ea]/35">
      LOADING REVIEWS…
    </div>
  ),
});

type CafePageProps = {
  params: Promise<{ id: string }>;
};

type CafeImageRow = {
  id: string;
  image_url: string;
  cafe_id: string;
};

type PricingRow = {
  console_type: string;
  quantity: number | null;
  duration_minutes: number | null;
  price: number | string | null;
};

/** The kinds of machine a café can hold, and what each is called on screen. */
const CONSOLE_CONFIG: {
  key:
    | "ps5_count"
    | "ps4_count"
    | "xbox_count"
    | "pc_count"
    | "pool_count"
    | "arcade_count"
    | "snooker_count"
    | "steering_wheel_count"
    | "racing_sim_count"
    | "vr_count";
  label: string;
  /** How this kind is named in console_pricing, where the rates live. */
  pricingKey: string;
}[] = [
  { key: "pc_count", label: "PC", pricingKey: "pc" },
  { key: "ps5_count", label: "PS5", pricingKey: "ps5" },
  { key: "ps4_count", label: "PS4", pricingKey: "ps4" },
  { key: "xbox_count", label: "XBOX", pricingKey: "xbox" },
  { key: "vr_count", label: "VR", pricingKey: "vr" },
  { key: "racing_sim_count", label: "RACING SIM", pricingKey: "racing_sim" },
  { key: "steering_wheel_count", label: "STEERING WHEEL", pricingKey: "steering_wheel" },
  { key: "pool_count", label: "POOL", pricingKey: "pool" },
  { key: "snooker_count", label: "SNOOKER", pricingKey: "snooker" },
  { key: "arcade_count", label: "ARCADE", pricingKey: "arcade" },
];

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * What Google and link previews (WhatsApp, Instagram) show for the café:
 * its own name and description, not BookMyGame's - this page is the café's
 * website.
 */
export async function generateMetadata({ params }: CafePageProps): Promise<Metadata> {
  const { id } = await params;
  const { data } = await supabase
    .from("cafes")
    .select("id, slug, name, city, address, description, cover_url, offers")
    .eq(UUID_RE.test(id) ? "id" : "slug", id)
    .maybeSingle();

  if (!data) return { title: "Café not found · BookMyGame" };

  const place = data.city || data.address || "";
  const title = `${data.name}${place ? ` · Gaming café in ${place}` : ""} · Book online`;
  const description = (
    data.description ||
    `${data.name} is a gaming café${place ? ` in ${place}` : ""}. See prices, free seats right now, and book online.`
  ).slice(0, 300);
  const url = cafePageUrl(data);

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: data.name,
      description,
      url,
      siteName: "BookMyGame",
      type: "website",
      ...(data.cover_url ? { images: [{ url: data.cover_url }] } : {}),
    },
    twitter: { card: data.cover_url ? "summary_large_image" : "summary", title: data.name, description },
  };
}
export const revalidate = 0;

/**
 * One café, in the BookMyGame Site design.
 *
 * The design's venue screen puts a rate rail down the right-hand side, one row
 * per kind of machine. Those rows are read from console_pricing rather than
 * from the café's single hourly_price, because that is where the real per-hour
 * numbers live and they differ by machine — a PS5 hour is not a PC hour.
 *
 * Two things in the design are missing here on purpose. There is no distance,
 * because no café has coordinates stored, and the seat map with time slots
 * belongs to the booking screen, which is where BOOK A SEAT leads.
 */
export default async function CafePage({ params }: CafePageProps) {
  const { id } = await params;

  if (!id) return <NotFound message="The URL did not contain a valid café id." />;

  const isUUID = UUID_RE.test(id);

  const { data: cafeRows, error: cafeError } = await supabase
    .from("cafes")
    .select(
      `
      id,
      name,
      slug,
      address,
      city,
      phone,
      description,
      hourly_price,
      google_maps_url,
      instagram_url,
      instagram_handle,
      cover_url,
      ps5_count,
      ps4_count,
      xbox_count,
      pc_count,
      pool_count,
      arcade_count,
      snooker_count,
      steering_wheel_count,
      racing_sim_count,
      vr_count,
      opening_hours,
      peak_hours,
      popular_games,
      offers,
      monitor_details,
      processor_details,
      gpu_details,
      ram_details,
      accessories_details,
      show_tech_specs
    `
    )
    .eq(isUUID ? "id" : "slug", id)
    .limit(1);

  const cafe = cafeRows?.[0] ?? null;

  if (!cafe || cafeError) {
    return <NotFound message="This café doesn't exist anymore or could not be loaded." />;
  }

  const todayIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

  const [
    { data: galleryRows },
    { data: pricingRows },
    { data: planRows },
    games,
    { data: ratingRows },
    { data: tournamentRows },
  ] = await Promise.all([
    supabase.from("cafe_images").select("id, image_url, cafe_id").eq("cafe_id", cafe.id),
    supabase
      .from("console_pricing")
      .select("console_type, quantity, duration_minutes, price")
      .eq("cafe_id", cafe.id),
    supabase
      .from("membership_plans")
      .select("id, name, description, price, hours, validity_days, console_type, is_unlimited")
      .eq("cafe_id", cafe.id)
      .eq("is_active", true)
      .order("price", { ascending: true }),
    loadCafeGames(supabase, cafe.id),
    // For the star rating Google shows next to the café.
    supabase.from("cafe_reviews").select("rating").eq("cafe_id", cafe.id).eq("is_hidden", false).limit(1000),
    supabase
      .from("tournaments")
      .select("id, name, game, tournament_date, tournament_time, prize_amount, registration_fee, status")
      .eq("cafe_id", cafe.id)
      .gte("tournament_date", todayIst)
      .order("tournament_date", { ascending: true })
      .limit(6),
  ]);

  const galleryImages =
    (galleryRows as CafeImageRow[] | null)?.map((img) => ({
      id: img.id,
      url: img.image_url,
      alt: `${cafe.name} photo`,
    })) ?? [];

  const mapsUrl =
    cafe.google_maps_url ??
    (cafe.address
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cafe.address)}`
      : null);

  // The café's Instagram, as set in the owner's Settings. Only an
  // instagram.com address is linked: this is a link on a public page, and a
  // typo or a pasted URL from elsewhere should not send customers anywhere
  // else. The handle shown is the one saved, or else read off the address.
  const instagram = (() => {
    const raw = (cafe.instagram_url || "").trim();
    if (!raw) return null;
    try {
      const url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
      if (url.protocol !== "https:" || !/^(www\.)?instagram\.com$/i.test(url.hostname)) return null;
      const fromPath = url.pathname.split("/").filter(Boolean)[0] || "";
      const handle = (cafe.instagram_handle || fromPath).replace(/^@/, "").trim();
      return { href: url.toString(), handle };
    } catch {
      return null;
    }
  })();

  const availableConsoles = CONSOLE_CONFIG.map((entry) => ({
    ...entry,
    count: (cafe[entry.key as keyof typeof cafe] as number | null) ?? 0,
  })).filter((entry) => entry.count > 0);

  // One hour, one player: the number a customer compares cafés on. Anything
  // else on the price list is a variation of it and belongs on the booking
  // screen, where they are actually choosing.
  const hourlyByType = new Map<string, number>();
  for (const row of (pricingRows ?? []) as PricingRow[]) {
    if (Number(row.duration_minutes) !== 60) continue;
    if (row.quantity != null && Number(row.quantity) !== 1) continue;
    hourlyByType.set(String(row.console_type), Number(row.price) || 0);
  }

  const rates = availableConsoles
    .map((entry) => ({
      label: entry.label,
      count: entry.count,
      price: hourlyByType.get(entry.pricingKey) ?? null,
    }))
    .filter((rate) => rate.price !== null);

  // Games priced above their console, e.g. GTA 6 on PS5. Listed with the
  // console rates because they are a rate - a customer choosing between a
  // normal PS5 hour and a GTA 6 hour needs both in front of them. Only for a
  // machine the café actually has.
  const gameRates = games
    .map((game) => {
      const machine = availableConsoles.find((entry) => entry.pricingKey === game.consoleType);
      return machine ? { ...game, consoleLabel: machine.label } : null;
    })
    .filter((game): game is NonNullable<typeof game> => game !== null);

  const plans = planRows ?? [];
  const totalSeats = availableConsoles.reduce((sum, entry) => sum + entry.count, 0);
  const bookHref = `/cafes/${cafe.slug || cafe.id}/book`;

  const phone = indianPhone(cafe.phone);
  const whatsapp = whatsappLink(phone, cafe.name);
  const hours = parseOpeningHours(cafe.opening_hours);
  const openNow = isOpenNow(hours);

  const ratings = (ratingRows ?? []).map((row: { rating: number | string }) => Number(row.rating)).filter((n) => n >= 1);
  const rating = ratings.length
    ? { average: ratings.reduce((a, b) => a + b, 0) / ratings.length, count: ratings.length }
    : null;

  const tournaments = ((tournamentRows ?? []) as {
    id: string; name: string; game: string | null; tournament_date: string; tournament_time: string | null;
    prize_amount: number | null; registration_fee: number | null; status: string | null;
  }[]).filter((t) => !["cancelled", "completed"].includes((t.status || "").toLowerCase()));

  const allPrices = [...rates.map((r) => r.price as number), ...gameRates.map((g) => g.hourPrice)].filter((n) => n > 0);
  const priceRange = allPrices.length
    ? `₹${Math.min(...allPrices)}–₹${Math.max(...allPrices)} per hour`
    : null;

  const jsonLd = cafeJsonLd({
    id: cafe.id,
    slug: cafe.slug,
    name: cafe.name,
    description: cafe.description,
    address: cafe.address,
    city: cafe.city,
    phone: cafe.phone,
    cover_url: cafe.cover_url,
    opening_hours: cafe.opening_hours,
    instagram: instagram?.href ?? null,
    mapsUrl,
    priceRange,
    rating,
  });

  // A map the visitor can see without leaving the page. Google's plain embed
  // needs no key; it searches the café's name and address.
  const mapEmbed = cafe.address
    ? `https://www.google.com/maps?q=${encodeURIComponent(`${cafe.name}, ${cafe.address}`)}&output=embed`
    : null;

  const minPrice = allPrices.length ? Math.min(...rates.map((r) => r.price as number).filter((n) => n > 0), ...gameRates.map((g) => g.hourPrice)) : Number(cafe.hourly_price) || null;
  const hoursShort = hours
    ? `${clock(hours.opens)}–${clock(hours.closes)}`
    : null;
  const SENTENCE_NAMES: Record<string, string> = {
    XBOX: "Xbox", "RACING SIM": "racing sims", "STEERING WHEEL": "steering wheels",
    POOL: "pool", SNOOKER: "snooker", ARCADE: "arcade",
  };
  const machineNames = availableConsoles.map((entry) => SENTENCE_NAMES[entry.label] ?? entry.label);
  const machineList = machineNames.length > 1
    ? `${machineNames.slice(0, -1).join(", ")} and ${machineNames[machineNames.length - 1]}`
    : machineNames.join("");
  const heroSources = [...galleryImages.map((img) => img.url), ...(cafe.cover_url ? [cafe.cover_url] : [])];
  const bestPlanId = plans.length > 1 ? [...plans].sort((a, b) => Number(b.price) - Number(a.price))[0]?.id : null;

  return (
    <main id="top" className="min-h-screen bg-[#0b0b0c] font-display text-[#f2f0ea]">
      {/* Read by Google to show the café as a business: address, hours, rating. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />

      {/* The café's own header: its logo and name, its sections, Book. */}
      <header className="sticky top-[76px] z-30 2xl:top-[92px] border-b border-[#f2f0ea]/10 bg-[#0b0b0c]/[0.92] backdrop-blur-[14px]">
        <div className="mx-auto flex max-w-[1240px] items-center gap-4 px-4 py-3 sm:px-8">
          <a href="#top" className="flex min-w-0 items-center gap-3">
            {cafe.cover_url ? (
              <img src={cafe.cover_url} alt="" className="h-10 w-10 shrink-0 object-cover sm:h-11 sm:w-11" />
            ) : (
              <span className="h-10 w-10 shrink-0 bg-[#d8ff3c]" />
            )}
            <span className="truncate text-[15px] font-black uppercase tracking-[-0.01em] sm:text-lg">{cafe.name}</span>
          </a>
          <nav aria-label="Sections" className="hidden flex-1 justify-center gap-7 font-mono text-xs tracking-[0.16em] text-[#f2f0ea]/65 lg:flex">
            <a href="#prices" className="hover:text-[#d8ff3c]">PRICES</a>
            {(cafe.popular_games || cafe.description) && <a href="#about" className="hover:text-[#d8ff3c]">GAMES</a>}
            {plans.length > 0 && <a href="#passes" className="hover:text-[#d8ff3c]">PASSES</a>}
            <a href="#visit" className="hover:text-[#d8ff3c]">VISIT</a>
          </nav>
          <span className="flex-1 lg:hidden" />
          {phone && (
            <a href={`tel:${phone}`} aria-label={`Call ${cafe.name}`} className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#f2f0ea]/20 text-[#f2f0ea] sm:hidden">
              <PhoneIcon />
            </a>
          )}
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${cafe.name}`} className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#25d366]/50 text-[#25d366] sm:hidden">
              <ChatIcon />
            </a>
          )}
          <Link href={bookHref} className="hidden shrink-0 bg-[#d8ff3c] px-5 py-3.5 text-sm font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110 sm:block">
            BOOK A SEAT →
          </Link>
        </div>
      </header>

      {cafe.offers && (
        <div className="bg-[#ff5c2b] text-[#0b0b0c]">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-3.5 px-4 py-3 text-[15px] font-bold leading-snug sm:px-8">
            <span className="border-[1.5px] border-[#0b0b0c] px-2 py-0.5 font-mono text-[11px] tracking-[0.18em]">OFFER</span>
            <span>{cafe.offers}</span>
          </div>
        </div>
      )}

      {/* Hero */}
      <section className="mx-auto grid max-w-[1240px] items-center gap-12 px-4 pb-14 pt-10 sm:px-8 sm:pt-16 lg:grid-cols-[1fr_1fr] lg:gap-14 lg:pb-20">
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs tracking-[0.2em]">
            <span className="h-[9px] w-[9px]" style={{ background: openNow === false ? "#ff5c2b" : "#d8ff3c" }} />
            <span style={{ color: openNow === false ? "#ff5c2b" : "#d8ff3c" }}>
              {openNow === true ? "OPEN NOW" : openNow === false ? "CLOSED NOW" : "OPEN TODAY"}
            </span>
            {hours && (
              <span className="text-[#f2f0ea]/55">
                · {openNow === false ? `OPENS ${clock(hours.opens)}` : `UNTIL ${clock(hours.closes)}`}
              </span>
            )}
          </div>

          <h1 className="m-0 text-[clamp(44px,7vw,92px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">
            {cafe.name}
          </h1>

          <p className="m-0 max-w-[520px] text-[17px] leading-[1.55] text-[#f2f0ea]/72 sm:text-[19px]">
            {totalSeats > 0 ? `${totalSeats} stations` : "Gaming stations"}
            {machineList ? ` of ${machineList}` : ""}
            {cafe.address ? ` on ${cafe.address}` : ""}. Walk in, or book your seat online and it&apos;s held for you.
          </p>

          <div className="flex flex-wrap gap-3">
            <Link href={bookHref} className="bg-[#d8ff3c] px-8 py-5 text-base font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110">
              BOOK A SEAT →
            </Link>
            {whatsapp && (
              <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2.5 border-[1.5px] border-[#25d366] px-6 py-5 font-mono text-[13px] font-semibold tracking-[0.16em] text-[#25d366] transition-colors hover:bg-[#25d366]/10">
                <ChatIcon />
                WHATSAPP
              </a>
            )}
            {phone && (
              <a href={`tel:${phone}`} className="border-[1.5px] border-[#f2f0ea]/25 px-6 py-5 font-mono text-[13px] font-semibold tracking-[0.16em] text-[#f2f0ea] transition-colors hover:border-[#f2f0ea]">
                CALL
              </a>
            )}
          </div>

          <div className="flex flex-wrap gap-x-10 gap-y-4 border-t border-[#f2f0ea]/[0.12] pt-5">
            <Stat value={totalSeats > 0 ? String(totalSeats) : "—"} label="STATIONS" />
            <Stat value={minPrice ? `₹${minPrice}` : "—"} label="FROM / HOUR" />
            <Stat value={hoursShort ?? "—"} label={hours && hours.fromDay === 0 && hours.toDay === 6 ? "EVERY DAY" : "HOURS"} />
          </div>
        </div>

        <div className="relative">
          <div className="aspect-[4/3.4] overflow-hidden border border-[#f2f0ea]/10 bg-[#151517]">
            <CafeHeroImage sources={heroSources} name={cafe.name} containLast={Boolean(cafe.cover_url)} />
          </div>
          <div className="mt-4 w-full sm:absolute sm:-bottom-7 sm:-left-7 sm:mt-0 sm:w-[300px]">
            <LiveAvailability cafeId={cafe.id} variant="arena" />
          </div>
        </div>
      </section>

      {/* Prices */}
      <section id="prices" className="scroll-mt-[150px] border-t border-[#f2f0ea]/10">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-8 px-4 py-16 sm:px-8 sm:py-24">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h2 className="m-0 text-[clamp(32px,4.5vw,56px)] font-black uppercase tracking-[-0.03em]">Pick your machine</h2>
            <span className="font-mono text-xs tracking-[0.16em] text-[#f2f0ea]/55">PRICE PER HOUR, ONE PLAYER</span>
          </div>

          {rates.length > 0 ? (
            <div className="grid grid-cols-2 gap-px border border-[#f2f0ea]/10 bg-[#f2f0ea]/10 sm:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]">
              {rates.map((rate) => (
                <div key={rate.label} className="flex min-h-[150px] flex-col gap-3 bg-[#0b0b0c] p-4 sm:min-h-[220px] sm:gap-4 sm:p-6">
                  <div className="font-mono text-[10px] tracking-[0.16em] text-[#f2f0ea]/50 sm:text-[11px]">
                    {rate.count} STATION{rate.count === 1 ? "" : "S"}
                  </div>
                  <div className="text-xl font-black uppercase sm:text-[28px]">{rate.label}</div>
                  <div className="mt-auto flex items-baseline gap-1.5">
                    <span className="text-[30px] font-black tracking-[-0.03em] text-[#d8ff3c] sm:text-[44px]">₹{rate.price}</span>
                    <span className="font-mono text-[11px] text-[#f2f0ea]/50">/ HR</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="border border-[#f2f0ea]/10 p-6 text-2xl font-black">From ₹{cafe.hourly_price ?? 0} an hour</div>
          )}

          {gameRates.map((game) => (
            <div key={game.id} className="flex flex-wrap items-center gap-x-10 gap-y-4 border-[1.5px] border-[#ff5c2b] px-5 py-6 sm:px-7">
              <span className="bg-[#ff5c2b] px-2.5 py-1 font-mono text-[11px] font-semibold tracking-[0.18em] text-[#0b0b0c]">SPECIAL</span>
              <div className="min-w-[220px] flex-1">
                <div className="text-[22px] font-black sm:text-[26px]">{game.name} on {game.consoleLabel === "PS5" ? "PS5" : game.consoleLabel}</div>
                <div className="mt-1 text-[15px] text-[#f2f0ea]/65">
                  ₹{game.halfHourPrice} for 30 minutes{game.perPlayer ? " · price is per player" : ""}
                </div>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-[36px] font-black text-[#ff5c2b] sm:text-[44px]">₹{game.hourPrice}</span>
                <span className="font-mono text-xs text-[#f2f0ea]/50">/ HR</span>
              </div>
              <Link href={bookHref} className="bg-[#ff5c2b] px-5 py-4 text-sm font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110">
                BOOK {game.name.toUpperCase()} →
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* About and games */}
      {(cafe.popular_games || cafe.description) && (
        <section id="about" className="scroll-mt-[150px] border-y border-[#f2f0ea]/10 bg-[#111113]">
          <div className="mx-auto grid max-w-[1240px] items-start gap-10 px-4 py-16 sm:px-8 sm:py-24 lg:grid-cols-2 lg:gap-14">
            <div className="flex flex-col gap-4">
              <h2 className="m-0 text-[clamp(32px,4.5vw,56px)] font-black uppercase tracking-[-0.03em]">What you can play</h2>
              {cafe.popular_games && (
                <p className="m-0 text-[17px] leading-[1.65] text-[#f2f0ea]/75 sm:text-lg">{cafe.popular_games}</p>
              )}
              <p className="m-0 font-mono text-xs tracking-[0.12em] text-[#f2f0ea]/45">
                DON&apos;T SEE YOURS? {whatsapp ? "ASK ON WHATSAPP BEFORE YOU COME." : "ASK BEFORE YOU COME."}
              </p>
            </div>
            {cafe.description && (
              <div className="flex flex-col gap-3 border-t border-[#f2f0ea]/10 pt-8 lg:border-l lg:border-t-0 lg:pl-14 lg:pt-0">
                <div className="font-mono text-[11px] tracking-[0.2em] text-[#f2f0ea]/45">ABOUT {cafe.name?.toUpperCase()}</div>
                <p className="m-0 text-base leading-[1.75] text-[#f2f0ea]/65">{cafe.description}</p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Passes */}
      {plans.length > 0 && (
        <section id="passes" className="scroll-mt-[150px]">
          <div className="mx-auto flex max-w-[1240px] flex-col gap-8 px-4 py-16 sm:px-8 sm:py-24">
            <h2 className="m-0 text-[clamp(32px,4.5vw,56px)] font-black uppercase tracking-[-0.03em]">Play more, pay less</h2>
            <div className="grid gap-5 sm:grid-cols-[repeat(auto-fit,minmax(300px,1fr))]">
              {plans.map((plan) => {
                const best = plan.id === bestPlanId;
                const detail = [
                  plan.console_type ? String(plan.console_type).toUpperCase() : null,
                  plan.validity_days ? `${plan.validity_days} DAY${Number(plan.validity_days) === 1 ? "" : "S"}` : null,
                  best ? "BEST VALUE" : null,
                ].filter(Boolean).join(" · ");
                return (
                  <div
                    key={plan.id}
                    className={`flex flex-col gap-3 p-6 sm:p-8 ${best ? "bg-[#d8ff3c] text-[#0b0b0c]" : "border border-[#f2f0ea]/[0.14]"}`}
                  >
                    {detail && (
                      <div className={`font-mono text-[11px] tracking-[0.18em] ${best ? "" : "text-[#f2f0ea]/55"}`}>{detail}</div>
                    )}
                    <div className="text-[26px] font-black">{plan.name}</div>
                    <div className={`text-[15px] ${best ? "opacity-75" : "text-[#f2f0ea]/65"}`}>
                      {plan.description ||
                        (plan.is_unlimited
                          ? "Come as often as you like."
                          : plan.hours
                            ? `${plan.hours} hours of play.`
                            : "")}
                    </div>
                    <div className="mt-2 text-[44px] font-black tracking-[-0.03em]">
                      ₹{Number(plan.price ?? 0).toLocaleString("en-IN")}
                    </div>
                    <Link
                      href="/membership"
                      className={`py-4 text-center text-sm font-extrabold tracking-[0.1em] ${best ? "bg-[#0b0b0c] text-[#d8ff3c]" : "border-[1.5px] border-[#d8ff3c] text-[#d8ff3c]"}`}
                    >
                      GET THIS PASS
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {tournaments.length > 0 && (
        <section className="border-t border-[#f2f0ea]/10">
          <div className="mx-auto max-w-[1240px] px-4 py-16 sm:px-8 sm:py-20">
            <h2 className="m-0 text-[clamp(32px,4.5vw,56px)] font-black uppercase tracking-[-0.03em]">Tournaments</h2>
            <div className="mt-6 flex flex-col border-t border-[#f2f0ea]/10">
              {tournaments.map((t) => (
                <Link
                  key={t.id}
                  href={`/tournaments/${t.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f2f0ea]/10 py-5 transition-colors hover:text-[#d8ff3c]"
                >
                  <div>
                    <div className="text-lg font-extrabold">{t.name}</div>
                    <div className="mt-1 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/45">
                      {[t.game?.toUpperCase(), shortDate(t.tournament_date), t.tournament_time].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <div className="text-right font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/60">
                    {t.prize_amount ? `PRIZE ₹${Number(t.prize_amount).toLocaleString("en-IN")}` : ""}
                    {t.registration_fee ? ` · ENTRY ₹${t.registration_fee}` : ""}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {galleryImages.length > 0 && (
        <section className="border-t border-[#f2f0ea]/10">
          <div className="mx-auto flex max-w-[1240px] flex-col gap-8 px-4 py-16 sm:px-8 sm:py-20">
            <h2 className="m-0 text-[clamp(32px,4.5vw,56px)] font-black uppercase tracking-[-0.03em]">Inside {cafe.name}</h2>
            <CafeGallery images={galleryImages} />
          </div>
        </section>
      )}

      <section className="border-t border-[#f2f0ea]/10 bg-[#111113]">
        <div className="mx-auto max-w-[1240px] px-4 py-16 sm:px-8 sm:py-20">
          <h2 className="m-0 mb-6 text-[clamp(28px,3.5vw,40px)] font-black uppercase tracking-[-0.02em]">Played here?</h2>
          <CafeReviews cafeId={cafe.id} />
        </div>
      </section>

      {cafe.show_tech_specs !== false &&
        (cafe.monitor_details || cafe.processor_details || cafe.gpu_details || cafe.ram_details || cafe.accessories_details) && (
          <section className="border-t border-[#f2f0ea]/10">
            <div className="mx-auto max-w-[1240px] px-4 py-12 sm:px-8">
              <CafeDetailsAccordion
                opening_hours={null}
                peak_hours={null}
                popular_games={null}
                offers={null}
                monitor_details={cafe.monitor_details}
                processor_details={cafe.processor_details}
                gpu_details={cafe.gpu_details}
                ram_details={cafe.ram_details}
                accessories_details={cafe.accessories_details}
                show_tech_specs={cafe.show_tech_specs ?? true}
              />
            </div>
          </section>
        )}

      {/* Visit */}
      <section id="visit" className="scroll-mt-[150px] border-t border-[#f2f0ea]/10">
        <div className="mx-auto grid max-w-[1240px] lg:grid-cols-2">
          <div className="flex flex-col gap-7 px-4 py-16 sm:px-8 sm:py-24">
            <h2 className="m-0 text-[clamp(32px,4.5vw,56px)] font-black uppercase tracking-[-0.03em]">Come over</h2>
            <dl className="m-0 grid grid-cols-[96px_1fr] gap-x-5 gap-y-4 text-[17px] sm:grid-cols-[120px_1fr]">
              {cafe.address && (
                <>
                  <dt className="pt-1 font-mono text-[11px] tracking-[0.18em] text-[#f2f0ea]/50">ADDRESS</dt>
                  <dd className="m-0 font-extrabold">{cafe.address}{cafe.city ? `, ${cafe.city}` : ""}</dd>
                </>
              )}
              {cafe.opening_hours && (
                <>
                  <dt className="pt-1 font-mono text-[11px] tracking-[0.18em] text-[#f2f0ea]/50">HOURS</dt>
                  <dd className="m-0 font-extrabold">
                    {cafe.opening_hours}
                    {openNow !== null && (
                      <span className="ml-3 font-mono text-[11px] font-medium tracking-[0.16em]" style={{ color: openNow ? "#d8ff3c" : "#ff5c2b" }}>
                        {openNow ? "OPEN NOW" : "CLOSED NOW"}
                      </span>
                    )}
                  </dd>
                </>
              )}
              {cafe.peak_hours && (
                <>
                  <dt className="pt-1 font-mono text-[11px] tracking-[0.18em] text-[#f2f0ea]/50">BUSIEST</dt>
                  <dd className="m-0 text-[#f2f0ea]/70">{cafe.peak_hours}. Book ahead for those hours.</dd>
                </>
              )}
              {phone && (
                <>
                  <dt className="pt-1 font-mono text-[11px] tracking-[0.18em] text-[#f2f0ea]/50">PHONE</dt>
                  <dd className="m-0 font-extrabold">
                    <a href={`tel:${phone}`} className="text-[#f2f0ea] hover:text-[#d8ff3c]">
                      {phone.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2")}
                    </a>
                  </dd>
                </>
              )}
            </dl>
            <div className="flex flex-wrap gap-3">
              {mapsUrl && (
                <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="bg-[#d8ff3c] px-5 py-4 text-sm font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110">
                  GET DIRECTIONS
                </a>
              )}
              {whatsapp && (
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="border-[1.5px] border-[#25d366] px-5 py-4 font-mono text-xs font-semibold tracking-[0.16em] text-[#25d366] transition-colors hover:bg-[#25d366]/10">
                  WHATSAPP
                </a>
              )}
              {instagram && (
                <a href={instagram.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 border-[1.5px] border-[#f2f0ea]/25 px-5 py-4 font-mono text-xs font-semibold tracking-[0.16em] text-[#f2f0ea] transition-colors hover:border-[#ff5c2b] hover:text-[#ff5c2b]">
                  <InstagramIcon />
                  {instagram.handle ? `@${instagram.handle.toUpperCase()}` : "INSTAGRAM"}
                </a>
              )}
            </div>
          </div>
          {mapEmbed ? (
            <iframe
              title={`Map to ${cafe.name}`}
              src={mapEmbed}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="h-[320px] w-full border-0 grayscale-[0.4] invert-[0.9] hue-rotate-180 lg:h-full lg:min-h-[460px]"
            />
          ) : (
            <div className="min-h-[240px] bg-[#151517]" />
          )}
        </div>
      </section>

      <footer className="border-t border-[#f2f0ea]/10">
        <div className="mx-auto flex max-w-[1240px] flex-wrap justify-between gap-4 px-4 py-8 font-mono text-[11px] tracking-[0.16em] text-[#f2f0ea]/45 sm:px-8">
          <span>© {cafe.name?.toUpperCase()}{cafe.city ? ` · ${cafe.city.toUpperCase()}` : ""}</span>
          <span>
            BOOKINGS BY{" "}
            <Link href="/" className="text-[#f2f0ea]/70 hover:text-[#d8ff3c]">BOOKMYGAME</Link>
          </span>
        </div>
      </footer>

      {/* On a phone the Book button scrolls away; this keeps it one tap away,
          just above the tab bar. */}
      <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom,0px))] z-40 flex items-center gap-3 border-t border-[#f2f0ea]/[0.12] bg-[#0b0b0c]/95 px-4 py-2.5 backdrop-blur-[14px] md:hidden">
        {minPrice ? (
          <div className="flex-1">
            <div className="font-mono text-[10px] tracking-[0.14em] text-[#f2f0ea]/55">FROM</div>
            <div className="text-lg font-black leading-tight">₹{minPrice}/hr</div>
          </div>
        ) : (
          <span className="flex-1" />
        )}
        <Link href={bookHref} className="bg-[#d8ff3c] px-6 py-3.5 text-center text-[14px] font-black tracking-[0.12em] text-[#0b0b0c]">
          BOOK A SEAT →
        </Link>
      </div>
      <div className="h-[72px] md:hidden" />
    </main>
  );
}

function NotFound({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-[#0b0b0c] px-5 py-16 font-display text-[#f2f0ea] sm:px-8 lg:px-12">
      <div className="font-mono text-xs tracking-[0.28em] text-[#ff5c2b]">NOT FOUND</div>
      <h1 className="mt-5 text-[clamp(32px,5vw,56px)] font-black uppercase leading-[0.95] tracking-[-0.04em]">
        Café not found
      </h1>
      <p className="mt-5 max-w-[46ch] font-mono text-[13px] leading-[1.9] text-[#f2f0ea]/45">
        {message}
      </p>
      <Link
        href="/"
        className="mt-8 inline-block bg-[#d8ff3c] px-8 py-4 font-display text-[13px] font-black tracking-[0.14em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
      >
        BROWSE CAFÉS →
      </Link>
    </main>
  );
}

/** The Instagram glyph, drawn inline so the page needs no icon library for one mark. */
function InstagramIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** "2026-12-24" as "WED, 24 DEC". */
function shortDate(iso: string): string {
  const date = new Date(`${iso}T12:00:00+05:30`);
  if (Number.isNaN(date.getTime())) return iso;
  return date
    .toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" })
    .toUpperCase();
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <div className="whitespace-nowrap text-[22px] font-black leading-tight sm:text-[28px]">{value}</div>
      <div className="font-mono text-[10px] tracking-[0.16em] text-[#f2f0ea]/55 sm:text-[11px]">{label}</div>
    </div>
  );
}

/** Minutes after midnight as "10 AM", "10:30 PM". */
function clock(minutes: number): string {
  const m = minutes % (24 * 60);
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const h12 = h % 12 || 12;
  return `${h12}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}

function PhoneIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 11.5a8.4 8.4 0 0 1-12.6 7.3L3 21l2.2-5.2A8.4 8.4 0 1 1 21 11.5z" />
    </svg>
  );
}
