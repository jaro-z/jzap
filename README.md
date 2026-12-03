# jzap

Personal site of Jaroslav Zapletal. Astro static site, no framework JS; effects are small vanilla TS modules.

## Develop

```sh
nvm use          # Node 22.23.4+ (Astro 7 refuses older 22.x)
npm install
npm run dev      # http://localhost:3000 (respects $PORT)
npm run build    # type-check + static build into dist/
npm run preview
```

Content (projects, links, email) lives in `src/data/content.ts`.

## Deploy (Vercel)

Import the repo at vercel.com/new (framework auto-detected as Astro, no config needed), or run `vercel --prod`.
Absolute OG/canonical URLs use `VERCEL_PROJECT_PRODUCTION_URL` automatically. On a custom domain or another host, set `SITE_URL=https://yourdomain` at build time.
