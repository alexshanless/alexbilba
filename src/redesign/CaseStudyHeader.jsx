import { useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './RedesignHome.module.css';
import ThemeToggle from './ThemeToggle';
import ContactLink from './ContactLink';

const NAV = [
  ['~/work', '/work'],
  ['~/stack', '/#stack'],
  ['~/now', '/#now'],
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
        <nav className={styles.topbarRight}>
          {NAV.map(([label, href]) =>
            href.startsWith('/#') ? (
              <a key={href} className={`${styles.navLink} ${styles.desktopOnly}`} href={href}>{label}</a>
            ) : (
              <Link key={href} className={`${styles.navLink} ${styles.desktopOnly}`} to={href}>{label}</Link>
            )
          )}
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          <ContactLink className={`${styles.ok} ${styles.desktopOnly}`} label="→ email me" copiedLabel="✓ copied" />
          <button type="button" className={styles.menuButton} onClick={() => setMenuOpen(true)} aria-label="Open menu">
            ▤ menu
          </button>
        </nav>
      </header>

      {menuOpen && (
        <div className={styles.mobileOverlay}>
          <div className={styles.overlayTop}>
            <Link to="/" style={{ color: 'inherit', textDecoration: 'none' }} onClick={() => setMenuOpen(false)}>alex.bilba</Link>
            <button type="button" className={styles.overlayClose} onClick={() => setMenuOpen(false)} aria-label="Close menu">✗</button>
          </div>
          <nav className={styles.overlayNav}>
            {NAV.map(([label, href]) =>
              href.startsWith('/#') ? (
                <a key={href} href={href} onClick={() => setMenuOpen(false)}>{label}</a>
              ) : (
                <Link key={href} to={href} onClick={() => setMenuOpen(false)}>{label}</Link>
              )
            )}
          </nav>
          <ContactLink className={styles.overlayStatus} label="→ email me" copiedLabel="✓ copied" onClick={() => setMenuOpen(false)} />
        </div>
      )}
    </>
  );
}
