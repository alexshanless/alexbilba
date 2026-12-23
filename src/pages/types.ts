// INTERFACE. Jobs may read this file but not change it.
//
// /simple and /clean (SPEC 2, 7, 8) are rendered at build time from
// src/content to complete HTML documents. Neither may load Three.js, audio
// code or React.

export interface StaticPageOptions {
  /** Show the role history (SPEC 8). Pass features.roleHistory. */
  roleHistory: boolean;
  /** Absolute site origin for canonical links, e.g. https://alexbilba.com. */
  origin: string;
}

/** Returns a complete HTML document, starting with <!doctype html>. */
export type RenderStaticPage = (options: StaticPageOptions) => string;
