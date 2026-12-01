import { BUILDCORE_PATH, MIGRATION_PATH } from './redesign/buildcoreContent.js';

export const SITE_ORIGIN = 'https://alexbilba.com';

const profileImage = '/images/profile-pic.jpeg';
const dashboardImage = '/images/buildcore-dashboard.webp';

export const PAGES = {
  '/': {
    title: 'Alex Bilba — Technical Product Manager',
    description: 'Technical Product Manager with over seven years of experience connecting business requirements, design, and technology to deliver digital products.',
    image: profileImage,
    imageAlt: 'Alex Bilba',
  },
  '/work': {
    title: 'Selected work — Alex Bilba',
    description: 'Selected projects across product development, technical leadership, and digital experiences, from business websites to operational platforms.',
    image: dashboardImage,
    imageAlt: 'BuildCore operations dashboard with fictional data',
  },
  [BUILDCORE_PATH]: {
    title: 'BuildCore case study — Alex Bilba',
    description: 'A product case study about how a procurement brief became an internal construction and property operations platform.',
    image: dashboardImage,
    imageAlt: 'BuildCore operations dashboard with fictional data',
  },
  [MIGRATION_PATH]: {
    title: 'BuildCore AWS migration case study — Alex Bilba',
    description: 'A technical deep dive into planning, implementing, and validating a reversible migration from Supabase to serverless AWS for BuildCore.',
    image: dashboardImage,
    imageAlt: 'BuildCore operations dashboard with fictional data',
  },
};

export function getCanonicalUrl(path) {
  return SITE_ORIGIN + (path.endsWith('/') ? path : path + '/');
}

export function getPageHead(pathname, preview = false) {
  const path = pathname.replace(/\/+$/, '') || '/';
  const page = Object.hasOwn(PAGES, path) ? PAGES[path] : undefined;
  if (!page) {
    return {
      title: 'Page unavailable — Alex Bilba',
      tags: [['meta', { name: 'robots', content: 'noindex' }]],
    };
  }

  const url = getCanonicalUrl(path);
  const image = SITE_ORIGIN + page.image;

  return {
    title: page.title,
    tags: [
      ['meta', { name: 'description', content: page.description }],
      ['meta', { name: 'author', content: 'Alex Bilba' }],
      ['link', { rel: 'canonical', href: url }],
      ['meta', { name: 'robots', content: preview ? 'noindex' : 'index, follow' }],
      ['meta', { property: 'og:type', content: 'website' }],
      ['meta', { property: 'og:url', content: url }],
      ['meta', { property: 'og:title', content: page.title }],
      ['meta', { property: 'og:description', content: page.description }],
      ['meta', { property: 'og:image', content: image }],
      ['meta', { property: 'og:image:alt', content: page.imageAlt }],
      ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
      ['meta', { name: 'twitter:title', content: page.title }],
      ['meta', { name: 'twitter:description', content: page.description }],
      ['meta', { name: 'twitter:image', content: image }],
      ['meta', { name: 'twitter:image:alt', content: page.imageAlt }],
    ],
  };
}
