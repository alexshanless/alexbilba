import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { PAGES, PARTY_ROUTES, STATIC_ROUTES } from './src/siteMetadata.js';

function staticPreview() {
  return {
    name: 'portfolio-static-preview',
    configurePreviewServer(server) {
      const knownFiles = new Set(['/404.html']);
      const routes = [...new Set([...Object.keys(PAGES), ...STATIC_ROUTES, ...PARTY_ROUTES])];
      for (const path of routes) {
        knownFiles.add(path === '/' ? '/index.html' : path + '/index.html');
      }

      server.middlewares.use((request, _response, next) => {
        const url = new URL(request.url, 'http://localhost');
        const path = url.pathname.replace(/\/+$/, '') || '/';
        if (routes.includes(path)) {
          request.url = (path === '/' ? '/index.html' : path + '/index.html') + url.search;
        }
        next();
      });

      return () => {
        server.middlewares.use(async (request, response, next) => {
          const { pathname } = new URL(request.url, 'http://localhost');
          if (knownFiles.has(pathname) || !request.headers.accept?.includes('text/html') ||
              (request.method !== 'GET' && request.method !== 'HEAD')) {
            next();
            return;
          }
          try {
            const page = await readFile(join(server.config.root, server.config.build.outDir, '404.html'));
            response.statusCode = 404;
            for (const [name, value] of Object.entries(server.config.preview.headers ?? {})) {
              response.setHeader(name, value);
            }
            response.setHeader('Content-Type', 'text/html; charset=utf-8');
            response.end(request.method === 'HEAD' ? undefined : page);
          } catch (error) {
            next(error);
          }
        });
      };
    },
  };
}

// Dev-only lab pages live in lab/<name>/index.html. The build never reads them,
// so they never ship. This sends /lab/club to /lab/club/ in dev, and serves the
// hallway page at / and /party as the build does.
function devLabs() {
  return {
    name: 'portfolio-dev-labs',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url, 'http://localhost');
        const route = url.pathname.replace(/\/+$/, '') || '/';
        if (PARTY_ROUTES.includes(route) && request.headers.accept?.includes('text/html')) {
          request.url = '/hallway.html' + url.search;
          return next();
        }
        if (/^\/lab\/[\w-]+$/.test(url.pathname)) {
          response.statusCode = 302;
          response.setHeader('Location', url.pathname + '/' + url.search);
          response.end();
          return;
        }
        next();
      });
    },
  };
}

function devStaticPages() {
  return {
    name: 'portfolio-dev-static-pages',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const route = new URL(request.url, 'http://localhost').pathname.replace(/\/+$/, '');
        if (route === '/simple/copy.js') request.url = '/src/pages/simple/copy.ts';
        if (route === '/clean/skin.js') {
          // A classic script, as in the build: bundle it so it has no imports.
          const { build } = await import('esbuild');
          const result = await build({ entryPoints: ['src/pages/clean/skin.ts'], bundle: true, format: 'iife', write: false });
          response.setHeader('Content-Type', 'text/javascript; charset=utf-8');
          response.end(result.outputFiles[0].text);
          return;
        }
        if (!['GET', 'HEAD'].includes(request.method) || !STATIC_ROUTES.includes(route)) return next();
        try {
          const { renderStaticPage } = await server.ssrLoadModule('/src/pages/static-entry.ts');
          response.setHeader('Content-Type', 'text/html; charset=utf-8');
          response.end(request.method === 'HEAD' ? undefined : renderStaticPage(route));
        } catch (error) {
          next(error);
        }
      });
    },
  };
}

export default defineConfig(({ isPreview }) => ({
  appType: isPreview ? 'mpa' : 'spa',
  plugins: [react(), staticPreview(), devLabs(), devStaticPages()],
}));
