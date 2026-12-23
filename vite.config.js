import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { PAGES } from './src/siteMetadata.js';

function staticPreview() {
  return {
    name: 'portfolio-static-preview',
    configurePreviewServer(server) {
      const knownFiles = new Set(['/404.html']);
      for (const path of Object.keys(PAGES)) {
        knownFiles.add(path === '/' ? '/index.html' : path + '/index.html');
      }

      server.middlewares.use((request, _response, next) => {
        const url = new URL(request.url, 'http://localhost');
        const path = url.pathname.replace(/\/+$/, '') || '/';
        if (Object.hasOwn(PAGES, path)) {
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

// Dev-only lab pages live in lab/<name>/index.html. The build only reads the root
// index.html, so they never ship. This sends /lab/drive to /lab/drive/ in dev.
function devLabs() {
  return {
    name: 'portfolio-dev-labs',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url, 'http://localhost');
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

export default defineConfig(({ isPreview }) => ({
  appType: isPreview ? 'mpa' : 'spa',
  plugins: [react(), staticPreview(), devLabs()],
}));
