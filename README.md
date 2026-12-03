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

## Deploy (GitHub Pages)

Every push to `main` builds and publishes via `.github/workflows/deploy.yml`.
Custom domain: `jaroslavzapletal.com` (`public/CNAME`), DNS at GoDaddy:

- A `@` -> 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153
- CNAME `www` -> `jaro-z.github.io`
