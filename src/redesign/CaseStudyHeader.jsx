import { useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './RedesignHome.module.css';
import ThemeToggle from './ThemeToggle';
import ContactLink from './ContactLink';
import MobileMenu from './MobileMenu';

const NAV = [
  ['~/work', '/work'],
  // The homepage is the hallway now: its sections live on /clean.
  ['~/stack', '/clean#stack'],
  ['~/contact', '/clean#contact'],
];

export default function CaseStudyHeader({ theme, onToggleTheme }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      {/* ── top bar ── */}
      <header className={styles.topbar}>
        <div className={styles.row}>
          <Link to="/" style={{ color: 'inherit', textDecoration: 'none' }}>alex.bilba</Link>
          <span className={`${styles.dim} ${styles.topbarLeftExtra}`}>·</span>
          <span className={`${styles.dim} ${styles.topbarLeftExtra}`}>case study</span>
        </div>
        <nav className={styles.topbarRight} aria-label="Site navigation">
          {NAV.map(([label, href]) =>
            !href.startsWith('/work') ? (
              <a key={href} className={`${styles.navLink} ${styles.desktopOnly}`} href={href}>{label}</a>
            ) : (
              <Link key={href} className={`${styles.navLink} ${styles.desktopOnly}`} to={href}>{label}</Link>
            )
          )}
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          <ContactLink className={`${styles.ok} ${styles.desktopOnly}`} label="→ email me" copiedLabel="✓ copied" />
          <button type="button" className={styles.menuButton} onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen} aria-controls="mobile-menu" aria-haspopup="dialog">
            ▤ menu
          </button>
        </nav>
      </header>

      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} items={NAV} />

    </>
  );
}
