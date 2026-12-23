declare module '*/siteMetadata.js' {
  export function getStaticPages(site: import('../../content/types').SiteContent): Record<'/simple' | '/clean', {
    title: string;
    description: string;
  }>;
  export const SITE_ORIGIN: string;
  export const STATIC_ROUTES: readonly ('/simple' | '/clean')[];
}
