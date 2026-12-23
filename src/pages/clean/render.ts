import { site } from '../../content/site';
import { DEFAULT_SKIN, SKINS, SKIN_CSS_VARS, type SkinCss } from '../../skins';
import type { RenderStaticPage } from '../types';
import { documentHtml, escapeHtml } from '../shared/document';
import { sectionBody } from '../shared/sections';
import { still } from './art';
import styles from './style.css?inline';

export const renderCleanPage: RenderStaticPage = ({ origin }) => {
  const colors = SKINS[DEFAULT_SKIN].css;
  const variables = (Object.keys(colors) as (keyof SkinCss)[]).map(key =>
    `${SKIN_CSS_VARS[key]}:${colors[key]}`).join(';');
  const sections = site.sections.map(section => {
    const { id, title } = section;
    // The same scenes the club wall shows at these stops, frozen.
    const mode = id === 'intro' ? 'spectrum' : id === 'buildcore' ? 'crane' : id === 'contact' ? 'radial' : null;
    const heading = id === 'intro' ? 'h1' : 'h2';
    return `<section id="${id}"><div class="inner">
<${heading}>${escapeHtml(title)}</${heading}>${sectionBody(section)}
${mode ? still(mode) : ''}</div></section>`;
  });
  return documentHtml('/clean', origin, `:root{${variables}}\n${styles}`,
    `<header><a href="/">${escapeHtml(site.person.name)}</a><a href="/simple">Just the text</a><a class="switch" href="/party">Full on party</a></header>
<main>${sections.join('\n')}</main>`,
    // The skin chosen in party mode, before first paint. Not a module, so it blocks.
    ['michroma-400', 'saira-400', 'saira-600'].map(face =>
      `<link rel="preload" as="font" type="font/woff2" href="/fonts/${face}.woff2" crossorigin>`
    ).join('') + '<script src="/clean/skin.js"></script>');
};
