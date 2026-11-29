import type { APIRoute } from 'astro';
import { json, notFound, route } from '@/server/http';
import { issueFormToken } from '@/server/spam';
import { TOKEN_FORMS } from '@/server/form-guard';

export const prerender = false;

const FORMS = new Set<string>(TOKEN_FORMS);

/** A fresh signed token for a form that just opened. */
export const GET: APIRoute = route(async (ctx) => {
  const form = ctx.params.form ?? '';
  if (!FORMS.has(form)) throw notFound();
  return json({ token: issueFormToken(form) });
});
