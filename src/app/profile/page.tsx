// src/app/profile/page.tsx
"use client";

import { useEffect, useState, useMemo, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import useUser from "@/hooks/useUser";
import { supabase } from "@/lib/supabaseClient";
import AccountTabs from "@/components/AccountTabs";

type ProfileRow = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  date_of_birth: string | null;
};

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center bg-[#0b0b0c] font-mono text-xs tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/40">
          LOADING…
        </div>
      }
    >
      <ProfilePageContent />
    </Suspense>
  );
}

/**
 * Settings, in the BookMyGame Site design.
 *
 * The design's right-hand column is saved cards and an ADD METHOD button, and
 * its left one ends in notification toggles and a delete-account box. None of
 * those exist: payments are taken per booking, nothing here sends a
 * notification anybody can switch off, and there is no account deletion. So
 * the column carries what a customer on this screen actually needs — where
 * their number is used, and how to reach a human — and the account rows carry
 * the fields that genuinely save.
 *
 * The phone number is the one that matters. Wallet, points and passes are all
 * held against it rather than against the login, which is why the ?required=
 * flow drops people here and why the row says so out loud.
 */
function ProfilePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading } = useUser();

  const isPhoneRequired = searchParams.get("required") === "phone";
  const returnUrl = searchParams.get("returnUrl");

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [dob, setDob] = useState(""); // YYYY-MM-DD, as stored
  const [dobDisplay, setDobDisplay] = useState(""); // DD/MM/YYYY, as typed

  const [profileLoading, setProfileLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [bookingStats, setBookingStats] = useState({ total: 0, upcoming: 0 });
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  useEffect(() => {
    async function loadProfile() {
      if (!user) return;
      try {
        setProfileLoading(true);
        setSaveError(null);

        const { data, error } = await supabase
          .from("profiles")
          .select("first_name, last_name, phone, date_of_birth")
          .eq("id", user.id)
          .maybeSingle<ProfileRow>();

        if (error) console.error("Error loading profile:", error);

        if (data) {
          setFirstName(data.first_name ?? "");
          setLastName(data.last_name ?? "");
          setPhone(data.phone ?? "");
          setDob(data.date_of_birth ?? "");

          if (data.date_of_birth) {
            const [year, month, day] = data.date_of_birth.split("-");
            setDobDisplay(`${day}/${month}/${year}`);
          } else {
            setDobDisplay("");
          }
        }

        const todayStr = new Date().toISOString().slice(0, 10);

        const { data: bookings, error: bookingError } = await supabase
          .from("bookings")
          .select("id, booking_date, status")
          .eq("user_id", user.id);

        if (!bookingError && bookings) {
          setBookingStats({
            total: bookings.length,
            upcoming: bookings.filter(
              (b) =>
                (b.booking_date ?? "") >= todayStr &&
                (b.status || "").toLowerCase() !== "cancelled"
            ).length,
          });
        }
      } catch (err) {
        console.error("Unexpected error loading profile:", err);
      } finally {
        setProfileLoading(false);
      }
    }

    if (user) loadProfile();
  }, [user]);

  // Sent here to add a phone: open the form with a prompt once the profile has
  // loaded. Noticed while rendering when it becomes ready, rather than in an
  // effect, so the closed form is never drawn first.
  const phonePromptReady = isPhoneRequired && !profileLoading && !loading;
  const [phonePromptShown, setPhonePromptShown] = useState(false);
  if (phonePromptReady !== phonePromptShown) {
    setPhonePromptShown(phonePromptReady);
    if (phonePromptReady) {
      setIsEditing(true);
      setSaveError("Please enter your phone number to continue.");
    }
  }

  const displayName = useMemo(() => {
    if (firstName || lastName) return `${firstName} ${lastName}`.trim();
    return user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Gamer";
  }, [firstName, lastName, user]);

  const initials = useMemo(() => {
    if (firstName && lastName) return `${firstName[0]}${lastName[0]}`.toUpperCase();
    if (firstName) return firstName.slice(0, 2).toUpperCase();
    if (user?.email) return user.email.slice(0, 2).toUpperCase();
    return "GG";
  }, [firstName, lastName, user]);

  const memberSince = useMemo(() => {
    if (!user?.created_at) return null;
    return new Date(user.created_at)
      .toLocaleDateString("en-IN", { month: "short", year: "numeric" })
      .toUpperCase();
  }, [user]);

  function handleDateChange(value: string) {
    const digitsOnly = value.replace(/\D/g, "");

    let formatted = "";
    if (digitsOnly.length > 0) {
      formatted = digitsOnly.substring(0, 2);
      if (digitsOnly.length >= 3) formatted += "/" + digitsOnly.substring(2, 4);
      if (digitsOnly.length >= 5) formatted += "/" + digitsOnly.substring(4, 8);
    }

    setDobDisplay(formatted);

    if (digitsOnly.length === 8) {
      const day = digitsOnly.substring(0, 2);
      const month = digitsOnly.substring(2, 4);
      const year = digitsOnly.substring(4, 8);

      const dayNum = parseInt(day, 10);
      const monthNum = parseInt(month, 10);
      const yearNum = parseInt(year, 10);

      if (dayNum >= 1 && dayNum <= 31 && monthNum >= 1 && monthNum <= 12 && yearNum >= 1900 && yearNum <= 2100) {
        setDob(`${year}-${month}-${day}`);
      } else {
        setDob("");
      }
    } else {
      setDob("");
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;

    setSaving(true);
    setSaveMessage(null);
    setSaveError(null);

    const cleanPhone = phone.trim();
    if (isPhoneRequired && !cleanPhone) {
      setSaveError("Phone number is required to continue.");
      setSaving(false);
      return;
    }

    if (cleanPhone && cleanPhone.replace(/\D/g, "").length < 10) {
      setSaveError("Please enter a valid phone number.");
      setSaving(false);
      return;
    }

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      if (!accessToken) {
        setSaveError("Your session expired. Please sign in again.");
        return;
      }

      // Saved through the server rather than straight to Supabase: the cafés'
      // ISP blocks the direct call, and this is where the phone number that
      // loyalty and membership are matched on gets set.
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim(),
          dateOfBirth: dob || "",
        }),
      });

      const result = await res.json().catch(() => ({}));

      if (!res.ok) {
        setSaveError(result.error || "Could not save changes. Please try again.");
        return;
      }

      setSaveMessage("Saved.");
      setIsEditing(false);

      if (isPhoneRequired) {
        // Redirect back to where the user came from — only ever to a
        // same-site path, never to an attacker-supplied external URL. Must
        // start with exactly one "/": "//evil.com" and "/\evil.com" both
        // get normalized by browsers into a protocol-relative external URL.
        const decoded = returnUrl ? decodeURIComponent(returnUrl) : "/";
        const nextUrl = /^\/(?!\/|\\)/.test(decoded) ? decoded : "/";
        setTimeout(() => router.replace(nextUrl), 1200);
      }
    } catch (err) {
      console.error("Unexpected error saving profile:", err);
      setSaveError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
      setTimeout(() => setSaveMessage(null), 3000);
    }
  }

  async function handleLogout() {
    try {
      setLoggingOut(true);
      await supabase.auth.signOut();
      router.push("/");
    } catch (err) {
      console.error("Logout error:", err);
      router.push("/");
    } finally {
      setLoggingOut(false);
    }
  }

  if (loading || profileLoading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#0b0b0c] font-mono text-xs tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/40">
        LOADING…
      </div>
    );
  }

  const rows = [
    { k: "NAME", v: displayName || "Not set" },
    { k: "EMAIL", v: user?.email || "—" },
    { k: "PHONE", v: phone || "Not set" },
    { k: "DATE OF BIRTH", v: dobDisplay || "Not set" },
  ];

  const statsLine = [
    memberSince ? `MEMBER SINCE ${memberSince}` : null,
    `${bookingStats.total} BOOKING${bookingStats.total === 1 ? "" : "S"}`,
    bookingStats.upcoming > 0 ? `${bookingStats.upcoming} UPCOMING` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="min-h-screen bg-[#0b0b0c] pb-16 font-display text-[#f2f0ea]">
      <AccountTabs />

      <div className="px-4 sm:px-8 lg:px-12">
        {/* Who is signed in. */}
        <div className="flex flex-wrap items-end gap-x-6 gap-y-5 pb-2 pt-4 sm:pt-12">
          <span className="flex h-[72px] w-[72px] shrink-0 items-center justify-center bg-[#d8ff3c] text-[18px] font-black text-[#0b0b0c] sm:h-[88px] sm:w-[88px] sm:text-[34px]">
            {initials}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c] sm:text-xs">SETTINGS · {statsLine}</div>
            <h1 className="m-0 break-words text-[17px] sm:text-[clamp(26px,5.5vw,72px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">
              {displayName}
            </h1>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="w-full whitespace-nowrap border-[1.5px] border-[#ff5c2b]/60 px-4 sm:px-6 py-3.5 font-display text-[13px] font-black tracking-[0.1em] text-[#ff5c2b] transition-colors hover:bg-[#ff5c2b] hover:text-[#0b0b0c] disabled:opacity-50 sm:w-auto"
          >
            {loggingOut ? "SIGNING OUT…" : "SIGN OUT"}
          </button>
        </div>

        {saveError && (
          <div className="mt-6 sm:mt-8 border border-[#ff5c2b]/40 bg-[#ff5c2b]/[0.08] px-4 sm:px-6 py-4 text-sm font-semibold text-[#ff5c2b]">
            {saveError}
          </div>
        )}
        {saveMessage && (
          <div className="mt-6 sm:mt-8 border border-[#d8ff3c]/40 bg-[#d8ff3c]/[0.08] px-4 sm:px-6 py-4 text-sm font-semibold text-[#d8ff3c]">
            {saveMessage}
          </div>
        )}

        {/* 1. The account's own details. */}
        <Section number={1} title="Your details" hint={isEditing ? "EDITING" : undefined}>
          {!isEditing ? (
            <>
              <div className="grid grid-cols-[minmax(0,1fr)] border-l border-t border-[#f2f0ea]/10 sm:grid-cols-2">
                {rows.map((row) => {
                  const missing = row.v === "Not set";
                  const phoneMissing = row.k === "PHONE" && missing;
                  return (
                    <div
                      key={row.k}
                      className="min-w-0 border-b border-r border-[#f2f0ea]/10 px-5 py-4"
                      style={phoneMissing ? { background: "rgba(255,92,43,.08)" } : undefined}
                    >
                      <div className="font-mono text-[10px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/45">{row.k}</div>
                      <div
                        className="mt-1.5 truncate text-[14px] font-black sm:text-[20px]"
                        style={{ color: phoneMissing ? "#ff5c2b" : missing ? "rgba(242,240,234,.35)" : "#f2f0ea" }}
                      >
                        {phoneMissing ? "Not set — needed for wallet & points" : row.v}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-4">
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="bg-[#d8ff3c] px-5 sm:px-8 py-2.5 sm:py-4 font-display text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
                >
                  EDIT DETAILS
                </button>
                <p className="m-0 max-w-[60ch] text-[13.5px] leading-relaxed text-[#f2f0ea]/55">
                  Your phone number is what the cafés match on. Wallet, points and passes are held against it, not
                  against this login, so use the number you give at the counter.
                </p>
              </div>
            </>
          ) : (
            <form onSubmit={handleSaveProfile}>
              <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
                {[
                  { label: "FIRST NAME", value: firstName, onChange: setFirstName, placeholder: "Your first name", type: "text" },
                  { label: "LAST NAME", value: lastName, onChange: setLastName, placeholder: "Your last name", type: "text" },
                  { label: "PHONE", value: phone, onChange: setPhone, placeholder: "10-digit number", type: "tel" },
                  { label: "DATE OF BIRTH", value: dobDisplay, onChange: handleDateChange, placeholder: "DD/MM/YYYY", type: "text" },
                ].map((field) => (
                  <div key={field.label} className="flex flex-col gap-2">
                    <label htmlFor={field.label} className="font-mono text-[11px] tracking-[0.12em] sm:tracking-[0.16em] text-[#f2f0ea]/55">
                      {field.label}
                    </label>
                    <input
                      id={field.label}
                      type={field.type}
                      value={field.value}
                      onChange={(e) => field.onChange(e.target.value)}
                      placeholder={field.placeholder}
                      className="w-full border-[1.5px] border-[#f2f0ea]/[0.18] bg-transparent px-4 py-3.5 text-[17px] font-bold text-[#f2f0ea] outline-none transition-colors placeholder:font-normal placeholder:text-[#f2f0ea]/25 focus:border-[#d8ff3c]"
                    />
                  </div>
                ))}
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-[#d8ff3c] px-5 sm:px-8 py-2.5 sm:py-4 font-display text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110 disabled:opacity-50"
                >
                  {saving ? "SAVING…" : "SAVE CHANGES"}
                </button>
                {!isPhoneRequired && (
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="border-[1.5px] border-[#f2f0ea]/25 px-5 sm:px-8 py-2.5 sm:py-4 font-display text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#f2f0ea] transition-colors hover:border-[#f2f0ea]"
                  >
                    CANCEL
                  </button>
                )}
              </div>
            </form>
          )}
        </Section>

        {/* 2. Shortcuts to the rest of the account. */}
        <Section number={2} title="Your things">
          <div className="grid grid-cols-2 border-l border-t border-[#f2f0ea]/10 lg:grid-cols-4">
            {[
              { href: "/dashboard", label: "Bookings", note: "UPCOMING AND PAST" },
              { href: "/membership", label: "Passes", note: "HOURS LEFT ON EACH" },
              { href: "/wallet", label: "Wallet", note: "BALANCE PER CAFÉ" },
              { href: "/rewards", label: "Points", note: "WHAT THEY CLAIM" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group flex min-h-[110px] flex-col justify-between gap-3 border-b border-r border-[#f2f0ea]/10 p-3 sm:p-5 transition-colors hover:bg-[#d8ff3c]/[0.06]"
              >
                <span className="font-mono text-[10.5px] tracking-[0.14em] text-[#f2f0ea]/45">{item.note}</span>
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-[16px] font-black uppercase tracking-[-0.01em] sm:text-[26px]">{item.label}</span>
                  <span className="font-mono text-sm text-[#d8ff3c] transition-transform group-hover:translate-x-1">→</span>
                </span>
              </Link>
            ))}
          </div>
        </Section>

        {/* 3. Where to get help. */}
        <Section number={3} title="Help">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="font-mono text-[11px] tracking-[0.12em] sm:tracking-[0.16em] text-[#f2f0ea]/45">SUPPORT</div>
              <a
                href="mailto:bookmygame169@gmail.com"
                className="mt-1.5 block break-all text-[14px] font-black hover:text-[#d8ff3c] sm:text-[20px]"
              >
                bookmygame169@gmail.com
              </a>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { href: "/help", label: "HELP" },
                { href: "/privacy", label: "PRIVACY" },
                { href: "/terms", label: "TERMS" },
                { href: "/refund", label: "REFUNDS" },
              ].map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="border-[1.5px] border-[#f2f0ea]/20 px-4 py-3 font-display text-[12px] font-black tracking-[0.1em] text-[#f2f0ea]/80 transition-colors hover:border-[#f2f0ea] hover:text-[#f2f0ea]"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>
        </Section>
      </div>
    </div>
  );
}

function Section({
  number,
  title,
  hint,
  children,
}: {
  number: number;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-5 border-t border-[#f2f0ea]/10 pt-4 sm:mt-12 sm:pt-8">
      <div className="mb-3 sm:mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="font-mono text-sm font-semibold text-[#d8ff3c]">{String(number).padStart(2, "0")}</span>
        <h2 className="m-0 text-[14px] sm:text-[clamp(19px,3vw,34px)] font-black uppercase leading-none tracking-[-0.02em]">{title}</h2>
        {hint && <span className="ml-auto font-mono text-[10.5px] tracking-[0.12em] text-[#f2f0ea]/40">{hint}</span>}
      </div>
      {children}
    </section>
  );
}
