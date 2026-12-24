import { site } from '../../content/site';
import { getStaticHead, getStaticPages, serializeJsonLd } from '../../siteMetadata.js';

export function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function documentHtml(route: '/simple' | '/clean', _origin: string, css: string, body: string, head = ''): string {
  const page = getStaticPages(site)[route];
  const { title, description } = page;
  const meta = getStaticHead(route, page);
  const tags = meta.tags.map(([tag, values]) => `<${tag} ${Object.entries(values).map(([k, v]) => `${k}="${escapeHtml(v)}"`).join(' ')}>`).join('\n');
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${escapeHtml(meta.url)}">
${tags}
<script type="application/ld+json">${serializeJsonLd(meta.structuredData)}</script>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>${css}</style>${head}
</head><body>${body}</body></html>`;
}
