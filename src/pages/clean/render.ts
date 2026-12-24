import { site } from '../../content/site';
import type { RenderStaticPage } from '../types';
import { documentHtml, escapeHtml } from '../shared/document';
import { sectionBody } from '../shared/sections';
import { still } from './art';
import styles from './style.css?inline';

// The BuildCore dashboard, as on the old homepage: 25 KB at phone width, loaded only as it nears the screen.
const SCREENSHOT = `<figure class="shot"><img src="/images/buildcore-dashboard-780.webp" srcset="/images/buildcore-dashboard-780.webp 780w, /images/buildcore-dashboard.webp 1563w" sizes="(min-width: 1100px) 36vw, (min-width: 700px) 640px, 92vw" width="1563" height="1152" loading="lazy" decoding="async" alt="BuildCore dashboard showing the project review queue, calendar and team summaries, open invoices, and the property list."><figcaption>BuildCore operations overview. Screenshot with fictional data.</figcaption></figure>`;

export const renderCleanPage: RenderStaticPage = ({ origin }) => {
  const sections = site.sections.map((section, index) => {
    const { id, title } = section;
    const heading = id === 'intro' ? 'h1' : 'h2';
    return `<section id="${id}"><div class="inner"><div class="copy">
<${heading}>${escapeHtml(title)}</${heading}>${sectionBody(section)}${id === 'buildcore' ? SCREENSHOT : ''}</div>
${still(index)}</div></section>`;
  });
  return documentHtml('/clean', origin, styles,
    `<header><a href="/">${escapeHtml(site.person.name)}</a><a href="/simple">Just the text</a><a class="switch" href="/party">Full on party</a></header>
<main>${sections.join('\n')}</main>`,
    ['michroma-400', 'saira-400', 'saira-600'].map(face =>
      `<link rel="preload" as="font" type="font/woff2" href="/fonts/${face}.woff2" crossorigin>`
    ).join('') + '<script defer src="/clean/skin.js"></script>');
};
