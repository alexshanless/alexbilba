import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build as esbuild } from 'esbuild';
import { build } from 'vite';
import { CLASSIC_HOME, getCanonicalUrl, getPageHead, PAGES, PARTY_ROUTES, serializeJsonLd, SITE_ORIGIN } from '../src/siteMetadata.js';

await build({
  build: {
    rollupOptions: {
      input: { index: 'index.html', hallway: 'hallway.html', copy: 'src/pages/simple/copy.ts' },
      output: {
        entryFileNames: chunk => ({ copy: 'simple/copy.js' })[chunk.name] ?? 'assets/[name]-[hash].js',
      },
    },
  },
});

// /clean's skin script is a classic script that runs before first paint, so it
// must be one file with no imports. Rollup would share the skin code with the
// party as a chunk; esbuild bundles it on its own, as the dev server does.
await esbuild({
  entryPoints: ['src/pages/clean/skin.ts'],
  bundle: true,
  format: 'iife',
  minify: true,
  outfile: 'dist/clean/skin.js',
  logLevel: 'warning',
});

const cacheDirectory = 'node_modules/.cache';
await mkdir(cacheDirectory, { recursive: true });
const serverDirectory = await mkdtemp(join(cacheDirectory, 'portfolio-ssr-'));
const outputDirectory = 'dist';
const isPreview = Boolean(process.env.CONTEXT && process.env.CONTEXT !== 'production');

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

try {
  await build({
    build: {
      ssr: true,
      outDir: serverDirectory,
      rollupOptions: {
        input: { render: 'src/entry-server.jsx', static: 'src/pages/static-entry.ts' },
        output: { entryFileNames: '[name].mjs' },
      },
    },
  });

  const { render } = await import(pathToFileURL(join(serverDirectory, 'render.mjs')));
  const template = await readFile(join(outputDirectory, 'index.html'), 'utf8');
  const headMarker = /<!-- route-head:start -->[\s\S]*?<!-- route-head:end -->/;
  const rootMarker = '<div id="root"></div>';
  if (!headMarker.test(template) || !template.includes(rootMarker)) {
    throw new Error('The Vite HTML output is missing a prerender marker.');
  }

  function routeHead(path) {
    const { title, tags, structuredData } = getPageHead(path, isPreview);
    return [
      `<title>${escapeHtml(title)}</title>`,
      ...tags.map(([tag, values]) => {
        const attributes = Object.entries(values).map(([key, value]) => `${key}="${escapeHtml(value)}"`);
        return `<${tag} data-route-head ${attributes.join(' ')}>`;
      }),
      ...(structuredData ? [`<script type="application/ld+json" data-route-head>${serializeJsonLd(structuredData)}</script>`] : []),
    ].join('\n    ');
  }

  // React renders /work and the case studies (and the old homepage, if CLASSIC_HOME).
  const reactRoutes = Object.keys(PAGES).filter((path) => !PARTY_ROUTES.includes(path));
  const routes = [...reactRoutes];
  for (const path of [...reactRoutes, '/404']) {
    const head = routeHead(path);

    const html = template
      .replace('<html lang="en">', isPreview ? '<html lang="en" data-preview>' : '<html lang="en">')
      .replace(headMarker, () => head)
      .replace(rootMarker, () => `<div id="root">${render(path)}</div>`);
    const destination = path === '/404'
      ? join(outputDirectory, '404.html')
      : join(outputDirectory, path.slice(1), 'index.html');

    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, html);
  }

  // The hallway page serves / and /party. /party shows the hallway first (the
  // browser needs a click before sound) and points search engines at /.
  const hallway = await readFile(join(outputDirectory, 'hallway.html'), 'utf8');
  if (!headMarker.test(hallway)) throw new Error('hallway.html is missing the route-head marker.');
  for (const path of PARTY_ROUTES) {
    const html = hallway
      .replace('<html lang="en">', isPreview ? '<html lang="en" data-preview>' : '<html lang="en">')
      .replace(headMarker, () => routeHead(path));
    const destination = join(outputDirectory, path === '/' ? '' : path.slice(1), 'index.html');
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, html);
  }
  await rm(join(outputDirectory, 'hallway.html'));
  if (!CLASSIC_HOME) routes.unshift('/');

  const { renderStaticPage, staticPages } = await import(pathToFileURL(join(serverDirectory, 'static.mjs')));
  for (const route of Object.keys(staticPages)) {
    const destination = join(outputDirectory, route.slice(1), 'index.html');
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, renderStaticPage(route));
    // The sitemap lists canonical pages only: /simple points at /clean.
    if (staticPages[route].canonical === route) routes.push(route);
  }

  const urls = routes.map((path) => `  <url><loc>${escapeHtml(getCanonicalUrl(path))}</loc></url>`);
  await writeFile(join(outputDirectory, 'sitemap.xml'), [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n'));
  await writeFile(join(outputDirectory, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`);
  // Deploy previews: keep every page and file out of search results.
  if (isPreview) await writeFile(join(outputDirectory, '_headers'), '/*\n  X-Robots-Tag: noindex\n');
  console.log(`Prerendered ${routes.length} public pages, a 404 page, sitemap.xml, and robots.txt.`);
} finally {
  await rm(serverDirectory, { recursive: true, force: true });
}
