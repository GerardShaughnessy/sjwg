import { emailList } from '@/lib/api';
import { useState } from 'react';
import { useResource } from '@/lib/hooks';
import { btnSecondary, ErrorStrip, Loading } from '../ui';

const SOURCE_LABEL: Record<string, string> = {
  popup: 'Popup',
  footer: 'Footer',
  contact: 'Contact page',
  donate: 'Donate page',
  site: 'Site',
  'christmas-rsvp': 'Christmas RSVP',
};

/** Matches subscriberOptIn on the server, in short form for the table. */
const optInText = (s: { source: string; optedInAt: string | null }) =>
  s.optedInAt ? 'Ticked the box' : s.source === 'christmas-rsvp' ? 'Not opted in' : 'Signed up';

/** Everyone who signed up for Guild news on the public site. */
export default function EmailListPanel() {
  const { data, loading, error } = useResource(() => emailList.list(), []);
  const [showLeft, setShowLeft] = useState(false);
  const everyone = data ?? [];
  const list = everyone.filter((s) => !s.unsubscribedAt);
  const left = everyone.filter((s) => s.unsubscribedAt);
  const shown = showLeft ? [...list, ...left] : list;
  const bySource = list.reduce<Record<string, number>>((acc, s) => {
    acc[s.source] = (acc[s.source] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="font-sans">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-h2 font-serif">Email list</h2>
          <p className="text-ash mt-2 max-w-[60ch] text-[0.95rem]">
            People who signed up for Guild news from the popup, the footer, the contact page, or an
            RSVP. Download the list to send a newsletter from Gmail, Mailchimp, or similar.{' '}
            <strong>Not opted in</strong> means a Christmas RSVP added them before the RSVP form had
            a news box; check with the Executive Director before emailing them. The download has an{' '}
            <strong>unsubscribe_url</strong> for each person: put it at the bottom of every
            newsletter.
          </p>
        </div>
        {everyone.length > 0 && (
          <div className="flex flex-col items-end gap-2">
            <a href={emailList.csvUrl} className={btnSecondary} download>
              Download CSV
            </a>
            {left.length > 0 && (
              <a href={emailList.csvAllUrl} className="text-[0.9rem] underline" download>
                Full record, with people who unsubscribed
              </a>
            )}
          </div>
        )}
      </div>

      {error && <ErrorStrip>{error}</ErrorStrip>}
      {loading && !data && (
        <div className="mt-6">
          <Loading what="the email list" />
        </div>
      )}

      {data && (
        <>
          <p className="mt-6 text-[1.05rem]">
            <span className="font-semibold">{list.length}</span>{' '}
            {list.length === 1 ? 'person' : 'people'} on the list
            {list.length > 0 && (
              <span className="text-ash">
                {' '}
                (
                {Object.entries(bySource)
                  .map(([k, n]) => `${SOURCE_LABEL[k] ?? k} ${n}`)
                  .join(', ')}
                )
              </span>
            )}
            .
          </p>
          {left.length > 0 && (
            <p className="text-ash mt-2 text-[0.95rem]">
              {left.length} {left.length === 1 ? 'person has' : 'people have'} unsubscribed and{' '}
              {left.length === 1 ? 'is' : 'are'} not counted. Don&rsquo;t email them.{' '}
              <button
                type="button"
                className="text-charcoal underline"
                onClick={() => setShowLeft((v) => !v)}
              >
                {showLeft ? 'Hide them' : 'Show them'}
              </button>
            </p>
          )}
          {shown.length > 0 && (
            <ul className="border-mortar mt-4 border-t">
              {shown.map((s) => (
                <li
                  key={s.id}
                  className="border-mortar grid gap-1 border-b py-3 sm:grid-cols-[1.4fr_1fr_8rem_8rem_7rem] sm:gap-4"
                >
                  <span className="font-semibold break-all">{s.email}</span>
                  <span>{s.name || <span className="text-ash">No name</span>}</span>
                  <span className="text-ash">{SOURCE_LABEL[s.source] ?? s.source}</span>
                  {s.unsubscribedAt ? (
                    <span className="text-brick font-semibold">
                      Unsubscribed{' '}
                      {new Date(s.unsubscribedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  ) : (
                    <span
                      className={
                        s.optedInAt || s.source !== 'christmas-rsvp'
                          ? 'text-ash'
                          : 'text-brick font-semibold'
                      }
                    >
                      {optInText(s)}
                    </span>
                  )}
                  <span className="text-ash">
                    {new Date(s.createdAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
