import { SITE_ORIGIN } from './siteMetadata';

const ENABLE_GA4 = import.meta.env.VITE_ENABLE_GA4 === 'true';
const MEASUREMENT_ID = 'G-GFD7NZGK1R';

export function startAnalytics() {
  if (!ENABLE_GA4 || window.location.origin !== SITE_ORIGIN) return;

  window.dataLayer ||= [];
  function gtag() {
    window.dataLayer.push(arguments);
  }

  gtag('js', new Date());
  gtag('config', MEASUREMENT_ID);

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
  document.head.append(script);
}
