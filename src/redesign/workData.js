import jnaLogo from '../assets/JNA-logo.png';
import csmediaLogo from '../assets/cs-media-logo.webp';
import embrLogo from '../assets/EMBR-Logo.png';
import musclebeesLogo from '../assets/musclebees-logo.png';

export const SELECTED_PROJECTS = [
  {
    id: 'project-jna',
    year: '2024',
    name: 'JNA Group',
    industry: 'Structural engineering',
    summary: 'Website for commercial, residential, and community projects',
    link: 'https://www.jnagroup.net.au/',
    logo: jnaLogo,
    lightLogoBackground: true,
    body:
      'JNA Group needed a site that could explain structural consulting to commercial clients, homeowners, and community organizations. I planned the information architecture, wrote the copy, and built the site in Webflow. A CMS organized project examples so visitors could find work relevant to their sector.',
    technologies: ['Webflow CMS'],
  },
  {
    id: 'project-csmedia',
    year: '2024',
    name: 'C.S. Media',
    industry: 'Digital marketing',
    summary: 'Agency website organized around client goals',
    link: 'https://www.csmediaoc.com/',
    logo: csmediaLogo,
    body:
      'C.S. Media combines video, content, and creator partnerships in marketing programs tailored to client goals. I designed and built the agency site in Webflow and worked on the brand presentation and copy. The site organized service descriptions, examples of the agency’s work, and a path to make an inquiry.',
    technologies: ['Webflow'],
  },
  {
    id: 'project-embr',
    year: '2023',
    name: 'EMBR Solar',
    industry: 'Residential solar',
    summary: 'Marketing site with a custom 3D hero',
    link: 'https://www.embrsolar.com/',
    logo: embrLogo,
    body:
      'EMBR Solar needed to explain several ways for homeowners to go solar. I designed and built the marketing site in Webflow, revised the copy, and implemented a custom 3D hero. The project paired that visual with paths to compare purchase, lease, and subscription options.',
    technologies: ['Webflow', 'Custom 3D animation'],
  },
  {
    id: 'project-bees',
    year: '2021',
    name: 'Muscle Bees',
    industry: 'Sports nutrition · E-commerce',
    summary: 'Mobile-first Shopify storefront',
    link: 'https://www.musclebees.co.uk/',
    logo: musclebeesLogo,
    lightLogoBackground: true,
    body:
      'Muscle Bees is a UK sports nutrition retailer with a multi-brand catalog. I built and customized the Shopify storefront with a mobile-first shopping flow. The work focused on surfacing product benefits and delivery information and simplifying the route from browsing to checkout.',
    technologies: ['Shopify', 'JavaScript'],
  },
];

export const WORK_FILTERS = [
  ['all', 'All work'],
  ['software', 'Software & platforms'],
  ['websites', 'Websites & digital experiences'],
];

// Missing engagement types require confirmation. Preserve the archive entries and known scope.
export const WORK_ARCHIVE = [
  { name: 'Marjorie Restaurant', scope: 'restaurant · brand + SEO site', type: 'end-to-end', link: 'https://www.marjorierestaurant.com/' },
  { name: 'EdXeno', scope: 'edtech · college-prep app site', type: 'end-to-end', link: 'https://www.edxeno.com/' },
  { name: 'Adhero', scope: 'UGC creative agency · site', type: null, link: null },
  { name: 'Dog Bandana Co', scope: 'pet accessories · e-commerce', type: 'end-to-end · shopify', link: 'https://dogbandanaco.com/' },
  { name: 'Materially', scope: 'aggregates procurement platform', type: 'build only · webflow', link: null },
  { name: 'Big Health', scope: 'digital therapeutics · marketing site', type: 'migration', link: 'https://www.bighealth.com/' },
  { name: 'Education Advanced', scope: 'K-12 edtech platform · site', type: 'migration', link: 'https://www.educationadvanced.com/' },
  { name: 'Heven', scope: 'SMB advisory + investment · site', type: 'end-to-end', link: 'https://www.heven.com.au/' },
  { name: 'Beyond the Guidebook', scope: 'small-group travel · bookings', type: 'end-to-end', link: 'https://www.beyondtheguidebooktours.com/' },
  { name: 'Lustre', scope: 'infrared sauna studio · wellness site', type: 'end-to-end', link: 'https://www.lustreinfraredsauna.com/' },
  { name: 'The Fowl Drake', scope: 'waterfowl guide service · shop', type: 'end-to-end · shopify', link: 'https://fowldrake.com/' },
  { name: 'Valorem', scope: 'enterprise procurement · workflow design', type: null, link: 'https://www.valoremps.com/' },
  { name: 'Blur', scope: 'architecture studio · portfolio', type: null, link: null },
  { name: 'Rob Adamson', scope: 'artist portfolio', type: 'end-to-end · webflow', link: 'https://rob-adamson-md.webflow.io/' },
];
