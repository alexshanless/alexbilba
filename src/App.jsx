import { useEffect } from 'react';
import { Link, Routes, Route, useLocation } from 'react-router-dom';
import RedesignHome from './redesign/RedesignHome';
import WorkPage from './redesign/WorkPage';
import CaseStudyMigration from './redesign/CaseStudyMigration';
import CaseStudyBuildCore from './redesign/CaseStudyBuildCore';
import { BUILDCORE_PATH, MIGRATION_PATH } from './redesign/buildcoreContent';
import RouteTransition from './redesign/RouteTransition';
import styles from './redesign/RedesignHome.module.css';
import { CLASSIC_HOME, getPageHead, serializeJsonLd } from './siteMetadata';

function RouteEffects() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    const page = getPageHead(pathname, document.documentElement.hasAttribute('data-preview'));
    if (document.title === page.title && document.head.querySelector('[data-route-head]')) return;

    document.title = page.title;
    document.head.querySelectorAll('[data-route-head]').forEach((element) => element.remove());
    for (const [tag, attributes] of page.tags) {
      const element = document.createElement(tag);
      element.setAttribute('data-route-head', '');
      for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
      document.head.append(element);
    }
    if (page.structuredData) {
      const script = document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-route-head', '');
      script.textContent = serializeJsonLd(page.structuredData);
      document.head.append(script);
    }
  }, [pathname]);

  useEffect(() => {
    if (hash) {
      let id = hash.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch {
        // Keep the original fragment when it contains malformed percent escapes.
      }
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView();
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return null;
}

/** / is the hallway page, outside React: links to it from here load it for real. */
function Hallway() {
  useEffect(() => {
    window.location.replace('/');
  }, []);
  return null;
}

function NotFound() {
  return (
    <div className={styles.page}>
      <main className={styles.csHead} id="main-content" tabIndex={-1}>
        <p className={styles.csKicker}># 404</p>
        <h1 className={styles.csTitle}>Page unavailable.</h1>
        <Link className={styles.csBack} to="/">← Back to the homepage</Link>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <RouteEffects />
      <RouteTransition>
        <Routes>
          <Route path="/" element={CLASSIC_HOME ? <RedesignHome /> : <Hallway />} />
          <Route path="/clean" element={<RedesignHome />} />
          <Route path="/work" element={<WorkPage />} />
          <Route path={BUILDCORE_PATH} element={<CaseStudyBuildCore />} />
          <Route path={MIGRATION_PATH} element={<CaseStudyMigration />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </RouteTransition>
    </>
  );
}
