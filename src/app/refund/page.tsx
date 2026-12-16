// src/app/refund/page.tsx
import Link from "next/link";

// The Arena palette, under the names this page already used.
const colors = {
  cyan: "#d8ff3c",
  red: "#ff5c2b",
  orange: "#facc15",
  textPrimary: "#f2f0ea",
  textSecondary: "rgba(242, 240, 234, 0.72)",
  textMuted: "rgba(242, 240, 234, 0.45)",
  border: "rgba(242, 240, 234, 0.12)",
  darkCard: "transparent",
  darkerCard: "rgba(242, 240, 234, 0.04)",
};

export const metadata = {
  title: "Refund Policy - BookMyGame",
  description: "Cancellation and refund policy for BookMyGame gaming cafe bookings",
};

export default function RefundPage() {
  return (
    <div className="min-h-screen bg-[#0b0b0c] font-display text-[#f2f0ea]">
      <div className="mx-auto max-w-[900px] px-4 pb-16 pt-4 sm:px-8 sm:pt-12">
        {/* Back to Home */}
        <Link
          href="/"
          className="inline-block border-[1.5px] border-[#f2f0ea]/25 px-4 py-2.5 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/70 transition-colors hover:border-[#f2f0ea] hover:text-[#f2f0ea]"
          >
          ← BACK TO HOME
        </Link>

        {/* Header */}
        <header className="mb-6 mt-6 flex flex-col gap-3 sm:mt-10">
          <h1 className="m-0 text-[22px] sm:text-[clamp(30px,6vw,80px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">
            Refund Policy
          </h1>
          <p className="m-0 font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/45 sm:text-xs">
            LAST UPDATED: December 11, 2024
          </p>
        </header>

        {/* Content */}
        <div>
          <Section title="1. Overview">
            <p>
              At BookMyGame, we understand that plans can change. This Refund Policy explains the
              cancellation and refund process for gaming café bookings made through our platform at{" "}
              <a href="https://www.bookmygame.co.in" style={{ color: colors.cyan }}>
                www.bookmygame.co.in
              </a>
              .
            </p>
            <p className="mt-3">
              Please read this policy carefully before making a booking, as refund eligibility
              depends on when you cancel.
            </p>
          </Section>

          <Section title="2. Cancellation Windows">
            <div className="grid gap-3 sm:gap-4 mt-3 sm:mt-4">
              {/* Partial Refund */}
              <div
                className="p-4 sm:p-5"
                style={{
                  background: "rgba(250, 204, 21, 0.06)",
                  border: "1px solid rgba(250, 204, 21, 0.45)",
                }}
              >
                <div className="flex items-center gap-2 sm:gap-3 mb-2">
                  <h3 className="text-base sm:text-lg font-semibold m-0" style={{ color: colors.orange }}>
                    Partial Refund (50%)
                  </h3>
                </div>
                <p className="mt-2" style={{ color: colors.textSecondary }}>
                  Cancel <strong>before</strong> your scheduled session
                </p>
                <p className="mt-1 text-xs sm:text-sm" style={{ color: colors.textMuted }}>
                  50% of booking amount refunded; 50% charged as cancellation fee
                </p>
              </div>

              {/* No Refund */}
              <div
                className="p-4 sm:p-5"
                style={{
                  background: "rgba(255, 92, 43, 0.06)",
                  border: "1px solid rgba(255, 92, 43, 0.45)",
                }}
              >
                <div className="flex items-center gap-2 sm:gap-3 mb-2">
                  <h3 className="text-base sm:text-lg font-semibold m-0" style={{ color: colors.red }}>
                    No Refund (0%)
                  </h3>
                </div>
                <p className="mt-2" style={{ color: colors.textSecondary }}>
                  <strong>No-show</strong> or cancellation after session start
                </p>
                <p className="mt-1 text-xs sm:text-sm" style={{ color: colors.textMuted }}>
                  Full amount forfeited; no refund provided
                </p>
              </div>
            </div>
          </Section>

          <Section title="3. How to Cancel a Booking">
            <h3 className="text-base sm:text-lg font-semibold mb-2 sm:mb-3" style={{ color: colors.textPrimary }}>
              3.1 Online Cancellation
            </h3>
            <p>You can cancel your booking through your account:</p>
            <ol className="list-decimal pl-5 sm:pl-6 mt-3 space-y-1.5 sm:space-y-2">
              <li>Log in to your BookMyGame account</li>
              <li>Go to "My Bookings" in your dashboard</li>
              <li>Find the booking you want to cancel</li>
              <li>Tap "Cancel" and confirm</li>
              <li>You'll receive an email confirming the cancellation</li>
            </ol>

            <h3 className="text-base sm:text-lg font-semibold mt-4 sm:mt-5 mb-2 sm:mb-3" style={{ color: colors.textPrimary }}>
              3.2 Customer Support Cancellation
            </h3>
            <p>If you're unable to cancel online, contact us immediately:</p>
            <ul className="list-disc pl-5 sm:pl-6 mt-3 space-y-1.5 sm:space-y-2">
              <li>
                Email:{" "}
                <a href="mailto:bookmygame169@gmail.com" style={{ color: colors.cyan }}>
                  bookmygame169@gmail.com
                </a>
              </li>
              <li>
                Phone:{" "}
                <a href="tel:+919315319103" style={{ color: colors.cyan }}>
                  +91 93153 19103
                </a>
              </li>
            </ul>
            <p className="mt-3 text-xs sm:text-sm" style={{ color: colors.textMuted }}>
              Include your booking ID and reason for cancellation in your request.
            </p>
          </Section>

          <Section title="4. Refund Processing">
            <h3 className="text-base sm:text-lg font-semibold mb-2 sm:mb-3" style={{ color: colors.textPrimary }}>
              4.1 Refund Method
            </h3>
            <p>
              The refund method depends on how you paid for the booking:
            </p>
            <ul className="list-disc pl-5 sm:pl-6 mt-3 space-y-1.5 sm:space-y-2">
              <li><strong>Paid directly to the café by UPI:</strong> the café issues the refund to the UPI account you paid from.</li>
              <li><strong>Paid at the café counter:</strong> the café handles the refund at the counter, or as wallet credit for that café if you prefer.</li>
              <li><strong>Paid from your BookMyGame wallet:</strong> the refund goes back to the wallet balance for the same café.</li>
            </ul>

            <h3 className="text-base sm:text-lg font-semibold mt-4 sm:mt-5 mb-2 sm:mb-3" style={{ color: colors.textPrimary }}>
              4.2 Refund Confirmation
            </h3>
            <p>
              You&apos;ll get an email when your booking is cancelled. If you&apos;re owed a refund and
              haven&apos;t received it within 3-5 business days, contact us with your booking ID and we&apos;ll
              follow it up with the café.
            </p>
            <p className="mt-3 p-3 sm:p-4" style={{ background: colors.darkerCard }}>
              <strong>Note:</strong> The actual time for the refund to appear in your account depends
              on your bank or payment provider's processing time.
            </p>
          </Section>

          <Section title="5. Special Circumstances">
            <h3 className="text-base sm:text-lg font-semibold mb-2 sm:mb-3" style={{ color: colors.textPrimary }}>
              5.1 Gaming Café Cancellations
            </h3>
            <p>
              If a gaming café cancels your booking or is unable to provide the booked service:
            </p>
            <ul className="list-disc pl-5 sm:pl-6 mt-3 space-y-1.5 sm:space-y-2">
              <li><strong>Full refund (100%)</strong> regardless of timing</li>
              <li>Refund processed within 3-5 business days</li>
              <li>We'll help you find an alternative café if needed</li>
            </ul>

            <h3 className="text-base sm:text-lg font-semibold mt-4 sm:mt-5 mb-2 sm:mb-3" style={{ color: colors.textPrimary }}>
              5.2 Technical Issues
            </h3>
            <p>
              If you experience technical issues at the café (equipment malfunction, internet outage):
            </p>
            <ul className="list-disc pl-5 sm:pl-6 mt-3 space-y-1.5 sm:space-y-2">
              <li>Report the issue to café staff immediately</li>
              <li>Contact BookMyGame support within 24 hours</li>
              <li>We&apos;ll investigate and help resolve any refund using the method described above.</li>
            </ul>

            <h3 className="text-base sm:text-lg font-semibold mt-4 sm:mt-5 mb-2 sm:mb-3" style={{ color: colors.textPrimary }}>
              5.3 Medical Emergencies
            </h3>
            <p>
              In case of genuine medical emergencies with valid documentation:
            </p>
            <ul className="list-disc pl-5 sm:pl-6 mt-3 space-y-1.5 sm:space-y-2">
              <li>Contact support within 48 hours with medical proof</li>
              <li>We may offer a full refund or reschedule option</li>
              <li>Each case is reviewed individually</li>
            </ul>

            <h3 className="text-base sm:text-lg font-semibold mt-4 sm:mt-5 mb-2 sm:mb-3" style={{ color: colors.textPrimary }}>
              5.4 Natural Disasters / Force Majeure
            </h3>
            <p>
              For cancellations due to natural disasters, severe weather, or other force majeure events:
            </p>
            <ul className="list-disc pl-5 sm:pl-6 mt-3 space-y-1.5 sm:space-y-2">
              <li>Full refund or free rescheduling option</li>
              <li>Applies to both user and café-initiated cancellations</li>
            </ul>
          </Section>

          <Section title="6. Rescheduling Policy">
            <h3 className="text-base sm:text-lg font-semibold mb-2 sm:mb-3" style={{ color: colors.textPrimary }}>
              6.1 Free Rescheduling
            </h3>
            <p>
              You can reschedule your booking <strong>once for free</strong> if done at least{" "}
              <strong>12 hours before</strong> your scheduled session.
            </p>

            <h3 className="text-base sm:text-lg font-semibold mt-4 sm:mt-5 mb-2 sm:mb-3" style={{ color: colors.textPrimary }}>
              6.2 How to Reschedule
            </h3>
            <ol className="list-decimal pl-5 sm:pl-6 mt-3 space-y-1.5 sm:space-y-2">
              <li>Contact us or the café with your booking ID and the new date/time you want</li>
              <li>Or cancel the booking in "My Bookings" and book the new slot yourself</li>
              <li>Subject to availability at the gaming café</li>
            </ol>
            <p className="mt-3 text-xs sm:text-sm" style={{ color: colors.textMuted }}>
              Multiple rescheduling attempts may be subject to cancellation fees.
            </p>
          </Section>

          <Section title="7. Non-Refundable Scenarios">
            <p>The following situations are <strong>not eligible for refunds</strong>:</p>
            <ul className="list-disc pl-5 sm:pl-6 mt-3 space-y-1.5 sm:space-y-2">
              <li>
                <strong>No-shows:</strong> Failing to show up for your booking without cancellation
              </li>
              <li>
                <strong>Late arrivals:</strong> Arriving significantly late (gaming time cannot be extended)
              </li>
              <li>
                <strong>Violations:</strong> Cancellations due to policy violations or inappropriate behavior
              </li>
              <li>
                <strong>Partial usage:</strong> Leaving early after your session has started
              </li>
              <li>
                <strong>Personal preferences:</strong> Dissatisfaction with game selection, café ambiance, etc.
              </li>
              <li>
                <strong>Special promotions:</strong> Some promotional bookings may have different refund terms
              </li>
            </ul>
          </Section>

          <Section title="8. Dispute Resolution">
            <p>
              If you disagree with a refund decision or have concerns:
            </p>
            <ol className="list-decimal pl-5 sm:pl-6 mt-3 space-y-1.5 sm:space-y-2">
              <li>
                Contact our support team at{" "}
                <a href="mailto:bookmygame169@gmail.com" style={{ color: colors.cyan }}>
                  bookmygame169@gmail.com
                </a>
              </li>
              <li>Provide your booking ID and detailed explanation</li>
              <li>We'll review your case within 2-3 business days</li>
              <li>Our decision will be communicated via email</li>
            </ol>
            <p className="mt-3">
              For unresolved disputes, refer to our{" "}
              <Link href="/terms" style={{ color: colors.cyan }}>
                Terms of Service
              </Link>{" "}
              for arbitration procedures.
            </p>
          </Section>

          <Section title="9. Payment Gateway Charges">
            <p>
              Please note that payment gateway processing fees (if any) are non-refundable. Only the
              booking amount is refunded according to the cancellation window.
            </p>
          </Section>

          <Section title="10. Policy Changes">
            <p>
              We may update this Refund Policy from time to time. Changes will be effective
              immediately upon posting. Bookings made before policy changes remain subject to the
              policy in effect at the time of booking.
            </p>
          </Section>

          <Section title="11. Contact Information">
            <p>For questions about refunds or cancellations, reach out to us:</p>
            <div className="mt-3 sm:mt-4 p-3 sm:p-4" style={{ background: colors.darkerCard }}>
              <p className="my-1">
                <strong>Email:</strong>{" "}
                <a href="mailto:bookmygame169@gmail.com" className="break-all" style={{ color: colors.cyan }}>
                  bookmygame169@gmail.com
                </a>
              </p>
              <p className="my-1">
                <strong>Phone:</strong>{" "}
                <a href="tel:+919315319103" style={{ color: colors.cyan }}>
                  +91 93153 19103
                </a>
              </p>
              <p className="my-1">
                <strong>Support Hours:</strong> Monday-Sunday, 10:00 AM - 10:00 PM IST
              </p>
            </div>
          </Section>

          <div
            className="mt-6 sm:mt-8 md:mt-10 p-4 sm:p-5"
            style={{
              background: "rgba(216, 255, 60, 0.06)",
              border: "1px solid rgba(216, 255, 60, 0.35)",
            }}
          >
            <p className="text-xs sm:text-sm m-0 mb-2" style={{ color: colors.textSecondary }}>
              <strong>Pro Tip:</strong> To avoid cancellation fees, we recommend:
            </p>
            <ul className="list-disc pl-5 sm:pl-6 mt-2 space-y-1 text-xs sm:text-sm" style={{ color: colors.textSecondary }}>
              <li>Book only when you're certain about your plans</li>
              <li>Cancel as early as possible if plans change</li>
              <li>Use the free rescheduling option if you need flexibility</li>
              <li>Set reminders for your gaming sessions</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  // Titles arrive as "3. How to Cancel"; the number becomes the lime marker.
  const match = title.match(/^(\d+)\.\s*(.*)$/);
  return (
    <section className="border-t border-[#f2f0ea]/10 py-7 sm:py-9">
      <div className="mb-4 flex items-baseline gap-4">
        {match && (
          <span className="font-mono text-sm font-semibold text-[#d8ff3c]">{match[1].padStart(2, "0")}</span>
        )}
        <h2 className="m-0 text-[14px] sm:text-[clamp(18px,2.6vw,30px)] font-black uppercase leading-none tracking-[-0.02em] text-[#f2f0ea]">
          {match ? match[2] : title}
        </h2>
      </div>
      <div className="text-[14px] leading-relaxed sm:text-base" style={{ color: colors.textSecondary }}>
        {children}
      </div>
    </section>
  );
}
