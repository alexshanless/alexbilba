import { site } from '../../content/site';
import type { RenderStaticPage } from '../types';
import { documentHtml, escapeHtml as e } from '../shared/document';
import { sectionBody } from '../shared/sections';

const css = `
:root { color-scheme: light dark; font: 1rem/1.6 system-ui, sans-serif; }
body { max-width: 680px; margin: auto; padding: 24px 20px 64px; }
p, h3 { margin: .5rem 0; }
section { margin: 2rem 0; }
h1, h2 { line-height: 1.2; }
a, button { display: inline-flex; align-items: center; min-height: 44px; min-width: 44px; }
.projects a { display: inline-block; }
.links, nav { display: flex; flex-wrap: wrap; gap: 0 1.25rem; }
[hidden] { display: none; }
:focus-visible { outline: 3px solid currentColor; outline-offset: 2px; }
textarea { width: 100%; height: 14em; }
`;

export const renderSimplePage: RenderStaticPage = ({ origin, roleHistory }) => {
  const { person, sections, roles } = site;
  const history = roleHistory ? `<section><h2>Role history</h2><ul>${roles.map(r =>
    `<li>${e(r.org)} — ${e(r.title)} (${e(r.terms)}), ${e(r.from)} – ${e(r.to)}${r.note ? '. ' + e(r.note) : ''}</li>`).join('')}</ul></section>` : '';
  return documentHtml('/simple', origin, css, `<nav><button type="button" hidden>Copy as Markdown</button>
<a href="/clean">Designed version</a><a href="/">The fun version</a></nav>
<div role="status"></div><textarea aria-label="Markdown" readonly hidden></textarea>
<main><h1>${e(person.name)}</h1><p>${e(person.tagline)}. ${e(person.location)} (${e(person.timezone)}).</p>
${sections.map(s => `<section id="${s.id}"><h2>${e(s.title)}</h2>${sectionBody(s)}</section>`).join('\n')}
${history}</main><script type="module" src="/simple/copy.js"></script>`);
};
