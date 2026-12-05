import Link from "next/link";

type Props = {
  name: string;
  coverUrl?: string | null;
  /** +91… or null. */
  phone?: string | null;
  whatsapp?: string | null;
  /** Where the logo and name go: the top of the café page. */
  homeHref: string;
  /** Section links, shown on wide screens. */
  sections?: { href: string; label: string }[];
  /** The main button: Book on the café page, Back to the café on the booking page. */
  action?: { href: string; label: string; tone?: "primary" | "outline" };
};

/**
 * The café's own header on its website pages (the café page and its booking
 * page): its logo and name, its sections, one main button, and Call /
 * WhatsApp on a phone.
 *
 * Sticks just under the BookMyGame bar (52px on phones, 76px, 92px on very wide screens).
 */
export default function CafeSiteHeader({ name, coverUrl, phone, whatsapp, homeHref, sections = [], action }: Props) {
  return (
    <header className="sticky top-[52px] z-30 sm:top-[76px] border-b border-[#f2f0ea]/10 bg-[#0b0b0c]/[0.92] backdrop-blur-[14px] 2xl:top-[92px]">
      <div className="mx-auto flex max-w-[1240px] items-center gap-3 px-4 py-2 sm:gap-4 sm:px-8 sm:py-3">
        <Link href={homeHref} className="flex min-w-0 items-center gap-3">
          {coverUrl ? (
            <img src={coverUrl} alt="" className="h-8 w-8 shrink-0 object-cover sm:h-11 sm:w-11" />
          ) : (
            <span className="h-8 w-8 shrink-0 bg-[#d8ff3c] sm:h-10 sm:w-10" />
          )}
          <span className="truncate text-[14px] font-black uppercase tracking-[-0.01em] text-[#f2f0ea] sm:text-lg">{name}</span>
        </Link>

        {sections.length > 0 ? (
          <nav aria-label="Sections" className="hidden flex-1 justify-center gap-7 font-mono text-xs tracking-[0.12em] sm:tracking-[0.16em] text-[#f2f0ea]/65 lg:flex">
            {sections.map((section) => (
              <Link key={section.href} href={section.href} className="hover:text-[#d8ff3c]">
                {section.label}
              </Link>
            ))}
          </nav>
        ) : (
          <span className="hidden flex-1 lg:block" />
        )}
        <span className="flex-1 lg:hidden" />

        {phone && (
          <a
            href={`tel:${phone}`}
            aria-label={`Call ${name}`}
            className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#f2f0ea]/20 text-[#f2f0ea] sm:hidden"
          >
            <PhoneIcon />
          </a>
        )}
        {whatsapp && (
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`WhatsApp ${name}`}
            className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#25d366]/50 text-[#25d366] sm:hidden"
          >
            <ChatIcon />
          </a>
        )}
        {action && (
          <Link
            href={action.href}
            className={`hidden shrink-0 px-5 py-3.5 text-[13px] sm:text-sm font-black tracking-[0.1em] transition-[filter,border-color] sm:block ${
              action.tone === "outline"
                ? "border-[1.5px] border-[#f2f0ea]/25 text-[#f2f0ea] hover:border-[#f2f0ea]"
                : "bg-[#d8ff3c] text-[#0b0b0c] hover:brightness-110"
            }`}
          >
            {action.label}
          </Link>
        )}
      </div>
    </header>
  );
}

export function PhoneIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
    </svg>
  );
}

export function ChatIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 11.5a8.4 8.4 0 0 1-12.6 7.3L3 21l2.2-5.2A8.4 8.4 0 1 1 21 11.5z" />
    </svg>
  );
}
