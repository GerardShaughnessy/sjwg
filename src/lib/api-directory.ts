/** Browser client for the roster gate, the roster, and the message relay. Same error shape as src/lib/api.ts. */
import { ApiError } from './api';
import type { RosterResponse } from '@/pages/api/directory/roster';

export type { RosterResponse };

/** The roster's one box. No name or email is asked. */
export interface AffirmPayload {
  understood: boolean;
  website: string;
  formToken: string;
}

export interface MessagePayload {
  memberId: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  website: string;
  formToken: string;
}

async function post<T>(path: string, data: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(data),
    });
  } catch {
    throw new ApiError(0, 'Could not reach the Guild. Check your connection and try again.');
  }
  let body: { error?: string; fields?: Record<string, string> } & Record<string, unknown> = {};
  try {
    body = await res.json();
  } catch {
    body = {};
  }
  if (!res.ok)
    throw new ApiError(
      res.status,
      body.error ?? `Something went wrong (${res.status}).`,
      body.fields ?? {},
    );
  return body as T;
}

async function get<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { credentials: 'same-origin', cache: 'no-store' });
  } catch {
    throw new ApiError(0, 'Could not reach the Guild. Check your connection and try again.');
  }
  if (!res.ok) throw new ApiError(res.status, `Something went wrong (${res.status}).`);
  return (await res.json()) as T;
}

export const directory = {
  roster: () => get<RosterResponse>('/api/directory/roster'),
  affirm: (payload: AffirmPayload) => post<{ ok: true }>('/api/directory/affirm', payload),
  message: (payload: MessagePayload) => post<{ ok: true }>('/api/directory/message', payload),
};
