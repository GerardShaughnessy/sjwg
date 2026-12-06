// @ts-check
import { defineConfig } from 'astro/config';
import netlify from '@astrojs/netlify';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

/** Routes that are private or per-visitor and must stay out of the sitemap. */
const PRIVATE =
  /\/(portal|login|forgot-password|reset-password|invite|request\/track|donate\/thank-you|unsubscribe|api|christmas|documents\/tradesman-agreement|documents\/tradesman-waiver)(\/|$)/;

// When a real domain exists, set `site` so canonical URLs and the sitemap are correct.
const SITE = process.env.PUBLIC_SITE_URL?.startsWith('https://')
  ? process.env.PUBLIC_SITE_URL
  : 'https://sjwg.netlify.app';

/** Public pages rendered on request, which the sitemap cannot find on its own. */
const SSR_PUBLIC_PAGES = ['/sponsors/'].map((path) => new URL(path, SITE).href);

export default defineConfig({
  site: SITE,
  // Public pages are prerendered. Routes that export `prerender = false`
  // (portal, auth, api) run on demand in one Netlify function.
  output: 'static',
  // The same cross-site form check runs in src/middleware.ts (origin-check.ts),
  // which lets RFC 8058 one-click unsubscribe through on a signed link.
  security: { checkOrigin: false },
  adapter: netlify({ imageCDN: false }),
  integrations: [
    react(),
    sitemap({ filter: (page) => !PRIVATE.test(page), customPages: SSR_PUBLIC_PAGES }),
  ],
  vite: {
    plugins: [tailwindcss()],
    // Older iPhones (iOS 14 and up) still run the page scripts.
    build: { target: ['safari14'] },
    // Pre-bundle the auth client so dev never serves a stale optimized dep for it.
    optimizeDeps: { include: ['@neondatabase/auth'] },
  },
});
