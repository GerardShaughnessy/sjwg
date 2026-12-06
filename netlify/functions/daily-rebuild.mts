import type { Config } from '@netlify/functions';
import { requestRebuild } from '../../src/server/build-hook';

/**
 * Daily, just after midnight in St. Louis: rebuild the prerendered pages so
 * "Coming up" lists and date-based banners move on even when no content changed.
 */
export default async () => {
  const outcome = await requestRebuild('daily date refresh');
  console.log(`[daily-rebuild] ${outcome}`);
  return new Response(outcome);
};

export const config: Config = { schedule: '5 6 * * *' };
