import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { getCanonicalUrl, getPageHead, PAGES, serializeJsonLd, SITE_ORIGIN } from '../src/siteMetadata.js';

await build({
  build: {
    rollupOptions: {
      input: { index: 'index.html', copy: 'src/pages/simple/copy.ts', skin: 'src/pages/clean/skin.ts' },
      output: {
        entryFileNames: chunk => ({ copy: 'simple/copy.js', skin: 'clean/skin.js' })[chunk.name] ?? 'assets/[name]-[hash].js',
      },
    },
  },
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

  const routes = Object.keys(PAGES);
  for (const path of [...routes, '/404']) {
    const { title, tags, structuredData } = getPageHead(path, isPreview);
    const head = [
      `<title>${escapeHtml(title)}</title>`,
      ...tags.map(([tag, values]) => {
        const attributes = Object.entries(values).map(([key, value]) => `${key}="${escapeHtml(value)}"`);
        return `<${tag} data-route-head ${attributes.join(' ')}>`;
      }),
      ...(structuredData ? [`<script type="application/ld+json" data-route-head>${serializeJsonLd(structuredData)}</script>`] : []),
    ].join('\n    ');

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

  const { renderStaticPage, staticPages } = await import(pathToFileURL(join(serverDirectory, 'static.mjs')));
  for (const route of Object.keys(staticPages)) {
    const destination = join(outputDirectory, route.slice(1), 'index.html');
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, renderStaticPage(route));
    routes.push(route);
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
  console.log(`Prerendered ${routes.length} public pages, a 404 page, sitemap.xml, and robots.txt.`);
} finally {
  await rm(serverDirectory, { recursive: true, force: true });
}
