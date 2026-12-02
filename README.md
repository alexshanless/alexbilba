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

## Security and privacy

- The release lockfile passed `npm audit --audit-level=low` with zero advisories. The merged PR #12 baseline reported 18. Repeat the audit after dependency updates because advisories can change.
- `netlify.toml` restricts executable scripts to the site, the Google tag origin, and one CSP hash for the theme bootstrap that runs before first paint. JSON-LD uses an inert data script. `style-src 'unsafe-inline'` currently permits the existing React style attributes. It also permits injected CSS if an HTML injection bug is introduced. Move the inline styles into classes before tightening that directive. The permitted Google script remains a third-party execution dependency.
- On `https://alexbilba.com` the app requests `https://www.googletagmanager.com/gtag/js` and the tag can send analytics events to Google Analytics collection endpoints. Local builds and Netlify previews leave the tag off. The theme preference uses first-party local storage. There is no consent prompt or approved privacy notice in the current application.
- A public privacy notice is appropriate if GA4 stays enabled. Google Analytics requires a posted policy that explains the service and any cookies or identifiers it uses. Review the property’s retention, advertising, and data-sharing settings, and choose whether consent or a jurisdiction-specific exception applies to the intended audience. If opt-in applies, block analytics until that choice is made. Consent Mode communicates a choice and requires a separate way to obtain it. Use the [GA4 terms, section 7](https://marketingplatform.google.com/about/analytics/terms/us/), [Google consent documentation](https://developers.google.com/tag-platform/security/concepts/consent-mode), and [ICO storage guidance](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/).

## Production release checklist

- [ ] Obtain owner approval for the release and the analytics disclosure and consent decision. Record the current successful production deploy in Netlify, then publish the approved revision from `main`. [Netlify production deploys](https://docs.netlify.com/deploy/deploy-types/production-deploy/)
- [ ] Confirm HTTPS and the canonical `https://alexbilba.com/` domain. Check alternate hosts and bare subpaths redirect as intended, canonical pages return 200, an unknown path returns 404, and all four share images return 200.
- [ ] Check the production robots directives allow indexing on the four public routes and the 404 has `noindex`. Verify the sitemap contains the canonical URLs and previews retain `noindex`.
- [ ] Spot-check CSP, HSTS, frame protection, `nosniff`, referrer and permissions policies, and immutable caching on a hashed asset.
- [ ] If analytics stays enabled, use GA4 DebugView to confirm one pageview per initial load or client-side route change. [Google SPA measurement guide](https://developers.google.com/analytics/devguides/collection/ga4/single-page-applications)
- [ ] Submit `https://alexbilba.com/sitemap.xml` in the verified Google Search Console property and check the Sitemaps report. [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
- [ ] If rollback is needed, open the recorded previous successful Netlify deploy, choose **Publish Deploy**, and recheck the canonical domain, status codes, and headers. Review auto-publishing before another production build supersedes it. [Netlify rollback instructions](https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/#rollbacks)
