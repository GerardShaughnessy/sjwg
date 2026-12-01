import type { Session } from '@/lib/types';
import {
  HELP_INTRO,
  helpSectionsFor,
  whoDoesWhat,
  type HelpContact,
  type HelpSection,
  type HelpTopic,
} from '@/config/help-guide';
import { Card } from '../layout';

const anchor = (id: string) => `help-${id}`;

/**
 * The Help page: how the Guild's systems work, in plain words. Everyone sees
 * the sections for their own role; the Admin sees all of them. The words come
 * from src/config/help-guide.ts, the same source as the Google Doc.
 */
export default function HelpPage({
  session,
  contacts,
}: {
  session: Session;
  contacts: HelpContact[];
}) {
  const sections = helpSectionsFor(session);

  return (
    <div className="flex flex-col gap-6 font-sans">
      <Card>
        <h2 className="font-serif text-[1.4rem] leading-tight">{HELP_INTRO.title}</h2>
        {HELP_INTRO.paragraphs.map((p) => (
          <p key={p} className="mt-2 max-w-[70ch]">
            {p}
          </p>
        ))}
      </Card>

      <nav aria-labelledby="help-toc" className="border-mortar bg-paper rounded-md border p-5">
        <h2 id="help-toc" className="text-[0.95rem] font-semibold tracking-wide uppercase">
          On this page
        </h2>
        <ol className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${anchor(s.id)}`} className="text-brass-ink font-semibold underline">
                {s.title}
              </a>
              <ul className="text-ash mt-1 flex flex-col gap-0.5 text-[0.9rem]">
                {s.topics.map((t) => (
                  <li key={t.id}>
                    <a href={`#${anchor(`${s.id}-${t.id}`)}`} className="hover:underline">
                      {t.title}
                    </a>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </nav>

      {sections.map((s) => (
        <HelpSectionView key={s.id} section={s} contacts={s.id === 'who' ? contacts : undefined} />
      ))}
    </div>
  );
}

function HelpSectionView({
  section,
  contacts,
}: {
  section: HelpSection;
  contacts?: HelpContact[];
}) {
  return (
    <section
      id={anchor(section.id)}
      aria-labelledby={`${anchor(section.id)}-h`}
      className="border-mortar bg-paper scroll-mt-4 rounded-md border"
    >
      <div className="border-mortar border-b px-5 py-4">
        <p className="text-brass-ink text-[0.75rem] font-semibold tracking-[0.14em] uppercase">
          {section.audienceLabel}
        </p>
        <h2 id={`${anchor(section.id)}-h`} className="mt-1 font-serif text-[1.5rem] leading-tight">
          {section.title}
        </h2>
        <p className="text-ash mt-1 max-w-[70ch]">{section.summary}</p>
      </div>
      <div className="divide-mortar flex flex-col divide-y">
        {section.topics.map((t) => (
          <HelpTopicView key={t.id} id={anchor(`${section.id}-${t.id}`)} topic={t} />
        ))}
        {contacts && <WhoToAsk contacts={contacts} />}
      </div>
    </section>
  );
}

function HelpTopicView({ id, topic }: { id: string; topic: HelpTopic }) {
  return (
    <article id={id} className="scroll-mt-4 px-5 py-5">
      <h3 className="text-[1.1rem] font-semibold">{topic.title}</h3>
      {topic.body?.map((p) => (
        <p key={p} className="mt-2 max-w-[70ch]">
          {p}
        </p>
      ))}
      {topic.steps && (
        <ol className="mt-3 flex max-w-[70ch] list-decimal flex-col gap-1.5 pl-6">
          {topic.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      {topic.notes && (
        <ul className="mt-3 flex max-w-[70ch] list-disc flex-col gap-1.5 pl-6">
          {topic.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {topic.shot && (
        <figure className="mt-4">
          <img
            src={topic.shot.src}
            alt={topic.shot.alt}
            loading="lazy"
            width={1200}
            className="border-mortar w-full max-w-[900px] rounded-sm border"
          />
          <figcaption className="text-ash mt-1.5 text-[0.85rem]">{topic.shot.caption}</figcaption>
        </figure>
      )}
    </article>
  );
}

function WhoToAsk({ contacts }: { contacts: HelpContact[] }) {
  const rows = whoDoesWhat(contacts);
  return (
    <div className="px-5 py-5">
      <h3 className="text-[1.1rem] font-semibold">Who does what</h3>
      <dl className="mt-3 grid max-w-[70ch] gap-3">
        {rows.map((r) => (
          <div key={r.role} className="border-mortar rounded-sm border px-4 py-3">
            <dt className="font-semibold">
              {r.role}
              {r.names.length > 0 && (
                <span className="text-ash font-normal">: {r.names.join(', ')}</span>
              )}
            </dt>
            <dd className="mt-0.5">{r.does}</dd>
          </div>
        ))}
      </dl>
      <p className="text-ash mt-3 max-w-[70ch] text-[0.9rem]">
        Names come from the Officers list. Officers can find phone and email on the Officers page.
      </p>
    </div>
  );
}
