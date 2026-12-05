// src/app/cafes/[id]/page.tsx

import { supabase } from "@/lib/supabaseClient";
import { loadCafeGames } from "@/lib/gamePricing";
import dynamicImport from "next/dynamic";
import Link from "next/link";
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
  const cheapestPlan = plans[0] ?? null;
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

  return (
    <main className="min-h-screen bg-[#0b0b0c] font-display text-[#f2f0ea]">
      {/* Read by Google to show the café as a business: address, hours, rating. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <div className="flex items-center gap-3.5 border-b border-[#f2f0ea]/[0.12] px-5 py-[22px] font-mono text-xs tracking-[0.18em] text-[#f2f0ea]/40 sm:px-8 lg:px-12">
        <Link href="/" className="transition-colors hover:text-[#d8ff3c]">
          ← CAFES
        </Link>
        <span>/</span>
        <span className="truncate text-[#f2f0ea]">{cafe.name?.toUpperCase()}</span>
      </div>

      {cafe.offers && (
        <div className="flex items-start gap-3 border-b border-[#ff5c2b]/30 bg-[#ff5c2b]/[0.08] px-5 py-4 sm:px-8 lg:px-12">
          <span className="shrink-0 bg-[#ff5c2b] px-2 py-1 font-mono text-[10px] font-semibold tracking-[0.16em] text-[#0b0b0c]">
            OFFER
          </span>
          <p className="m-0 text-[14px] font-semibold leading-relaxed text-[#f2f0ea]/90">{cafe.offers}</p>
        </div>
      )}

      <section className="grid border-b border-[#f2f0ea]/[0.12] lg:grid-cols-[1.4fr_0.6fr]">
        <div className="border-[#f2f0ea]/[0.12] px-5 py-10 sm:px-8 lg:border-r lg:p-12">
          <div
            className="flex flex-wrap items-center gap-3 font-mono text-xs tracking-[0.26em]"
            style={{ color: openNow === false ? "#ff5c2b" : "#d8ff3c" }}
          >
            <span className="h-2 w-2" style={{ background: openNow === false ? "#ff5c2b" : "#d8ff3c" }} />
            {openNow === true ? "OPEN NOW" : openNow === false ? "CLOSED NOW" : null}
            {openNow !== null && cafe.opening_hours ? <span className="text-[#f2f0ea]/40">·</span> : null}
            <span className={openNow !== null ? "text-[#f2f0ea]/55" : undefined}>
              {cafe.opening_hours ? String(cafe.opening_hours).toUpperCase() : openNow === null ? "OPEN TODAY" : ""}
            </span>
          </div>

          <h1 className="mt-5 text-[clamp(30px,5.4vw,74px)] font-black uppercase leading-[0.92] tracking-[-0.04em]">
            {cafe.name}
          </h1>

          <div className="mt-4 font-mono text-[13px] tracking-[0.14em] text-[#f2f0ea]/45">
            {[cafe.address, totalSeats > 0 ? `${totalSeats} STATIONS` : null]
              .filter(Boolean)
              .join(" · ")
              .toUpperCase()}
          </div>

          {cafe.description && (
            <p className="mt-5 line-clamp-4 max-w-[600px] font-mono text-[13px] leading-[1.7] text-[#f2f0ea]/50 sm:line-clamp-none sm:text-[15px] sm:leading-[1.8]">
              {cafe.description}
            </p>
          )}

          {availableConsoles.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2.5">
              {availableConsoles.map((entry) => (
                <span
                  key={entry.key}
                  className="whitespace-nowrap border border-[#f2f0ea]/[0.14] px-3.5 py-[9px] font-mono text-[11px] tracking-[0.12em] text-[#f2f0ea]/60"
                >
                  {entry.count} {entry.label}
                </span>
              ))}
            </div>
          )}

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href={bookHref}
              className="bg-[#d8ff3c] px-9 py-[19px] font-display text-[15px] font-black tracking-[0.12em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
            >
              BOOK A SEAT →
            </Link>
            {phone && (
              <a
                href={`tel:${phone}`}
                className="border border-[#f2f0ea]/20 px-[30px] py-[19px] font-mono text-[13px] font-semibold tracking-[0.18em] text-[#f2f0ea]/70 transition-colors hover:border-[#f2f0ea] hover:text-[#f2f0ea]"
              >
                CALL
              </a>
            )}
            {whatsapp && (
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="border border-[#25d366]/40 px-[30px] py-[19px] font-mono text-[13px] font-semibold tracking-[0.18em] text-[#25d366] transition-colors hover:border-[#25d366] hover:bg-[#25d366]/10"
              >
                WHATSAPP
              </a>
            )}
            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="border border-[#f2f0ea]/20 px-[30px] py-[19px] font-mono text-[13px] font-semibold tracking-[0.18em] text-[#f2f0ea]/70 transition-colors hover:border-[#f2f0ea] hover:text-[#f2f0ea]"
              >
                GET DIRECTIONS
              </a>
            )}
            {instagram && (
              <a
                href={instagram.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 border border-[#f2f0ea]/20 px-[30px] py-[19px] font-mono text-[13px] font-semibold tracking-[0.18em] text-[#f2f0ea]/70 transition-colors hover:border-[#ff5c2b] hover:text-[#ff5c2b]"
              >
                <InstagramIcon />
                {instagram.handle ? `@${instagram.handle.toUpperCase()}` : "INSTAGRAM"}
              </a>
            )}
          </div>
        </div>

        <div className="flex flex-col">
          {rates.length > 0 ? (
            rates.map((rate) => (
              <div
                key={rate.label}
                className="flex flex-1 items-center justify-between gap-4 border-b border-[#f2f0ea]/10 px-6 py-[22px] sm:px-8"
              >
                <div className="min-w-0">
                  <div className="whitespace-nowrap text-base font-extrabold">{rate.label}</div>
                  <div className="mt-1 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/40">
                    {rate.count} AVAILABLE
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="whitespace-nowrap text-2xl font-black tracking-[-0.02em]">
                    ₹{rate.price}
                  </div>
                  <div className="font-mono text-[10px] tracking-[0.14em] text-[#f2f0ea]/35">
                    PER HOUR
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="flex flex-1 items-center justify-between gap-4 border-b border-[#f2f0ea]/10 px-6 py-[22px] sm:px-8">
              <div className="text-base font-extrabold">FROM</div>
              <div className="text-right">
                <div className="text-2xl font-black tracking-[-0.02em]">
                  ₹{cafe.hourly_price ?? 0}
                </div>
                <div className="font-mono text-[10px] tracking-[0.14em] text-[#f2f0ea]/35">
                  PER HOUR
                </div>
              </div>
            </div>
          )}

          {gameRates.map((game) => (
            <div
              key={game.id}
              className="flex flex-1 items-center justify-between gap-4 border-b border-[#f2f0ea]/10 bg-[#ff5c2b]/[0.05] px-6 py-[22px] sm:px-8"
            >
              <div className="min-w-0">
                <div className="whitespace-nowrap text-base font-extrabold">{game.name.toUpperCase()}</div>
                <div className="mt-1 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/40">
                  ON {game.consoleLabel} · ₹{game.halfHourPrice} / 30 MIN
                  {game.perPlayer ? " · PER PLAYER" : ""}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="whitespace-nowrap text-2xl font-black tracking-[-0.02em] text-[#ff5c2b]">
                  ₹{game.hourPrice}
                </div>
                <div className="font-mono text-[10px] tracking-[0.14em] text-[#f2f0ea]/35">
                  PER HOUR
                </div>
              </div>
            </div>
          ))}

          {plans.length > 0 && (
            <Link href="/membership" className="bg-[#d8ff3c]/[0.06] px-6 py-6 sm:px-8">
              <div className="font-mono text-[11px] tracking-[0.2em] text-[#d8ff3c]">
                THIS CAFÉ&apos;S MEMBERSHIP
              </div>
              <div className="mt-2.5 text-[19px] font-extrabold leading-[1.3]">
                {cheapestPlan?.is_unlimited
                  ? "Unlimited play, one price"
                  : `Passes from ₹${Number(cheapestPlan?.price ?? 0).toLocaleString("en-IN")}`}
              </div>
              <div className="mt-2 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/45">
                SEE {plans.length} PLAN{plans.length === 1 ? "" : "S"} →
              </div>
            </Link>
          )}
        </div>
      </section>

      <section className="border-b border-[#f2f0ea]/[0.12] px-5 py-10 sm:px-8 lg:px-12">
        <div className="flex items-baseline gap-[18px]">
          <h2 className="m-0 text-[clamp(24px,3vw,32px)] font-black uppercase tracking-[-0.02em]">
            Free right now
          </h2>
          <span className="h-px flex-1 bg-[#f2f0ea]/[0.12]" />
        </div>
        <div className="mt-5">
          <LiveAvailability cafeId={cafe.id} />
        </div>
        <Link
          href={bookHref}
          className="mt-7 inline-block bg-[#d8ff3c] px-9 py-[19px] font-display text-[15px] font-black tracking-[0.12em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
        >
          BOOK A SEAT →
        </Link>
      </section>

      {(cafe.popular_games || gameRates.length > 0) && (
        <section className="border-b border-[#f2f0ea]/[0.12] px-5 py-10 sm:px-8 lg:px-12">
          <SectionTitle>Games</SectionTitle>
          {cafe.popular_games && (
            <p className="mt-5 max-w-[70ch] text-[15px] leading-[1.8] text-[#f2f0ea]/70">{cafe.popular_games}</p>
          )}
          {gameRates.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2.5">
              {gameRates.map((game) => (
                <span key={game.id} className="border border-[#ff5c2b]/40 px-3.5 py-[9px] font-mono text-[11px] tracking-[0.12em] text-[#ff5c2b]">
                  {game.name.toUpperCase()} · {game.consoleLabel} · ₹{game.hourPrice}/HR
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {plans.length > 0 && (
        <section className="border-b border-[#f2f0ea]/[0.12] px-5 py-10 sm:px-8 lg:px-12">
          <SectionTitle>Memberships</SectionTitle>
          <div className="mt-6 grid gap-px border border-[#f2f0ea]/10 bg-[#f2f0ea]/10 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <div key={plan.id} className="flex flex-col gap-2 bg-[#0b0b0c] p-5">
                <div className="text-[17px] font-extrabold leading-tight">{plan.name}</div>
                <div className="font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/45">
                  {[
                    plan.is_unlimited ? "UNLIMITED PLAY" : plan.hours ? `${plan.hours} HOURS` : null,
                    plan.console_type ? String(plan.console_type).toUpperCase() : null,
                    plan.validity_days ? `${plan.validity_days} DAYS` : null,
                  ].filter(Boolean).join(" · ")}
                </div>
                {plan.description && (
                  <p className="m-0 text-[13px] leading-relaxed text-[#f2f0ea]/55">{plan.description}</p>
                )}
                <div className="mt-auto pt-2 text-2xl font-black tracking-[-0.02em] text-[#d8ff3c]">
                  ₹{Number(plan.price ?? 0).toLocaleString("en-IN")}
                </div>
              </div>
            ))}
          </div>
          <Link href="/membership" className="mt-5 inline-block font-mono text-xs tracking-[0.2em] text-[#d8ff3c] hover:underline">
            BUY A PASS →
          </Link>
        </section>
      )}

      {tournaments.length > 0 && (
        <section className="border-b border-[#f2f0ea]/[0.12] px-5 py-10 sm:px-8 lg:px-12">
          <SectionTitle>Tournaments</SectionTitle>
          <div className="mt-6 flex flex-col border-t border-[#f2f0ea]/10">
            {tournaments.map((t) => (
              <Link
                key={t.id}
                href={`/tournaments/${t.id}`}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f2f0ea]/10 py-4 transition-colors hover:text-[#d8ff3c]"
              >
                <div>
                  <div className="text-[17px] font-extrabold">{t.name}</div>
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
        </section>
      )}

      <section className="border-b border-[#f2f0ea]/[0.12] px-5 py-10 sm:px-8 lg:px-12">
        <CafeDetailsAccordion
          // Hours, games and offers have their own sections above now.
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
      </section>

      <section className="border-b border-[#f2f0ea]/[0.12] px-5 py-10 sm:px-8 lg:px-12">
        <div className="flex items-baseline gap-[18px] pb-6">
          <h2 className="m-0 text-[clamp(24px,3vw,32px)] font-black uppercase tracking-[-0.02em]">
            What people say
          </h2>
          <span className="h-px flex-1 bg-[#f2f0ea]/[0.12]" />
        </div>
        <CafeReviews cafeId={cafe.id} />
      </section>

      {galleryImages.length > 0 && (
        <section className="border-b border-[#f2f0ea]/[0.12] px-5 py-10 sm:px-8 lg:px-12">
          <div className="flex items-baseline gap-[18px] pb-6">
            <h2 className="m-0 text-[clamp(24px,3vw,32px)] font-black uppercase tracking-[-0.02em]">
              The place
            </h2>
            <span className="h-px flex-1 bg-[#f2f0ea]/[0.12]" />
          </div>
          <CafeGallery images={galleryImages} />
        </section>
      )}

      <section className="grid border-b border-[#f2f0ea]/[0.12] lg:grid-cols-2">
        <div className="px-5 py-10 sm:px-8 lg:border-r lg:border-[#f2f0ea]/[0.12] lg:px-12">
          <SectionTitle>Visit us</SectionTitle>
          <dl className="mt-6 grid gap-5">
            {cafe.address && (
              <div>
                <dt className="font-mono text-[11px] tracking-[0.2em] text-[#f2f0ea]/40">ADDRESS</dt>
                <dd className="m-0 mt-1.5 max-w-[46ch] text-lg font-extrabold leading-[1.4]">{cafe.address}</dd>
              </div>
            )}
            {cafe.opening_hours && (
              <div>
                <dt className="font-mono text-[11px] tracking-[0.2em] text-[#f2f0ea]/40">HOURS</dt>
                <dd className="m-0 mt-1.5 text-lg font-extrabold">
                  {cafe.opening_hours}
                  {openNow !== null && (
                    <span className="ml-3 font-mono text-[11px] tracking-[0.16em]" style={{ color: openNow ? "#d8ff3c" : "#ff5c2b" }}>
                      {openNow ? "OPEN NOW" : "CLOSED NOW"}
                    </span>
                  )}
                </dd>
              </div>
            )}
            {cafe.peak_hours && (
              <div>
                <dt className="font-mono text-[11px] tracking-[0.2em] text-[#f2f0ea]/40">BUSIEST</dt>
                <dd className="m-0 mt-1.5 text-[15px] text-[#f2f0ea]/70">{cafe.peak_hours}</dd>
              </div>
            )}
            {phone && (
              <div>
                <dt className="font-mono text-[11px] tracking-[0.2em] text-[#f2f0ea]/40">PHONE</dt>
                <dd className="m-0 mt-1.5 text-lg font-extrabold">
                  <a href={`tel:${phone}`} className="hover:text-[#d8ff3c]">
                    {phone.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2")}
                  </a>
                </dd>
              </div>
            )}
          </dl>
          <div className="mt-7 flex flex-wrap gap-3">
            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="border border-[#d8ff3c] px-7 py-4 font-mono text-xs font-semibold tracking-[0.2em] text-[#d8ff3c] transition-colors hover:bg-[#d8ff3c] hover:text-[#0b0b0c]"
              >
                GET DIRECTIONS
              </a>
            )}
            {whatsapp && (
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="border border-[#25d366]/40 px-7 py-4 font-mono text-xs font-semibold tracking-[0.2em] text-[#25d366] transition-colors hover:bg-[#25d366]/10"
              >
                WHATSAPP
              </a>
            )}
            {instagram && (
              <a
                href={instagram.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 border border-[#f2f0ea]/25 px-7 py-4 font-mono text-xs font-semibold tracking-[0.2em] text-[#f2f0ea]/80 transition-colors hover:border-[#ff5c2b] hover:text-[#ff5c2b]"
              >
                <InstagramIcon />
                INSTAGRAM
              </a>
            )}
          </div>
        </div>
        {mapEmbed && (
          <iframe
            title={`Map to ${cafe.name}`}
            src={mapEmbed}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="h-[320px] w-full border-0 grayscale-[0.4] invert-[0.9] hue-rotate-180 lg:h-full lg:min-h-[420px]"
          />
        )}
      </section>

      {/* On a phone the Book button scrolls away under the description and
          the price list. This keeps it one tap away, just above the tab bar. */}
      <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom,0px))] z-40 border-t border-[#f2f0ea]/[0.12] bg-[#0b0b0c]/95 px-4 py-2.5 backdrop-blur-[14px] md:hidden">
        <Link
          href={bookHref}
          className="block bg-[#d8ff3c] py-3.5 text-center font-display text-[14px] font-black tracking-[0.12em] text-[#0b0b0c]"
        >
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

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-[18px]">
      <h2 className="m-0 text-[clamp(24px,3vw,32px)] font-black uppercase tracking-[-0.02em]">{children}</h2>
      <span className="h-px flex-1 bg-[#f2f0ea]/[0.12]" />
    </div>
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
