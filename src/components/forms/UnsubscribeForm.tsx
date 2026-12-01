import { useState } from 'react';
import { ApiError, emailList } from '@/lib/api';
import { isEmail } from '@/lib/validate';
import { useFormToken } from '@/lib/form-token';
import { PrimaryButton, TextInput } from './fields';

/** "Type your email" unsubscribe. The answer is the same whether or not the address was on the list. */
export default function UnsubscribeForm() {
  const [email, setEmail] = useState('');
  const [honey, setHoney] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState('');
  const formToken = useFormToken('unsubscribe');

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isEmail(email)) {
      setError('That email is missing something, like the part after @.');
      return;
    }
    setError('');
    setPending(true);
    try {
      const r = await emailList.unsubscribe({
        email: email.trim(),
        website: honey,
        formToken: await formToken.ensure(),
      });
      setDone(r.message);
    } catch (err) {
      setError(
        err instanceof ApiError && err.fields.email
          ? err.fields.email
          : err instanceof Error
            ? err.message
            : 'Could not send. Try again.',
      );
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <p
        role="status"
        className="border-brass bg-paper max-w-[48ch] border-t-4 p-6 font-sans text-[1.0625rem]"
      >
        {done}
      </p>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex max-w-[32rem] flex-col gap-6">
      <TextInput
        id="unsubscribe-email"
        label="Email"
        hint="The address that gets Guild news."
        type="email"
        value={email}
        error={error}
        onChange={(e) => setEmail(e.target.value)}
        autoComplete="email"
        inputMode="email"
      />
      <div
        className="absolute top-auto -left-[9999px] h-px w-px overflow-hidden"
        aria-hidden="true"
      >
        <label htmlFor="unsubscribe-website">Leave this empty</label>
        <input
          id="unsubscribe-website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honey}
          onChange={(e) => setHoney(e.target.value)}
        />
      </div>
      <div>
        <PrimaryButton pending={pending} pendingLabel="Sending">
          Unsubscribe
        </PrimaryButton>
      </div>
    </form>
  );
}
