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

Google Analytics 4 is disabled by default. Leave the Vite build flag `VITE_ENABLE_GA4` unset to keep it off. The disabled site does not load the tag, create or refresh analytics cookies, or send collection requests. Analytics cookies from earlier visits can persist until they expire or are cleared.

Before re-enabling GA4:

1. Approve and publish a privacy notice that explains GA4 and its cookie or identifier use. Review the property's retention, advertising, and data-sharing settings and the applicable consent requirements. Where opt-in is required, implement the consent choice and wait for it before loading the tag. [GA4 terms, section 7](https://marketingplatform.google.com/about/analytics/terms/us/) · [Google consent documentation](https://developers.google.com/tag-platform/security/concepts/consent-mode)
2. Update the Netlify CSP to allow the Google tag script and the collection endpoints needed by the approved configuration. Set `VITE_ENABLE_GA4=true` for the Netlify production build and rebuild. The loader also requires the canonical production origin, so deploy previews remain untracked.
3. Verify the tag, cookies, requests, and CSP in the browser under the approved consent behavior. Use [GA4 DebugView](https://developers.google.com/analytics/devguides/collection/ga4/single-page-applications) to check that initial loads and client-side navigation each record one pageview.

## Security and privacy

- The release lockfile passed `npm audit --audit-level=low` with zero advisories. The merged PR #12 baseline reported 18. Repeat the audit after dependency updates because advisories can change.
- `netlify.toml` restricts executable scripts to the site and one CSP hash for the theme bootstrap that runs before first paint. JSON-LD uses an inert data script. `style-src 'unsafe-inline'` currently permits the existing React style attributes. It also permits injected CSS if an HTML injection bug is introduced. Move the inline styles into classes before tightening that directive.
- The theme preference uses first-party local storage. The application currently has no consent prompt or approved analytics privacy notice.

## Production release checklist

- [ ] Obtain owner approval for the release. Record the current successful production deploy in Netlify, then publish the approved revision from `main`. [Netlify production deploys](https://docs.netlify.com/deploy/deploy-types/production-deploy/)
- [ ] Confirm HTTPS and the canonical `https://alexbilba.com/` domain. Check alternate hosts and bare subpaths redirect as intended, canonical pages return 200, an unknown path returns 404, and all four share images return 200.
- [ ] Check the production robots directives allow indexing on the four public routes and the 404 has `noindex`. Verify the sitemap contains the canonical URLs and previews retain `noindex`.
- [ ] Spot-check CSP, HSTS, frame protection, `nosniff`, referrer and permissions policies, and immutable caching on a hashed asset.
- [ ] Confirm GA4 stays disabled unless the re-enable requirements above have been completed and approved.
- [ ] Submit `https://alexbilba.com/sitemap.xml` in the verified Google Search Console property and check the Sitemaps report. [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
- [ ] If rollback is needed, open the recorded previous successful Netlify deploy, choose **Publish Deploy**, and recheck the canonical domain, status codes, and headers. Review auto-publishing before another production build supersedes it. [Netlify rollback instructions](https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/#rollbacks)
