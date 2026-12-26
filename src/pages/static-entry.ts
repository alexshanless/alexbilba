import { features } from '../content/features';
import { site } from '../content/site';
import { getStaticPages, SITE_ORIGIN } from '../siteMetadata.js';
import { renderSimplePage } from './simple/render';

export const staticPages = getStaticPages(site);
/** /simple is the only static page; build.mjs and the dev server pass its route. */
export function renderStaticPage(): string {
  return renderSimplePage({ origin: SITE_ORIGIN, roleHistory: features.roleHistory });
}
