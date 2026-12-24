import { useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './WorkPage.module.css';
import { useTheme } from './useTheme';
import ThemeToggle from './ThemeToggle';
import ContactLink from './ContactLink';
import BuildCoreVisual from './BuildCoreVisual';
import { BUILDCORE_OUTCOME, BUILDCORE_PATH, BUILDCORE_SUMMARY, MIGRATION_PATH, STUDIO_CREDIT } from './buildcoreContent';
import { CONTACT_AVAILABILITY, INDUSTRY_EXPERIENCE, PROFESSIONAL_TITLE, PROJECT_ENGAGEMENT_COUNT } from './portfolioContent';
import { SELECTED_PROJECTS, WORK_FILTERS, WORK_ARCHIVE } from './workData';

const EMAIL = 'direct@alexbilba.com';
const UPWORK = 'https://www.upwork.com/freelancers/~01905f084be42da06a?mp_source=share';
const LINKEDIN = 'https://www.linkedin.com/in/alex-bilba-643898190/';
const ASCII_RULE = '─'.repeat(120);

const NAV = [
  ['~/work', '/work', true],
  // The homepage is the hallway now: its sections live on /clean.
  ['~/stack', '/clean#stack', false],
  ['~/contact', '/clean#contact', false],
];

function Rule() {
  return <div className={styles.ascii}>{ASCII_RULE}</div>;
}

function BuildCoreFeature() {
  return (
    <article className={`${styles.card} ${styles.caseStudyCard}`}>
      <div>
        <div className={styles.caseStudyStatus}>Software &amp; platforms · Construction and property operations</div>
        <h2 className={styles.display}>BuildCore</h2>
        <p>{BUILDCORE_SUMMARY}</p>
        <p>{BUILDCORE_OUTCOME}</p>
        <p className={styles.dim}>About 30 internal users and 100–150 active projects, including projects in scoping, at last report.</p>
        <div className={styles.projectLinks}>
          <Link className={styles.caseStudyLink} to={BUILDCORE_PATH}>Read the BuildCore case study →</Link>
          <Link className={styles.caseStudyLink} to={MIGRATION_PATH}>AWS migration deep dive →</Link>
        </div>
      </div>
      <BuildCoreVisual compact />
    </article>
  );
}

function ProjectCard({ project }) {
  return (
    <article id={project.id} className={`${styles.card} ${styles.clientCard}`}>
      <div className={styles.projectHeader}>
        <p className={styles.label}>{project.year} · {project.industry}</p>
        <h3 className={styles.display}>{project.name}</h3>
      </div>
      <div className={styles.projectVisual} data-light-background={project.lightLogoBackground || undefined}>
        <img src={project.logo} alt={project.name + ' logo'} loading="lazy" decoding="async" />
      </div>
      <div className={styles.projectBody}>
        <p>{project.body}</p>
        <ul className={styles.projectTags} aria-label="Technologies" role="list">
          {project.technologies.map((technology) => <li className={styles.tag} key={technology}>{technology}</li>)}
        </ul>
        <a className={styles.caseStudyLink} href={project.link} target="_blank" rel="noreferrer" aria-label={`Current site for ${project.name} (opens in a new tab)`}>
          Current site ↗
        </a>
      </div>
    </article>
  );
}

export default function WorkPage() {
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [filter, setFilter] = useState('all');

  return (
    <div className={styles.page} data-theme={theme}>
      {/* ── top bar ── */}
      <header className={styles.topbar}>
        <div className={styles.topbarLeft}>
          <Link to="/" style={{ color: 'inherit', textDecoration: 'none' }}>alex.bilba</Link>
          <span className={`${styles.dim} ${styles.topbarLeftExtra}`}>·</span>
          <span className={`${styles.dim} ${styles.topbarLeftExtra}`}>{PROFESSIONAL_TITLE}</span>
        </div>
        <nav className={styles.topbarRight} aria-label="Site navigation">
          {NAV.map(([label, href, active]) => (
            href.startsWith('/work') ? (
              <Link
                key={href}
                className={`${active ? styles.navActive : styles.navLink} ${styles.desktopOnly}`}
                to={href}
              >
                {label}
              </Link>
            ) : (
              <a key={href} className={`${styles.navLink} ${styles.desktopOnly}`} href={href}>{label}</a>
            )
          ))}
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
          <ContactLink className={`${styles.sayHi} ${styles.desktopOnly}`} label="→ email me" copiedLabel="✓ copied" />
          <button type="button" className={styles.menuButton} onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-controls="work-mobile-menu" aria-label={menuOpen ? "Close menu" : "Open menu"}>
            ▤ menu
          </button>
        </nav>
      </header>

      <div id="work-mobile-menu" hidden={!menuOpen} className={styles.section} style={{ borderBottom: '1px solid var(--rule)' }}>
        <nav aria-label="Mobile site navigation" style={{ display: 'flex', flexDirection: 'column', gap: 16, fontSize: 18 }}>
          {NAV.map(([label, href]) => (
            href.startsWith('/work') ? (
              <Link key={href} className={styles.navLink} to={href} onClick={() => setMenuOpen(false)}>
                {label}
              </Link>
            ) : (
              <a key={href} className={styles.navLink} href={href} onClick={() => setMenuOpen(false)}>{label}</a>
            )
          ))}
          <ContactLink className={styles.sayHi} label="→ email me" copiedLabel="✓ copied" onClick={() => setMenuOpen(false)} />
        </nav>
      </div>

      <main id="main-content" tabIndex={-1}>
        <section className={`${styles.section} ${styles.workIntro}`}>
          <p className={styles.dim}>$ ls ~/work</p>
          <h1 className={styles.display}>Selected work.</h1>
          <p className={styles.introCopy}>
            Projects across product development, technical leadership, and digital experiences, from business
            websites to complex operational platforms.
          </p>
          <p className={styles.experience}>
            <strong>{INDUSTRY_EXPERIENCE}</strong> of industry experience · <strong>{PROJECT_ENGAGEMENT_COUNT}</strong> project engagements
          </p>
        </section>

        <Rule />

        <div className={styles.filters} role="group" aria-label="Filter selected work">
          {WORK_FILTERS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`${styles.chip} ${filter === id ? styles.chipOn : ''}`}
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {filter !== 'websites' && (
          <section className={styles.section} aria-label="Flagship case study">
            <div className={styles.featuredLabel}># flagship case study</div>
            <BuildCoreFeature />
          </section>
        )}

        {filter !== 'software' && (
          <section className={styles.section} id="selected-projects" aria-labelledby="selected-projects-heading">
            <h2 className={`${styles.display} ${styles.selectionTitle}`} id="selected-projects-heading">Selected client projects</h2>
            <div className={styles.gridTwo}>
              {SELECTED_PROJECTS.map((project) => <ProjectCard key={project.id} project={project} />)}
            </div>
          </section>
        )}

        <Rule />

        {/* ── archive ── */}
        <section className={styles.section} id="archive" aria-label="Project archive">
          <div className={styles.sectionHead} style={{ marginBottom: 24 }}>
            <div className={styles.label}># archive</div>
            <h2 className={styles.display}>Project archive</h2>
          </div>

          <div style={{ borderTop: '1px solid var(--rule)' }}>
            {WORK_ARCHIVE.map((r) => {
              const cells = (
                <>
                  <span className={styles.archName}>{r.name}</span>
                  <span className={`${styles.dim} ${styles.archScope}`}>{r.scope}</span>
                  <span className={`${styles.dim} ${styles.archStack}`}>{r.type}</span>
                  <span className={r.link ? styles.ok : styles.dim} style={{ textAlign: 'right' }}>
                    {r.link ? 'site ↗' : '—'}
                  </span>
                </>
              );
              return r.link ? (
                <a key={r.name} className={styles.archRow} href={r.link} target="_blank" rel="noreferrer">
                  {cells}
                </a>
              ) : (
                <div key={r.name} className={`${styles.archRow} ${styles.archDead}`} style={{ cursor: 'default' }}>
                  {cells}
                </div>
              );
            })}
          </div>
        </section>

        <Rule />

        {/* ── CTA ── */}
        <section className={styles.section} style={{ padding: '80px 32px 64px' }}>
          <div className={styles.ctaGrid}>
            <div>
              <div className={styles.dim} style={{ marginBottom: 14 }}># next</div>
              <h2 className={styles.display} style={{ fontSize: 'clamp(34px, 7vw, 64px)', lineHeight: 1.05, letterSpacing: '-0.025em' }}>
                Get in touch.
              </h2>
            </div>
            <div>
              <p style={{ fontSize: 15, lineHeight: 1.65, color: 'var(--soft)', marginBottom: 24, maxWidth: 480 }}>
                {CONTACT_AVAILABILITY}
              </p>
              <ContactLink
                style={{ display: 'inline-block', padding: '14px 18px', background: 'var(--term-bg)', border: '1px solid var(--rule)', color: 'var(--term-ink)', textDecoration: 'none' }}
                label={<><span className={styles.ok}>$</span> mail {EMAIL}<span style={{ background: 'var(--term-ink)', color: 'var(--term-bg)', marginLeft: 2 }}>_</span></>}
                copiedLabel={<><span className={styles.ok}>$</span> copied · {EMAIL}</>}
              />
            </div>
          </div>
        </section>

      </main>

      {/* ── footer ── */}
      <footer className={styles.footer}>
        <span>© 2026 alex bilba · tacoma</span>
        <span>{STUDIO_CREDIT}</span>
        <span className={styles.footerDim}>
          <a href={UPWORK} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>upwork</a>
          {' · '}
          <a href={LINKEDIN} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>linkedin</a>
        </span>
      </footer>
    </div>
  );
}
