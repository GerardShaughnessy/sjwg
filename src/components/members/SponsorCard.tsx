/**
 * One sponsor acknowledgment, the same for everyone: the approved logo (if
 * any), name, business name, trade, and the contact the tradesman chose.
 * Rendered without JavaScript on /sponsors and as the preview on My listing.
 * Nothing else belongs here: no years in the trade, quotes, badges, areas,
 * buttons, or "contact them" wording (sponsorship review, Section 3).
 */
export interface SponsorCardData {
  name: string;
  businessName: string;
  trade: string;
  logo: string | null;
  phone: string;
  email: string;
  sample?: boolean;
}

export default function SponsorCard({
  s,
  logoSlot = Boolean(s.logo),
  as: Tag = 'li',
}: {
  s: SponsorCardData;
  /** Keep the logo space even without a logo, so every card has the same shape. */
  logoSlot?: boolean;
  as?: 'li' | 'div';
}) {
  return (
    <Tag className="border-brass bg-paper flex min-w-0 flex-col gap-1 border-t-2 px-5 pt-4 pb-5">
      {logoSlot && (
        <div className="mb-2 flex h-16 items-center" aria-hidden={s.logo ? undefined : true}>
          {s.logo && (
            <img
              src={s.logo}
              alt={`${s.businessName || s.name} logo`}
              width={160}
              height={64}
              loading="lazy"
              decoding="async"
              className="h-16 w-auto max-w-[10rem] object-contain object-left"
            />
          )}
        </div>
      )}
      <p className="font-serif text-[1.25rem] leading-tight">
        {s.name}
        {s.sample && (
          <span className="text-ash ml-1 align-middle font-sans text-[0.75rem]">(sample)</span>
        )}
      </p>
      {s.businessName && <p className="font-sans">{s.businessName}</p>}
      <p className="text-ash font-sans text-[0.95rem]">{s.trade}</p>
      {(s.phone || s.email) && (
        <p className="mt-2 flex flex-col font-sans text-[0.95rem] break-words">
          {s.phone && (
            <a
              href={`tel:${s.phone.replace(/[^0-9+]/g, '')}`}
              aria-label={`Phone number for ${s.name}: ${s.phone}`}
              className="text-charcoal"
            >
              {s.phone}
            </a>
          )}
          {s.email && (
            <a
              href={`mailto:${s.email}`}
              aria-label={`Email address for ${s.name}: ${s.email}`}
              className="text-charcoal"
            >
              {s.email}
            </a>
          )}
        </p>
      )}
    </Tag>
  );
}
