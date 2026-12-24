declare module '*/siteMetadata.js' {
  export interface StaticPage {
    title: string;
    description: string;
    /** The page search engines should index for this content: /simple points at /clean. */
    canonical: '/simple' | '/clean';
  }
  export function getStaticPages(site: import('../../content/types').SiteContent): Record<'/simple' | '/clean', StaticPage>;
  export function getStaticHead(route: '/simple' | '/clean', page: StaticPage): {
    url: string;
    structuredData: Record<string, unknown>;
    tags: [string, Record<string, string>][];
  };
  export function serializeJsonLd(data: unknown): string;
  export const SITE_ORIGIN: string;
  export const STATIC_ROUTES: readonly ('/simple' | '/clean')[];
}
