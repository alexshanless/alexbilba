import { BUILDCORE_PATH, MIGRATION_PATH } from './redesign/buildcoreContent.js';
import { PROFESSIONAL_TITLE } from './redesign/portfolioContent.js';

export const SITE_ORIGIN = 'https://alexbilba.com';

const PERSON_ID = SITE_ORIGIN + '/#person';
const WEBSITE_ID = SITE_ORIGIN + '/#website';

const PERSON = {
  '@type': 'Person',
  '@id': PERSON_ID,
  name: 'Alex Bilba',
  url: SITE_ORIGIN + '/',
  jobTitle: PROFESSIONAL_TITLE,
  image: SITE_ORIGIN + '/images/profile-pic.jpeg',
  sameAs: [
    'https://www.linkedin.com/in/alex-bilba-643898190/',
    'https://www.upwork.com/freelancers/~01905f084be42da06a',
  ],
};

const WEBSITE = {
  '@type': 'WebSite',
  '@id': WEBSITE_ID,
  url: SITE_ORIGIN + '/',
  name: 'Alex Bilba',
  publisher: { '@id': PERSON_ID },
  inLanguage: 'en',
};

export const PAGES = {
  '/': {
    title: 'Alex Bilba | Technical Product Manager',
    description: 'Technical Product Manager with over seven years of experience connecting business requirements, design, and technology to deliver digital products.',
    image: '/images/sharing/home.png',
    imageAlt: 'Portrait of Alex Bilba, Technical Product Manager. From business problems to working software.',
    label: 'Home',
  },
  '/work': {
    title: 'Selected work | Alex Bilba',
    description: 'Selected projects across product development, technical leadership, and digital experiences, from business websites to operational platforms.',
    image: '/images/sharing/work.png',
    imageAlt: 'Alex Bilba’s selected software and digital work, with logos for JNA Group, C.S. Media, and EMBR Solar.',
    label: 'Selected work',
    parent: '/',
  },
  [BUILDCORE_PATH]: {
    title: 'BuildCore case study | Alex Bilba',
    description: 'A product case study about how a procurement brief became an internal construction and property operations platform.',
    image: '/images/sharing/buildcore.png',
    imageAlt: 'BuildCore case study from procurement to operations, with a dashboard screenshot containing fictional data.',
    label: 'BuildCore',
    parent: '/work',
    headline: 'BuildCore: From procurement to an integrated business operations platform',
  },
  [MIGRATION_PATH]: {
    title: 'BuildCore AWS migration case study | Alex Bilba',
    description: 'A technical deep dive into planning, implementing, and validating a reversible migration from Supabase to serverless AWS for BuildCore.',
    image: '/images/sharing/migration.png',
    imageAlt: 'BuildCore AWS migration case study, with a diagram showing changes mirrored from Supabase to DynamoDB.',
    label: 'AWS migration',
    parent: BUILDCORE_PATH,
    headline: 'Migrating a live B2B platform to serverless AWS',
  },
};

export function getCanonicalUrl(path) {
  return SITE_ORIGIN + (path.endsWith('/') ? path : path + '/');
}

function getBreadcrumb(path, id) {
  const trail = [];
  for (let route = path; route; route = PAGES[route].parent) {
    trail.unshift(route);
  }
  return {
    '@type': 'BreadcrumbList',
    '@id': id,
    itemListElement: trail.map((route, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: PAGES[route].label,
      item: getCanonicalUrl(route),
    })),
  };
}

function getStructuredData(path, page, url, image) {
  const pageId = url + '#page';
  const pageNode = {
    '@type': path === '/' ? 'ProfilePage' : page.headline ? 'WebPage' : 'CollectionPage',
    '@id': pageId,
    url,
    name: page.title,
    description: page.description,
    isPartOf: { '@id': WEBSITE_ID },
    inLanguage: 'en',
  };
  const graph = [PERSON, WEBSITE, pageNode];

  if (path === '/') pageNode.mainEntity = { '@id': PERSON_ID };

  if (page.parent) {
    const breadcrumbsId = url + '#breadcrumbs';
    pageNode.breadcrumb = { '@id': breadcrumbsId };
    graph.push(getBreadcrumb(path, breadcrumbsId));
  }

  if (page.headline) {
    const articleId = url + '#article';
    pageNode.mainEntity = { '@id': articleId };
    graph.push({
      '@type': 'Article',
      '@id': articleId,
      url,
      headline: page.headline,
      description: page.description,
      image,
      author: { '@id': PERSON_ID },
      mainEntityOfPage: { '@id': pageId },
    });
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

export function serializeJsonLd(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function getPageHead(pathname, preview = false) {
  const path = pathname.replace(/\/+$/, '') || '/';
  const page = Object.hasOwn(PAGES, path) ? PAGES[path] : undefined;
  if (!page) {
    return {
      title: 'Page not found | Alex Bilba',
      tags: [['meta', { name: 'robots', content: 'noindex' }]],
    };
  }

  const url = getCanonicalUrl(path);
  const image = SITE_ORIGIN + page.image;

  return {
    title: page.title,
    structuredData: getStructuredData(path, page, url, image),
    tags: [
      ['meta', { name: 'description', content: page.description }],
      ['meta', { name: 'author', content: PERSON.name }],
      ['link', { rel: 'canonical', href: url }],
      ['meta', { name: 'robots', content: preview ? 'noindex' : 'index, follow' }],
      ['meta', { property: 'og:type', content: page.headline ? 'article' : 'website' }],
      ['meta', { property: 'og:url', content: url }],
      ['meta', { property: 'og:title', content: page.title }],
      ['meta', { property: 'og:description', content: page.description }],
      ['meta', { property: 'og:image', content: image }],
      ['meta', { property: 'og:image:width', content: '1200' }],
      ['meta', { property: 'og:image:height', content: '630' }],
      ['meta', { property: 'og:image:alt', content: page.imageAlt }],
      ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
      ['meta', { name: 'twitter:title', content: page.title }],
      ['meta', { name: 'twitter:description', content: page.description }],
      ['meta', { name: 'twitter:image', content: image }],
      ['meta', { name: 'twitter:image:alt', content: page.imageAlt }],
    ],
  };
}

/** Static pages rendered outside React: /simple and /clean. */
export const STATIC_ROUTES = ['/simple', '/clean'];

/**
 * The old React homepage. false: / is the hallway (hallway.html) and the old
 * homepage is not built. Set true to bring it back at / (the hallway then
 * stays at /party only). Its code is kept in src/redesign.
 */
export const CLASSIC_HOME = false;

/** Routes served by hallway.html: the hallway, and the club behind its party door. */
export const PARTY_ROUTES = CLASSIC_HOME ? ['/party'] : ['/', '/party'];

export function getStaticPages({ person, sections }) {
  return {
    '/simple': { title: person.name + ' | Portfolio in plain text', description: person.tagline },
    '/clean': { title: person.name + ' | Technical Product Manager portfolio', description: sections[0].lede },
  };
}
