import { useEffect, useRef, useState } from 'react';
import type { Member } from '@/lib/types';
import { INSURED_BADGE, INSURED_HINT } from '@/lib/insurance';
import MessageForm from './MessageForm';

/**
 * What a tradesman chose to show to visitors who affirmed the directory terms
 * (phone, email, or both). A blank one is left out. With neither, the card
 * offers only "Send a message" when the tradesman can receive one, and
 * otherwise nothing. See directoryContactFor in lib/contact.
 */
export type MemberContact = { phone: string; email: string };

/** tel: href from a phone typed any which way. US numbers get +1. */
export function telHref(phone: string): string {
  const d = phone.replace(/\D/g, '');
  if (d.length === 10) return `tel:+1${d}`;
  if (d.length === 11 && d.startsWith('1')) return `tel:+${d}`;
  return `tel:${d}`;
}

/**
 * One roster row. Used statically on the home page and inside the directory
 * island, so it is plain React with no Astro imports. The whole row is not a
 * link on purpose: the one link says what happens.
 */
export default function MemberCard({
  member,
  compact = false,
  headingLevel = 3,
  contact = null,
  insured = false,
  canMessage = false,
}: {
  member: Member;
  compact?: boolean;
  headingLevel?: 2 | 3;
  /** Only passed in the gated directory, and only the channels the tradesman chose. */
  contact?: MemberContact | null;
  /** Approved, unexpired proof of general liability insurance. A yes or no, never the document. */
  insured?: boolean;
  /**
   * The gated directory only: this public tradesman has an email on file, so
   * visitors may send a message through the site. A yes or no, never the address.
   */
  canMessage?: boolean;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const linkCls =
    'decoration-brass hover:decoration-charcoal font-sans text-[0.95rem] font-semibold underline decoration-2 underline-offset-4';
  const phone = contact?.phone ?? '';
  const email = contact?.email ?? '';
  const shows = Boolean(phone || email);
  const closed = useRef(false);
  const close = () => {
    closed.current = true;
    setOpen(false);
  };
  // Back to the button that opened the form once it closes.
  useEffect(() => {
    if (!open && closed.current) {
      closed.current = false;
      toggleRef.current?.focus();
    }
  }, [open]);
  return (
    <article
      className="border-mortar grid grid-cols-[4.5rem_1fr] gap-x-4 gap-y-2 border-t py-5 sm:grid-cols-[6rem_1fr] sm:gap-x-6"
      aria-labelledby={`member-${member.id}-name`}
    >
      {member.photo ? (
        <img
          src={member.photo}
          alt={`Portrait of ${member.name}`}
          width={96}
          height={96}
          loading="lazy"
          className="stock aspect-square w-full object-cover"
        />
      ) : (
        <div
          role="img"
          aria-label={`Portrait of ${member.name}, photo pending`}
          className="placeholder-region aspect-square w-full"
        >
          <span aria-hidden="true" className="text-charcoal/70 font-serif text-[1.4rem]">
            {member.name
              .split(' ')
              .map((p) => p[0])
              .slice(0, 2)
              .join('')}
          </span>
        </div>
      )}

      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <Heading id={`member-${member.id}-name`} className="text-h3 font-serif">
            {member.name}
          </Heading>
          <p className="text-brick font-sans text-[0.95rem] font-semibold">{member.trade}</p>
          {insured && <InsuredBadge />}
        </div>
        {shows && (
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            {phone && (
              <a
                href={telHref(phone)}
                className={`${linkCls} whitespace-nowrap`}
                aria-label={`Call ${member.name} at ${phone}`}
              >
                {phone}
              </a>
            )}
            {phone && email && (
              <span aria-hidden="true" className="text-ash font-sans">
                ·
              </span>
            )}
            {email && (
              <a
                href={`mailto:${email}`}
                className={`${linkCls} min-w-0 [overflow-wrap:anywhere]`}
                aria-label={`Email ${member.name} at ${email}`}
              >
                {email}
              </a>
            )}
          </p>
        )}
        {(member.areas.length > 0 || member.yearsInTrade > 0) && (
          <p className="text-ash mt-1 font-sans text-[0.95rem]">
            {[
              member.areas.join(', '),
              member.yearsInTrade > 0 && `${member.yearsInTrade} years in the trade`,
            ]
              .filter(Boolean)
              .join('. ')}
            .
          </p>
        )}
        {!compact && member.bio && (
          <p className="mt-2 max-w-[60ch] font-serif leading-relaxed italic">“{member.bio}”</p>
        )}
        {canMessage && !open && (
          <div className="mt-3">
            {shows ? (
              <button
                ref={toggleRef}
                type="button"
                onClick={() => setOpen(true)}
                aria-expanded={false}
                className="decoration-brass hover:decoration-charcoal text-charcoal font-sans text-[0.95rem] font-medium underline decoration-1 underline-offset-4"
              >
                Send a message
              </button>
            ) : (
              <button
                ref={toggleRef}
                type="button"
                onClick={() => setOpen(true)}
                aria-expanded={false}
                className="border-charcoal hover:bg-charcoal hover:text-paper inline-flex min-h-[2.75rem] items-center border-2 px-4 py-2 font-sans text-[0.95rem] leading-none font-semibold"
              >
                Send a message
              </button>
            )}
          </div>
        )}
      </div>
      {canMessage && open && (
        <div className="col-span-2 mt-2">
          <MessageForm memberId={member.id} memberName={member.name} onClose={close} />
        </div>
      )}
    </article>
  );
}

/** The "Insured" mark: the word is visible, the hint is spoken and shown on hover. */
export function InsuredBadge() {
  return (
    <span
      className="border-charcoal text-charcoal inline-flex items-center gap-1 self-center border px-2 py-0.5 font-sans text-[0.8rem] font-semibold"
      title={INSURED_HINT}
    >
      <svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12" fill="currentColor">
        <path d="M8 1 2 3.5V8c0 3.3 2.6 6.2 6 7 3.4-.8 6-3.7 6-7V3.5L8 1Zm-1 10.2L4.3 8.5l1-1L7 9.2l3.7-3.7 1 1L7 11.2Z" />
      </svg>
      {INSURED_BADGE}
      <span className="sr-only">: {INSURED_HINT}.</span>
    </span>
  );
}
