import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { CLASSIC_HOME, getCanonicalUrl, getPageHead, PAGES, PARTY_ROUTES, SITE_ORIGIN } from '../src/siteMetadata.js';

// React pages. / is the hallway page unless CLASSIC_HOME brings the old homepage back.
const routes = Object.keys(PAGES).filter((route) => !PARTY_ROUTES.includes(route));
const headings = {
  '/': 'From business problems to',
  '/clean': 'From business problems to',
  '/work': 'Selected work.',
  '/work/buildcore': 'From procurement to an integrated business operations platform.',
  '/work/platform-migration': 'Migrating a live B2B platform to serverless AWS',
};
const titles = new Set();
const descriptions = new Set();
const shareImages = new Set();
const isPreview = Boolean(process.env.CONTEXT && process.env.CONTEXT !== 'production');
const hostConfig = await readFile('netlify.toml', 'utf8');

function readMeta(html, kind, key) {
  return [...html.matchAll(/<meta (?:data-route-head )?(name|property)="([^"]+)" content="([^"]*)">/g)]
    .find((match) => match[1] === kind && match[2] === key)?.[3];
}

/** A 1200 by 630 first-party PNG, the same for Open Graph and X, with alt text. Returns its URL. */
async function checkShareImage(html, route) {
  const image = readMeta(html, 'property', 'og:image');
  assert.equal(new URL(image).origin, SITE_ORIGIN, 'Share images must be absolute and first party: ' + route);
  assert.equal(readMeta(html, 'name', 'twitter:image'), image);
  assert.equal(readMeta(html, 'name', 'twitter:card'), 'summary_large_image');
  assert(readMeta(html, 'property', 'og:image:alt') && readMeta(html, 'name', 'twitter:image:alt'));
  assert(readMeta(html, 'property', 'og:title') && readMeta(html, 'property', 'og:description') && readMeta(html, 'property', 'og:url'));
  assert.equal(readMeta(html, 'property', 'og:image:width'), '1200');
  assert.equal(readMeta(html, 'property', 'og:image:height'), '630');
  const png = await readFile('dist' + new URL(image).pathname);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  assert(png.length < 1_000_000, 'Share image over 1 MB: ' + image);
  return image;
}

for (const route of routes) {
  const html = await readFile('dist' + (route === '/' ? '' : route) + '/index.html', 'utf8');
  const url = getCanonicalUrl(route);
  const { title, structuredData } = getPageHead(route, isPreview);
  assert.deepEqual([...html.matchAll(/<title>(.*?)<\/title>/g)].map((match) => match[1]), [title], route);
  assert(!titles.has(title), 'Duplicate title on ' + route);
  titles.add(title);
  const description = readMeta(html, 'name', 'description');
  assert(description?.trim() && !descriptions.has(description), 'Missing or duplicate description on ' + route);
  descriptions.add(description);
  assert(html.includes('rel="canonical" href="' + url + '"'), 'Missing canonical on ' + route);
  assert.equal(readMeta(html, 'property', 'og:url'), url);
  assert.equal(readMeta(html, 'name', 'robots'), isPreview ? 'noindex' : 'index, follow');
  assert.equal(html.includes('<html lang="en" data-preview>'), isPreview);
  assert(html.includes('id="main-content"') && html.includes(headings[route]), 'Missing prerendered content on ' + route);
  assert(html.includes('href="/work') && html.includes('href="mailto:'), 'Missing prerendered links on ' + route);

  const image = await checkShareImage(html, route);
  assert(!shareImages.has(image), 'Duplicate sharing image on ' + route);
  shareImages.add(image);

  const scripts = [...html.matchAll(/<script type="application\/ld\+json" data-route-head>(.*?)<\/script>/gs)];
  assert.equal(scripts.length, 1, 'Expected one JSON-LD script on ' + route);
  const graph = JSON.parse(scripts[0][1]);
  assert.deepEqual(graph, structuredData);
  assert.equal(graph['@context'], 'https://schema.org');
  const ids = new Set(graph['@graph'].map((node) => node['@id']));
  assert.equal(ids.size, graph['@graph'].length, 'Duplicate entity IDs');
  for (const node of graph['@graph']) {
    assert.equal(new URL(node['@id']).origin, SITE_ORIGIN);
    for (const value of Object.values(node)) {
      if (value && typeof value === 'object' && !Array.isArray(value) && '@id' in value) {
        assert(ids.has(value['@id']), 'Unresolved entity reference on ' + route);
      }
    }
  }
  const find = (type) => graph['@graph'].find((node) => node['@type'] === type);
  assert.equal(find('Person')['@id'], SITE_ORIGIN + '/#person');
  assert.equal(find('WebSite')['@id'], SITE_ORIGIN + '/#website');
  assert.equal(new Set(find('Person').sameAs).size, 2);
  assert(find('Person').sameAs.every((profile) => new URL(profile).protocol === 'https:'));
  if (route === '/' || route === '/clean') {
    assert.equal(find('ProfilePage').mainEntity['@id'], find('Person')['@id']);
    assert(!find('BreadcrumbList'));
  } else {
    const breadcrumbs = find('BreadcrumbList').itemListElement;
    assert(breadcrumbs.length > 1);
    assert.deepEqual(breadcrumbs.map(({ position }) => position), breadcrumbs.map((_, index) => index + 1));
    assert.equal(breadcrumbs.at(-1).item, url);
    if (route === '/work') assert.equal(find('CollectionPage').url, url);
    else {
      assert.equal(find('Article').url, url);
      assert.equal(find('Article').author['@id'], find('Person')['@id']);
      assert.equal(find('Article').image, image);
    }
  }

  const themeScript = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert(themeScript, 'Missing initial theme script');
  const digest = createHash('sha256').update(themeScript).digest('base64');
  assert(hostConfig.includes("'sha256-" + digest + "'"), 'Theme script must be permitted by the hosting CSP hash');
}

// ---- /clean: the old homepage, with a way to each of the hallway's other pages ----
{
  const html = await readFile('dist/clean/index.html', 'utf8');
  const links = (label) => [...html.matchAll(/<a\b([^>]*)>([^<]*)<\/a>/g)].filter(([, , text]) => text.trim() === label);
  // In the header, and in the menu too, where it goes on the narrowest phones.
  assert(links('full on party').length >= 1 && links('full on party').every(([, attributes]) => /\bhref="\/party"/.test(attributes)), '/clean needs a full on party link');
  // In the header on wide screens, in the menu on phones.
  assert(links('plain text').length >= 1 && links('plain text').every(([, attributes]) => attributes.includes('href="/simple"')), '/clean needs a plain text link');
  assert(html.includes('<style>@view-transition { navigation: auto; }</style>'), '/clean must opt into the door fade');
  // The sections the old /clean had keep landing: #intro, #buildcore, #projects, #stack, #approach, #contact.
  for (const id of ['intro', 'buildcore', 'projects', 'stack', 'approach', 'contact', 'work', 'now']) {
    assert(html.includes('id="' + id + '"'), '/clean is missing #' + id);
  }
  assert(!html.includes('\u2014'), 'Em dash on /clean');
  assert(html.includes('Over three years, across two contracts with the same client'));
  // Everything it loads up front, and the larger of the two screenshots.
  let bytes = Buffer.byteLength(html);
  const files = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1]);
  for (const file of files) {
    const source = await readFile('dist' + file, 'utf8');
    bytes += Buffer.byteLength(source);
    assert.doesNotMatch(source, /michroma|saira|#1426d9/i, 'Party styling in ' + file);
    if (file.endsWith('.css')) {
      for (const [, font] of source.matchAll(/url\((\/assets\/[^)]+\.woff2)\)/g)) bytes += (await readFile('dist' + font)).length;
    }
  }
  bytes += (await readFile('dist/images/buildcore-dashboard.webp')).length;
  const cleanLimit = 550_000;
  assert(bytes < cleanLimit, '/clean exceeds ' + cleanLimit + ' bytes: ' + bytes);
  console.log('/clean loads at most ' + bytes + ' bytes.');
}

// ---- the hallway and party: / and /party ----
const partyLimit = 1_000_000;
const hallwayHtml = {};
for (const route of PARTY_ROUTES) {
  const html = await readFile('dist' + (route === '/' ? '' : route) + '/index.html', 'utf8');
  hallwayHtml[route] = html;
  const head = getPageHead(route, isPreview);
  assert(html.includes('<title>' + head.title + '</title>'), 'Missing title on ' + route);
  assert(!titles.has(head.title), 'Duplicate title on ' + route);
  titles.add(head.title);
  const description = readMeta(html, 'name', 'description');
  assert(description?.trim() && !descriptions.has(description), 'Missing or duplicate description on ' + route);
  descriptions.add(description);
  // /party is the same page as /: search engines are pointed at /.
  assert(html.includes('rel="canonical" href="' + getCanonicalUrl(CLASSIC_HOME ? route : '/') + '"'), 'Missing canonical on ' + route);
  const scripts = [...html.matchAll(/<script type="application\/ld\+json" data-route-head>(.*?)<\/script>/gs)];
  assert.equal(scripts.length, 1, 'Expected one JSON-LD script on ' + route);
  assert.equal(JSON.parse(scripts[0][1])['@graph'].find((node) => node['@type'] === 'Person')['@id'], SITE_ORIGIN + '/#person');
  await checkShareImage(html, route);
  assert.equal(readMeta(html, 'name', 'robots'), isPreview ? 'noindex' : 'index, follow');
  assert(html.includes('<h1>Alex Bilba</h1>') && html.includes('href="/simple"') && html.includes('href="/clean"'), 'Hallway content missing on ' + route);
  assert(html.includes('viewport-fit=cover'), 'Hallway needs viewport-fit=cover for the bar safe area');
  // No React, no inline script (the CSP allows only the theme script's hash).
  assert.doesNotMatch(html, /\/assets\/index-[^"']+\.js|<script(?![^>]*\b(?:src=|type="application\/ld\+json"))[^>]*>/);
}
const pageBody = (html) => html.slice(html.indexOf('<body'));
if (!CLASSIC_HOME) assert.equal(pageBody(hallwayHtml['/']), pageBody(hallwayHtml['/party']), '/ and /party should be the same page apart from the head');

// The party's weight: the hallway's files plus every chunk it can load (the club), before real music.
{
  const html = hallwayHtml['/party'];
  const files = new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1]));
  const queue = [...files];
  while (queue.length) {
    const file = queue.pop();
    if (!file.endsWith('.js')) continue;
    const source = await readFile('dist' + file, 'utf8');
    for (const [, name] of source.matchAll(/["'(]\.?\/?(?:assets\/)?([\w.-]+\.(?:js|css))["')]/g)) {
      const path = '/assets/' + name;
      if (!files.has(path) && (await readdir('dist/assets')).includes(name)) {
        files.add(path);
        queue.push(path);
      }
    }
  }
  let bytes = Buffer.byteLength(html);
  for (const file of files) {
    const data = await readFile('dist' + file);
    bytes += data.length;
    assert.doesNotMatch(data.toString(), /react\.dev\/errors|Symbol\.for\(["']react\.element/, 'The party must not load React: ' + file);
  }
  assert(bytes < partyLimit, 'The party exceeds ' + partyLimit + ' bytes: ' + bytes);
  console.log('/party loads at most ' + bytes + ' bytes in ' + files.size + ' files (hallway, then the club).');
}

// Inspect every emitted page and keep lab files out of the build.
{
  const all = await readdir('dist', { recursive: true });
  for (const file of all.filter(name => name.endsWith('.html'))) {
    const html = await readFile('dist/' + file, 'utf8');
    const title = html.match(/<title>([^<]+)<\/title>/i)?.[1];
    assert(title, 'Missing title in ' + file);
    assert.doesNotMatch(title, /—|Designed version/i, file);
    for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
      if (/\b(?:name|property)=["'](?:og|twitter):title["']/i.test(tag)) {
        assert.equal(tag.match(/\bcontent=["']([^"']*)["']/i)?.[1], title, file);
      }
    }
  }
  assert(!all.some((file) => /(^|\/)lab(\/|$)/.test(file)), 'A lab page reached dist');
  for (const file of all.filter((name) => name.endsWith('.js'))) {
    const source = await readFile('dist/' + file, 'utf8');
    assert.doesNotMatch(source, /\/src\/lab\/|sampleLuminance\(/, 'Lab code in ' + file);
  }
}

async function verifyStaticPayload(route, html, limit) {
  const visited = new Set();
  const sizes = { html: Buffer.byteLength(html), css: 0, js: 0, fonts: 0, other: 0 };
  const faces = [];
  const fontDeclarations = [];
  // Library markers, not words: page copy may say "three years".
  const forbidden = /three\.module|three\.core|from\s*["']three["']|WebGLRenderer|AudioContext|react-dom|react[./-](?:production|development|jsx|min)|\/assets\/index-[^"']+\.js/i;

  async function asset(reference, base) {
    if (reference.startsWith('#') || reference.startsWith('data:')) return;
    const url = new URL(reference, base);
    assert.equal(url.origin, SITE_ORIGIN, 'Unexpected external asset: ' + url.href);
    if (visited.has(url.pathname)) return;
    visited.add(url.pathname);
    const data = await readFile('dist' + url.pathname);
    const category = /\.(?:woff2?|ttf|otf)$/i.test(url.pathname) ? 'fonts'
      : url.pathname.endsWith('.css') ? 'css' : url.pathname.endsWith('.js') ? 'js' : 'other';
    sizes[category] += data.length;
    const source = data.toString();
    assert.doesNotMatch(url.pathname + '\n' + source, forbidden);
    if (url.pathname.endsWith('.css')) await cssAssets(source, url);
    if (url.pathname.endsWith('.js')) {
      // Page scripts are standalone. New module imports would also need measuring.
      assert.doesNotMatch(source, /\bimport\s*[(\s"'{}*]/);
    }
  }

  async function cssAssets(css, base) {
    // A font-face declaration alone does not trigger a download.
    const rules = css.replace(/@font-face\s*\{([^}]+)\}/gi, (_, face) => {
      faces.push({ face, base });
      return '';
    });
    for (const [, value] of rules.matchAll(/(?:^|[;{])\s*font(?:-family)?\s*:\s*([^;}]+)/gi)) {
      fontDeclarations.push(value);
    }
    for (const [, ref] of rules.matchAll(/(?:url\(\s*|@import\s+(?=["']))["']?([^"'\s)]+)/gi)) {
      await asset(ref, base);
    }
  }

  const base = getCanonicalUrl(route);
  assert.doesNotMatch(html, forbidden);
  assert.doesNotMatch(html, /<(?:audio|video|iframe|object|embed)\b|<script\b(?![^>]*\b(?:src=|type="application\/ld\+json"))/i);
  for (const [tag] of html.matchAll(/<(?:script|link|img|source|image|use)\b[^>]*>/gi)) {
    if (/\brel=["']canonical["']/i.test(tag)) continue;
    for (const [, ref] of tag.matchAll(/\b(?:src|href)=["']([^"']+)["']/gi)) await asset(ref, base);
    for (const [, list] of tag.matchAll(/\bsrcset=["']([^"']+)["']/gi)) {
      for (const candidate of list.split(',')) await asset(candidate.trim().split(/\s+/)[0], base);
    }
  }
  for (const [, css] of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) await cssAssets(css, base);
  for (const { face, base: faceBase } of faces) {
    const family = face.match(/font-family\s*:\s*['"]?([^;'"}]+)['"]?/i)?.[1].trim();
    assert(family, 'Missing font-face family');
    if (fontDeclarations.some(value => value.split(/[,"'\s]+/).includes(family))) {
      for (const [, ref] of face.matchAll(/url\(\s*["']?([^"'\s)]+)/gi)) await asset(ref, faceBase);
    }
  }
  if (route === '/simple') {
    assert.equal(faces.length, 0, '/simple must use system fonts');
    assert.equal(sizes.fonts, 0, '/simple must not request fonts');
  }
  const bytes = Object.values(sizes).reduce((sum, size) => sum + size, 0);
  assert(bytes < limit, route + ' exceeded its byte limit: ' + bytes);
  console.log(route + ' loads ' + bytes + ' bytes.', sizes);
}

for (const name of ['michroma-400.woff2', 'saira-400.woff2', 'saira-600.woff2', 'doto-900.woff2',
  'OFL-michroma.txt', 'OFL-saira.txt', 'OFL-doto.txt']) {
  const file = await readFile('dist/fonts/' + name);
  assert(file.length > 0, 'Empty font asset: ' + name);
  if (name.endsWith('.woff2')) {
    assert.equal(file.toString('ascii', 0, 4), 'wOF2', name);
    console.log(name + ' weighs ' + file.length + ' bytes.');
  }
}

const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true },
});
try {
  const { site, sectionIds } = await server.ssrLoadModule('/src/content/site.ts');
  const { staticPages } = await server.ssrLoadModule('/src/pages/static-entry.ts');
  const { renderSimplePage } = await server.ssrLoadModule('/src/pages/simple/render.ts');
  const options = { roleHistory: true, origin: SITE_ORIGIN };
  const withHistory = renderSimplePage(options);
  for (const [route, meta] of Object.entries(staticPages)) {
    const html = await readFile('dist' + route + '/index.html', 'utf8');
    assert(html.includes('<title>' + meta.title + '</title>'));
    assert(html.includes('<meta name="description" content="' + meta.description + '">'));
    // /simple is the same words as /clean: it points search engines there, and only /clean is in the sitemap.
    assert(html.includes('<link rel="canonical" href="' + getCanonicalUrl(meta.canonical) + '">'), 'Canonical on ' + route);
    assert.equal(meta.canonical, route === '/simple' ? '/clean' : route);
    assert(!titles.has(meta.title) && !descriptions.has(meta.description), 'Duplicate title or description on ' + route);
    titles.add(meta.title);
    descriptions.add(meta.description);
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)?.[1] ?? '{}');
    assert.equal(graph['@graph']?.find((node) => node['@type'] === 'Person')?.['@id'], SITE_ORIGIN + '/#person', 'Person on ' + route);
    await checkShareImage(html, route);
    assert.deepEqual([...html.matchAll(/<section id="([^"]+)"/g)].map(m => m[1]), sectionIds);
    for (const role of site.roles) {
      assert(!html.includes(role.title));
      for (const field of Object.values(role)) assert(withHistory.includes(field));
    }
    await verifyStaticPayload(route, html, 50_000);
    if (meta.canonical === route) routes.push(route);
  }
} finally {
  await server.close();
}

const missing = await readFile('dist/404.html', 'utf8');
assert(missing.includes('Page unavailable.') && missing.includes('content="noindex"') && missing.includes('href="/"'));
assert(!missing.includes('rel="canonical"') && !missing.includes('application/ld+json'));
const sitemap = await readFile('dist/sitemap.xml', 'utf8');
const sitemapRoutes = [...(CLASSIC_HOME ? [] : ['/']), ...routes];
assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]), sitemapRoutes.map(getCanonicalUrl));
const robots = await readFile('dist/robots.txt', 'utf8');
assert(robots.includes('Allow: /') && robots.includes('Sitemap: ' + SITE_ORIGIN + '/sitemap.xml'));
// No em dashes in any title or description.
for (const text of [...titles, ...descriptions]) assert(!text.includes('\u2014'), 'Em dash in: ' + text);
// Production carries no noindex anywhere but the 404 page; a preview carries it everywhere.
for (const file of (await readdir('dist', { recursive: true })).filter((name) => name.endsWith('.html'))) {
  const html = await readFile('dist/' + file, 'utf8');
  if (file === '404.html') continue;
  assert.equal(/content="noindex"/.test(html), isPreview && !/^simple\//.test(file), 'Indexing directive on ' + file);
}
const previewHeaders = await readFile('dist/_headers', 'utf8').catch(() => '');
assert.equal(previewHeaders.includes('X-Robots-Tag: noindex'), isPreview, 'Previews, and only previews, send X-Robots-Tag: noindex');
console.log('Verified prerendered pages, unique metadata, JSON-LD, sharing images, CSP hash, 404 and indexing directives (' + (isPreview ? 'preview' : 'production') + ').');
