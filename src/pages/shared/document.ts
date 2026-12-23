import { site } from '../../content/site';
import { getStaticPages } from '../../siteMetadata.js';

export function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function documentHtml(route: '/simple' | '/clean', origin: string, css: string, body: string, head = ''): string {
  const { title, description } = getStaticPages(site)[route];
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${escapeHtml(new URL(route + '/', origin).href)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>${css}</style>${head}
</head><body>${body}</body></html>`;
}
