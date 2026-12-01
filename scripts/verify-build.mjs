import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getCanonicalUrl, getPageHead, PAGES, SITE_ORIGIN } from '../src/siteMetadata.js';

const routes = Object.keys(PAGES);
const headings = [
  'From business problems to',
  'Selected work.',
  'From procurement to an integrated business operations platform.',
  'Migrating a live B2B platform to serverless AWS',
];

for (const [index, route] of routes.entries()) {
  const html = await readFile('dist' + (route === '/' ? '' : route) + '/index.html', 'utf8');
  const { title } = getPageHead(route);
  assert(html.includes('<title>' + title + '</title>'), 'Missing title on ' + route);
  assert(html.includes('rel="canonical" href="' + getCanonicalUrl(route) + '"'), 'Missing canonical on ' + route);
  assert(html.includes('property="og:image"') && html.includes('name="twitter:description"'), 'Missing share metadata on ' + route);
  assert(html.includes('id="main-content"') && html.includes(headings[index]), 'Missing prerendered content on ' + route);
}

const missing = await readFile('dist/404.html', 'utf8');
assert(missing.includes('Page unavailable.') && missing.includes('content="noindex"'), 'Missing noindex 404 page');
assert(!missing.includes('rel="canonical"'), 'The 404 page must have no canonical');
const sitemap = await readFile('dist/sitemap.xml', 'utf8');
assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]), routes.map(getCanonicalUrl));
const robots = await readFile('dist/robots.txt', 'utf8');
assert(robots.includes('Sitemap: ' + SITE_ORIGIN + '/sitemap.xml'));
console.log('Verified four prerendered routes, share metadata, sitemap, robots.txt, and the 404 page.');
