import { useEffect, useState } from 'react';
import type { Member } from '@/lib/types';
import {
  me,
  memberLogo,
  members as membersApi,
  sponsorship,
  type LogoView,
} from '@/lib/api';
import SponsorCard from '@/components/members/SponsorCard';
import {
  CONTACT_DISPLAYS,
  CONTACT_DISPLAY_LABELS,
  contactDisplayFromShowContact,
  directoryContact,
  directoryContactFor,
  isContactDisplay,
  type ContactDisplay,
} from '@/lib/contact';
import {
  SPONSOR_INVITE_LINE,
  sponsorStateLabel,
  type SponsorPeriod,
  type SponsorState,
} from '@/lib/sponsor';
import { isEmail, isPhone } from '@/lib/validate';
import ServiceHours from './ServiceHours';
import { btnPrimary, btnSecondary, ErrorStrip, inputCls, Loading, msg, Status } from '../ui';
import { Badge } from '../layout';
import { sponsorTone } from '../admin/SponsorPanel';

type Draft = {
  name: string;
  businessName: string;
  trade: string;
  public: boolean;
  contactDisplay: ContactDisplay;
  publicEmail: string;
  publicPhone: string;
};
/** /api/me returns the whole row; these are the fields the editor reads. */
type MeMember = Member & {
  public?: boolean;
  businessName?: string;
  showContact?: boolean;
  contactDisplay?: string | null;
  privatePhone?: string | null;
  privateEmail?: string | null;
  publicEmail?: string | null;
  publicPhone?: string | null;
};

const HIDE_WARNING =
  "If you take your name off the sponsors page, you'll need a signed Ethical Pledge before showing it again.";

/**
 * A tradesman's own listing: what the sponsors page shows for him (name,
 * business name, trade, approved logo, the contact he chose), his sponsor
 * status, and his logo. Nothing is public until he ticks the box, and even
 * then only while he has a signed pledge and is an active sponsor.
 */
export default function ProfileEditor(_props: { areas?: string[] }) {
  const [member, setMember] = useState<MeMember | null | undefined>(undefined);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoMsg, setLogoMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState<ContactErrors>({});
  const [canPublish, setCanPublish] = useState(true);
  const [canRelist, setCanRelist] = useState(true);
  const [sponsor, setSponsor] = useState<SponsorState | null>(null);
  const [logo, setLogo] = useState<LogoView | null>(null);
  const [onlineGiving, setOnlineGiving] = useState(false);

  useEffect(() => {
    me.get()
      .then(({ member, canPublish, pledgeSigned, session, sponsor, logo, onlineGiving }) => {
        const m = member as MeMember | null;
        setMember(m);
        setCanPublish(canPublish !== false);
        setCanRelist(
          pledgeSigned !== false || (session as { role?: string } | null)?.role === 'admin',
        );
        setSponsor(sponsor ?? null);
        setLogo(logo ?? null);
        setOnlineGiving(Boolean(onlineGiving));
        if (m)
          setDraft({
            name: m.name,
            businessName: m.businessName ?? '',
            trade: m.trade,
            public: Boolean(m.public),
            contactDisplay: isContactDisplay(m.contactDisplay)
              ? m.contactDisplay
              : contactDisplayFromShowContact(Boolean(m.showContact)),
            publicEmail: m.publicEmail ?? '',
            publicPhone: m.publicPhone ?? '',
          });
      })
      .catch((err) => {
        setMember(null);
        setError(msg(err, 'Could not load your listing.'));
      });
  }, []);

  if (member === undefined) return <Loading what="your listing" />;
  if (!member || !draft) {
    return (
      <div className="max-w-[56ch]">
        <h2 className="text-h2">Your listing</h2>
        <p className="mt-4 font-sans leading-relaxed">
          {error ||
            'Your account is not linked to an entry yet. Ask an officer to link it, then come back here.'}
        </p>
      </div>
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft || !member) return;
    const bad = contactErrors(draft);
    setFieldErrors(bad);
    if (bad.publicEmail || bad.publicPhone) {
      setStatus('');
      setError(bad.publicEmail || bad.publicPhone || '');
      return;
    }
    setPending(true);
    setError('');
    setStatus('Saving.');
    try {
      const { member: saved } = await me.updateProfile({
        ...draft,
        // Kept on file, no longer edited here.
        areas: member.areas,
        yearsInTrade: member.yearsInTrade,
        bio: member.bio,
      });
      setMember(saved as MeMember);
      setCanPublish((saved as MeMember).public || canRelist);
      setStatus(
        draft.public
          ? sponsor && sponsor.kind !== 'none'
            ? 'Saved. Your listing shows on the sponsors page.'
            : 'Saved. Your listing will show on the sponsors page while you are a sponsor.'
          : 'Saved. Your name stays off the sponsors page until you tick the box.',
      );
    } catch (err) {
      setStatus('');
      setError(msg(err, 'Could not save.'));
    } finally {
      setPending(false);
    }
  }

  const contactFields = {
    publicPhone: draft.publicPhone,
    publicEmail: draft.publicEmail,
    privatePhone: member.privatePhone,
    privateEmail: member.privateEmail,
  };
  const onFile = directoryContact(contactFields);
  const shown = directoryContactFor(draft.contactDisplay, contactFields);
  const source = (pub: string) => (pub.trim() ? 'your public' : 'the private');
  const shownParts = [
    shown.phone && `${shown.phone} (${source(draft.publicPhone)} phone)`,
    shown.email && `${shown.email} (${source(draft.publicEmail)} email)`,
  ].filter(Boolean);
  const wantsPhone = draft.contactDisplay === 'phone' || draft.contactDisplay === 'both';
  const wantsEmail = draft.contactDisplay === 'email' || draft.contactDisplay === 'both';
  const missing = [wantsPhone && !onFile.phone && 'phone', wantsEmail && !onFile.email && 'email']
    .filter(Boolean)
    .join(' or ');
  const contactHint =
    draft.contactDisplay === 'none'
      ? 'Neither: the sponsors page shows no phone or email for you.'
      : [
          shownParts.length > 0 && `The sponsors page would show ${shownParts.join(' and ')}.`,
          missing && `No ${missing} is on file, so none will show. Add a public one above.`,
        ]
          .filter(Boolean)
          .join(' ');

  async function changeLogo(file: File | null) {
    if (!file || !member) return;
    setLogoBusy(true);
    setLogoMsg('');
    setError('');
    try {
      if (file.size > 1024 * 1024) throw new Error('That logo is too big. Keep it under 1 MB.');
      const { logo } = await memberLogo.upload(member.id, file);
      setLogo(logo);
      setLogoMsg('Logo uploaded. It shows on the sponsors page once an officer approves it.');
    } catch (err) {
      setError(msg(err, 'Could not upload the logo.'));
    } finally {
      setLogoBusy(false);
    }
  }

  async function removeLogo() {
    if (!member || !window.confirm('Remove your logo? It comes off the sponsors page at once.'))
      return;
    setLogoBusy(true);
    try {
      const { logo } = await memberLogo.remove(member.id);
      setLogo(logo);
      setLogoMsg('Logo removed.');
    } catch (err) {
      setError(msg(err, 'Could not remove the logo.'));
    } finally {
      setLogoBusy(false);
    }
  }

  async function changePhoto(file: File | null) {
    if (!file || !member) return;
    setPhotoBusy(true);
    setError('');
    try {
      const { member: saved } = await membersApi.uploadPhoto(member.id, file);
      setMember({ ...member, photo: saved.photo });
      setStatus('Photo saved.');
    } catch (err) {
      setError(msg(err, 'Could not upload the photo.'));
    } finally {
      setPhotoBusy(false);
    }
  }

  async function removePhoto() {
    if (!member) return;
    setPhotoBusy(true);
    try {
      const { member: saved } = await membersApi.removePhoto(member.id);
      setMember({ ...member, photo: saved.photo });
      setStatus('Photo removed.');
    } catch (err) {
      setError(msg(err, 'Could not remove the photo.'));
    } finally {
      setPhotoBusy(false);
    }
  }

  async function give(period: SponsorPeriod) {
    setError('');
    try {
      const { url } = await sponsorship.checkout(period);
      window.location.assign(url);
    } catch (err) {
      setError(msg(err, 'Online giving is not open yet.'));
    }
  }

  const logoWord =
    !logo || logo.status === 'none'
      ? 'No logo yet.'
      : logo.status === 'pending'
        ? logo.replacing
          ? 'Your new logo is waiting for an officer to approve it. The approved one still shows.'
          : 'Waiting for an officer to approve it.'
        : logo.status === 'approved'
          ? 'Approved. It shows on the sponsors page with your listing.'
          : `Not accepted${logo.note ? `: ${logo.note}` : ''}. You can upload another.`;

  return (
    <div className="flex flex-col gap-16">
      <div className="grid gap-12 lg:grid-cols-[1fr_1fr] lg:gap-16">
        <form onSubmit={save} className="flex flex-col gap-6 font-sans">
          <h2 className="text-h2 font-serif">Your listing</h2>
          <p className="text-ash text-[0.95rem]">
            What the Guild's sponsors page shows for you, if you are a sponsor. Nothing shows until
            you tick the box at the bottom.
          </p>
          <label className="flex flex-col gap-1">
            <span className="font-semibold">Name as listed</span>
            <input
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold">Business name</span>
            <span className="text-ash text-[0.9rem]">Optional. As your business is known.</span>
            <input
              value={draft.businessName}
              maxLength={120}
              onChange={(e) => setDraft({ ...draft, businessName: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold">Trade</span>
            <input
              value={draft.trade}
              onChange={(e) => setDraft({ ...draft, trade: e.target.value })}
              className={inputCls}
            />
          </label>
          <fieldset className="flex flex-col gap-4">
            <legend className="font-semibold">Contact for the sponsors page</legend>
            <p className="text-ash text-[0.9rem]">
              Leave these blank to use the phone and email the Guild has on file. Your private phone
              and email stay with the Guild; an officer can change those for you.
            </p>
            <label className="flex flex-col gap-1">
              <span className="font-semibold">Public email</span>
              <input
                type="email"
                value={draft.publicEmail}
                onChange={(e) => setDraft({ ...draft, publicEmail: e.target.value })}
                aria-invalid={Boolean(fieldErrors.publicEmail)}
                className={inputCls}
              />
              {fieldErrors.publicEmail && (
                <span className="text-brick text-[0.95rem] font-semibold">
                  {fieldErrors.publicEmail}
                </span>
              )}
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold">Public phone</span>
              <input
                type="tel"
                value={draft.publicPhone}
                onChange={(e) => setDraft({ ...draft, publicPhone: e.target.value })}
                aria-invalid={Boolean(fieldErrors.publicPhone)}
                className={`${inputCls} w-64 max-w-full`}
              />
              {fieldErrors.publicPhone && (
                <span className="text-brick text-[0.95rem] font-semibold">
                  {fieldErrors.publicPhone}
                </span>
              )}
            </label>
          </fieldset>
          <fieldset
            className="border-mortar flex flex-col gap-2 border-l-4 px-4 py-3"
            aria-describedby="contact-display-help"
          >
            <legend className="float-left mb-1 w-full font-semibold">
              What the sponsors page shows
            </legend>
            <div className="mt-1 grid gap-2 sm:grid-cols-2">
              {CONTACT_DISPLAYS.map((d) => (
                <label key={d} className="flex items-start gap-2">
                  <input
                    type="radio"
                    name="contact-display"
                    value={d}
                    className="accent-brick mt-1 h-5 w-5 shrink-0"
                    checked={draft.contactDisplay === d}
                    onChange={() => setDraft({ ...draft, contactDisplay: d })}
                  />
                  {CONTACT_DISPLAY_LABELS[d]}
                </label>
              ))}
            </div>
            <p id="contact-display-help" className="text-ash text-[0.9rem]">
              {contactHint}
            </p>
          </fieldset>
          <label className="border-brass bg-paper flex items-start gap-3 border-l-4 px-4 py-3">
            <input
              type="checkbox"
              className="accent-brick mt-1 h-5 w-5"
              checked={draft.public}
              disabled={!canPublish && !draft.public}
              aria-describedby="public-help"
              onChange={(e) => {
                const on = e.target.checked;
                if (!on && member.public && !canRelist && !window.confirm(HIDE_WARNING)) return;
                setDraft({ ...draft, public: on });
              }}
            />
            <span>
              <span className="font-semibold">Show my name on the sponsors page.</span>
              <span id="public-help" className="text-ash block text-[0.9rem]">
                {canPublish
                  ? `Your listing shows there only while you are a sponsor of the Guild, with a signed Ethical Pledge. Untick to come off the page.${canRelist ? '' : ` ${HIDE_WARNING}`}`
                  : 'Sign the Ethical Pledge first. You will find it under Paperwork to sign, or ask an officer to send it to you.'}
              </span>
            </span>
          </label>
          {error && <ErrorStrip>{error}</ErrorStrip>}
          <div className="flex flex-wrap items-center gap-4">
            <button type="submit" disabled={pending} className={btnPrimary}>
              Save listing
            </button>
            <Status>{status}</Status>
          </div>
        </form>

        <div className="flex flex-col gap-10">
          <section aria-labelledby="sponsor-status-title" className="flex flex-col gap-3 font-sans">
            <h3 id="sponsor-status-title" className="text-brass-ink text-[0.95rem] font-semibold">
              Sponsor status
            </h3>
            <div>
              {sponsor ? (
                <Badge tone={sponsorTone(sponsor)}>{sponsorStateLabel(sponsor)}</Badge>
              ) : (
                <Badge tone="neutral">Not a sponsor</Badge>
              )}
            </div>
            <p className="text-[0.95rem] leading-relaxed">{SPONSOR_INVITE_LINE}</p>
            {onlineGiving && (
              <div className="flex flex-wrap gap-3">
                <button type="button" className={btnSecondary} onClick={() => give('month')}>
                  Give a $25 monthly donation
                </button>
                <button type="button" className={btnSecondary} onClick={() => give('year')}>
                  Give a $200 yearly donation
                </button>
              </div>
            )}
          </section>

          <section aria-labelledby="preview-title" className="font-sans">
            <h3 id="preview-title" className="text-brass-ink text-[0.95rem] font-semibold">
              Preview on the sponsors page
            </h3>
            <div className="bg-stone mt-2 max-w-[22rem] p-3">
              <SponsorCard
                as="div"
                logoSlot
                s={{
                  name: draft.name,
                  businessName: draft.businessName.trim(),
                  trade: draft.trade,
                  logo: logo?.approvedUrl ?? null,
                  phone: shown.phone,
                  email: shown.email,
                }}
              />
            </div>
          </section>

          <section aria-labelledby="logo-title" className="flex flex-col gap-3 font-sans">
            <h3 id="logo-title" className="text-brass-ink text-[0.95rem] font-semibold">
              Business logo
            </h3>
            {logo?.previewUrl && (
              <span className="border-mortar flex h-20 w-44 items-center justify-center border bg-white p-2">
                <img
                  src={logo.previewUrl}
                  alt="Your uploaded logo"
                  className="max-h-16 max-w-full object-contain"
                />
              </span>
            )}
            <p className="text-[0.95rem]">{logoWord}</p>
            <div className="flex flex-wrap items-center gap-4">
              <label className="border-charcoal hover:bg-charcoal hover:text-stone cursor-pointer border-2 px-4 py-2 font-semibold">
                {logoBusy ? 'Working' : logo?.previewUrl ? 'Replace the logo' : 'Upload a logo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="sr-only"
                  onChange={(e) => changeLogo(e.target.files?.[0] ?? null)}
                  disabled={logoBusy}
                />
              </label>
              {logo?.previewUrl && (
                <button
                  type="button"
                  onClick={removeLogo}
                  disabled={logoBusy}
                  className="text-ash decoration-mortar font-medium underline decoration-2 underline-offset-4"
                >
                  Remove logo
                </button>
              )}
            </div>
            <p className="text-ash text-[0.9rem]">
              PNG, JPEG, WebP, or SVG, up to 1 MB. The logo your business already uses. An officer
              approves it before it shows.
            </p>
            {logoMsg && <Status>{logoMsg}</Status>}
          </section>

          <section aria-labelledby="photo-title" className="flex flex-col gap-3 font-sans">
            <h3 id="photo-title" className="text-brass-ink text-[0.95rem] font-semibold">
              Your photo
            </h3>
            <p className="text-ash text-[0.9rem]">
              For the Guild's own records and the portal. It is not shown on the sponsors page.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              {member.photo && (
                <img
                  src={member.photo}
                  alt="Your photo"
                  className="h-16 w-16 rounded-sm object-cover"
                />
              )}
              <label className="border-charcoal hover:bg-charcoal hover:text-stone cursor-pointer border-2 px-4 py-2 font-semibold">
                {photoBusy ? 'Working' : member.photo ? 'Replace your photo' : 'Add your photo'}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => changePhoto(e.target.files?.[0] ?? null)}
                  disabled={photoBusy}
                />
              </label>
              {member.photo && (
                <button
                  type="button"
                  onClick={removePhoto}
                  disabled={photoBusy}
                  className="text-ash decoration-mortar font-medium underline decoration-2 underline-offset-4"
                >
                  Remove photo
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
      <div className="border-mortar border-t pt-10">
        <ServiceHours />
      </div>
    </div>
  );
}

type ContactErrors = { publicEmail?: string; publicPhone?: string };

function contactErrors(d: { publicEmail: string; publicPhone: string }): ContactErrors {
  const out: ContactErrors = {};
  if (d.publicEmail.trim() && !isEmail(d.publicEmail))
    out.publicEmail = 'That email does not look right, like name@example.com.';
  if (d.publicPhone.trim() && !isPhone(d.publicPhone))
    out.publicPhone = 'Ten digits with area code.';
  return out;
}
