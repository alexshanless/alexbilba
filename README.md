# Alex Bilba’s portfolio

A React and Vite portfolio for [alexbilba.com](https://alexbilba.com).

## Development

Use Node.js 22.12 or later. Netlify builds with Node 22.

```sh
npm ci
npm run dev
```

## Production build

```sh
npm run build
npm run verify
npm run lint
npm run preview
```

The build renders the homepage, Work page, and both BuildCore case studies to static HTML, then React hydrates their interactive features in the browser. Update `src/siteMetadata.js` and the route in `src/App.jsx` together when adding a public page. The same metadata drives the HTML, canonical links, social previews, and sitemap. The verification command checks the generated pages, sitemap, crawler instructions, and 404 page.

Netlify serves the files in `dist` and uses `404.html` for missing routes. The security and cache headers are in `netlify.toml`. Netlify provides HTTPS and HSTS. Deploy previews receive a `noindex` response header, and the build sets a `noindex` meta tag in nonproduction Netlify contexts.

JetBrains Mono is served from the site’s own build assets. Public portfolio images live under `public/images`, and Work card logo imports sit beside their project data in `src/redesign/workData.js`.

## Analytics

The existing Google Analytics 4 tag runs on the canonical production origin only. It uses GA4’s automatic pageview behavior. Use [GA4 DebugView](https://developers.google.com/analytics/devguides/collection/ga4/single-page-applications) after a release to confirm that first loads and client-side navigation each record a single pageview.
