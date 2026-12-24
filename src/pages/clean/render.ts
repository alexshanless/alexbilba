import { site } from '../../content/site';
import type { RenderStaticPage } from '../types';
import { documentHtml, escapeHtml } from '../shared/document';
import { sectionBody } from '../shared/sections';
import { still } from './art';
import styles from './style.css?inline';

export const renderCleanPage: RenderStaticPage = ({ origin }) => {
  const sections = site.sections.map((section, index) => {
    const { id, title } = section;
    const heading = id === 'intro' ? 'h1' : 'h2';
    return `<section id="${id}"><div class="inner"><div class="copy">
<${heading}>${escapeHtml(title)}</${heading}>${sectionBody(section)}</div>
${still(index)}</div></section>`;
  });
  return documentHtml('/clean', origin, styles,
    `<header><a href="/">${escapeHtml(site.person.name)}</a><a href="/simple">Just the text</a><a class="switch" href="/party">Full on party</a></header>
<main>${sections.join('\n')}</main>`,
    ['michroma-400', 'saira-400', 'saira-600'].map(face =>
      `<link rel="preload" as="font" type="font/woff2" href="/fonts/${face}.woff2" crossorigin>`
    ).join('') + '<script defer src="/clean/skin.js"></script>');
};
