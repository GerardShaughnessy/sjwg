import type { APIRoute } from 'astro';
import { json, requireSiteAdmin, route } from '@/server/http';
import { loadReminderPlan } from '@/server/remind';

export const prerender = false;

/** Who "Remind everyone who hasn't signed" would email, and how. Admin only. Sends nothing. */
export const GET: APIRoute = route(async (ctx) => {
  requireSiteAdmin(ctx);
  const plan = await loadReminderPlan();
  return json({
    rows: plan.rows.map((r) => ({
      name: r.name,
      email: r.email,
      doc: r.doc,
      action: r.action,
    })),
    justMailed: plan.justMailed.map((s) => ({
      name: s.name,
      doc: s.doc,
      mailedAt: s.mailedAt.toISOString(),
    })),
    noEmail: plan.noEmail,
  });
});
