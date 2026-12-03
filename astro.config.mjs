import { defineConfig } from 'astro/config';

// Canonical, OG and sitemap URLs. SITE_URL overrides it (e.g. preview hosts).
const site = process.env.SITE_URL || 'https://jaroslavzapletal.com';

export default defineConfig({
  site,
  devToolbar: { enabled: false },
  // One small page: inline CSS so first paint needs no extra request.
  build: { inlineStylesheets: 'always' },
});
