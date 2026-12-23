import { features } from '../content/features';
import { site } from '../content/site';
import { getStaticPages, SITE_ORIGIN } from '../siteMetadata.js';
import { renderCleanPage } from './clean/render';
import { renderSimplePage } from './simple/render';

export const staticPages = getStaticPages(site);
export function renderStaticPage(route: keyof typeof staticPages): string {
  const render = route === '/clean' ? renderCleanPage : renderSimplePage;
  return render({ origin: SITE_ORIGIN, roleHistory: features.roleHistory });
}
