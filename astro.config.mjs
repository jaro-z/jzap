import { defineConfig } from 'astro/config';

// SITE_URL wins (custom domain / other hosts); on Vercel the production URL is automatic.
// With neither, canonical and OG URL tags are omitted rather than pointing at localhost.
const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const site = process.env.SITE_URL || (vercelHost ? `https://${vercelHost}` : undefined);

export default defineConfig({
  site,
  devToolbar: { enabled: false },
  // One small page: inline CSS so first paint needs no extra request.
  build: { inlineStylesheets: 'always' },
});
