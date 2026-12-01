import { useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/api';
import { directory } from '@/lib/api-directory';
import { isEmail, required } from '@/lib/validate';
import { PrimaryButton, TextArea, TextInput } from '@/components/forms/fields';
import { useFormToken } from '@/lib/form-token';

export const MESSAGE_MAX = 1500;

/** A first name for the friendly lines: "John" from "John Sampleton". */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

/**
 * The "Send a message" form on a directory card. The server emails the
 * tradesman with the visitor as reply-to; the tradesman's address is never
 * sent to the browser. Mounted only when opened, so the spam-check token is
 * fetched then.
 */
export default function MessageForm({
  memberId,
  memberName,
  onClose,
}: {
  memberId: string;
  memberName: string;
  onClose: () => void;
}) {
  const first = firstName(memberName);
  const idp = `msg-${memberId}`;
  const [v, setV] = useState({ name: '', email: '', phone: '', message: '' });
  const [honey, setHoney] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [sent, setSent] = useState(false);
  const formToken = useFormToken('message');
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>(`#${idp}-name`)?.focus();
  }, [idp]);
  useEffect(() => {
    if (sent) doneRef.current?.focus();
  }, [sent]);

  const set = (k: keyof typeof v, val: string) => setV((s) => ({ ...s, [k]: val }));

  function validate() {
    const e: Record<string, string> = {};
    if (!required(v.name)) e.name = 'Your name.';
    if (!isEmail(v.email)) e.email = 'That email does not look right, like name@example.com.';
    if (v.phone.length > 40) e.phone = 'Keep this under 40 characters.';
    if (!required(v.message)) e.message = 'Write a short message.';
    else if (v.message.trim().length > MESSAGE_MAX)
      e.message = `Keep your message under ${MESSAGE_MAX} characters.`;
    return e;
  }

  function focusFirst(e: Record<string, string>) {
    const k = Object.keys(e)[0];
    if (k) formRef.current?.querySelector<HTMLElement>(`#${idp}-${k}`)?.focus();
  }

  async function onSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirst(e);
      return;
    }
    setPending(true);
    setSubmitError('');
    try {
      await directory.message({
        memberId,
        ...v,
        website: honey,
        formToken: await formToken.ensure(),
      });
      setSent(true);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) {
        setErrors(err.fields);
        focusFirst(err.fields);
      }
      setSubmitError(err instanceof Error ? err.message : 'Could not send. Try again.');
    } finally {
      setPending(false);
    }
  }

  if (sent)
    return (
      <div className="border-brass bg-paper border-l-4 p-5 font-sans">
        <p ref={doneRef} tabIndex={-1} role="status" className="font-semibold outline-none">
          Sent. If {first} wants to follow up, they&rsquo;ll reply to your email directly.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="decoration-brass mt-3 font-medium underline decoration-2 underline-offset-4"
        >
          Close
        </button>
      </div>
    );

  const left = MESSAGE_MAX - v.message.trim().length;
  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={onSubmit}
      aria-labelledby={`${idp}-title`}
      className="border-mortar bg-paper flex flex-col gap-5 border p-4 sm:p-6"
    >
      <div>
        <h3 id={`${idp}-title`} className="font-serif text-[1.25rem]">
          Send {first} a message
        </h3>
        <p className="text-ash mt-1 font-sans text-[0.95rem] leading-snug">
          It goes to {first} by email, with your name and email so they can reply to you directly.
          The Guild does not keep your message.
        </p>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextInput
          id={`${idp}-name`}
          label="Your name"
          autoComplete="name"
          maxLength={120}
          value={v.name}
          error={errors.name}
          onChange={(e) => set('name', e.target.value)}
        />
        <TextInput
          id={`${idp}-email`}
          label="Your email"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={200}
          value={v.email}
          error={errors.email}
          onChange={(e) => set('email', e.target.value)}
        />
      </div>
      <TextInput
        id={`${idp}-phone`}
        label="Your phone"
        optional
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        maxLength={40}
        value={v.phone}
        error={errors.phone}
        onChange={(e) => set('phone', e.target.value)}
      />
      <TextArea
        id={`${idp}-message`}
        label="Message"
        hint="What you need done, where, and roughly when."
        maxLength={MESSAGE_MAX}
        value={v.message}
        error={errors.message}
        onChange={(e) => set('message', e.target.value)}
      />
      <p className="text-ash -mt-3 font-sans text-[0.85rem]" aria-live="polite">
        {left < 200 ? `${Math.max(left, 0)} characters left.` : ''}
      </p>
      <div className="absolute top-auto -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor={`${idp}-website`}>Leave this empty</label>
        <input
          id={`${idp}-website`}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honey}
          onChange={(e) => setHoney(e.target.value)}
        />
      </div>
      {submitError && !pending && (
        <p
          role="alert"
          className="border-brick text-brick border-l-4 px-4 py-3 font-sans font-semibold"
        >
          {submitError}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <PrimaryButton pending={pending} pendingLabel="Sending">
          Send message
        </PrimaryButton>
        <button
          type="button"
          onClick={onClose}
          className="decoration-brass font-sans font-medium underline decoration-2 underline-offset-4"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
