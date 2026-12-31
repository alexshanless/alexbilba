import { useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './RedesignHome.module.css';
import { useTheme } from './useTheme';
import ThemeToggle from './ThemeToggle';
import SectionLabel from './SectionLabel';
import MailtoLine from './MailtoLine';
import BuildCoreVisual from './BuildCoreVisual';
import study from './CaseStudyBuildCore.module.css';
import { BUILDCORE_PATH, BUILDCORE_OUTCOME, MIGRATION_PATH, STUDIO_CREDIT } from './buildcoreContent';
import ContactLink from './ContactLink';
import MobileMenu from './MobileMenu';
import { CONTACT_AVAILABILITY, INDUSTRY_EXPERIENCE, PROFESSIONAL_TITLE, PROJECT_ENGAGEMENT_COUNT } from './portfolioContent';
import { SELECTED_PROJECTS } from './workData';

const NAV = [
  ['~/work', '#work'],
  ['~/stack', '#stack'],
  ['~/now', '#now'],
];

// /work keeps its own wording; this page says how the three years were contracted.
const BUILDCORE_SUMMARY =
  'Over three years, across two contracts with the same client, my work on BuildCore started in Figma, designing a procurement platform. I went on to lead product delivery, automate business processes, and help build an integrated construction management platform.';

// Section names the /clean page used before, and the hallway still passes on: each lands on its section here.
function Alias({ id }) {
  return <span id={id} className={styles.alias} />;
}

const UPWORK = 'https://www.upwork.com/freelancers/~01905f084be42da06a?mp_source=share';
const LINKEDIN = 'https://www.linkedin.com/in/alex-bilba-643898190/';
const AVAILABILITY = 'Open to full-time and project opportunities';

const CAPABILITIES = [
  'Product Strategy',
  'UI/UX Design',
  'Technical Project Management',
  'System Design',
  'Software Development',
  'Process Automation',
];

const STACK = [
  ['workflow', ['Figma', 'Linear', 'Notion', 'Claude Code', 'Cursor']],
  ['frontend', ['TypeScript', 'React', 'Next.js', 'Tailwind', 'Webflow']],
  ['backend', ['AWS Lambda', 'DynamoDB', 'Cognito', 'S3 · API Gateway', 'AWS CDK', 'Supabase', 'Neon']],
  ['automation', ['Make.com', 'Zapier', 'Webhooks', 'Postmark / SES']],
];

const APPROACH = [
  ['Understand', 'Identify the business problem, user needs, existing workflows, and constraints.'],
  ['Evaluate', 'Compare available solutions and implementation approaches, including feasibility and trade-offs.'],
  ['Prioritize', 'Define the MVP, clarify requirements, and set a realistic delivery roadmap.'],
  ['Deliver', 'Coordinate or contribute to implementation, validate outcomes, and adapt as requirements evolve.'],
];

function Rule() {
  return <div className={styles.ascii} aria-hidden="true" />;
}

export default function RedesignHome() {
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className={styles.page} data-theme={theme}>
      {/* ── top bar ── */}
      <header className={styles.topbar}>
        <div className={styles.row}>
          <Link to="/" style={{ color: 'inherit', textDecoration: 'none' }}>alex.bilba</Link>
          <span className={`${styles.dim} ${styles.topbarLeftExtra}`}>·</span>
          <span className={`${styles.dim} ${styles.topbarLeftExtra}`}>{PROFESSIONAL_TITLE}</span>
          <span className={`${styles.dim} ${styles.topbarLeftExtra} ${styles.topbarLocation}`}>·</span>
          <span className={`${styles.dim} ${styles.topbarLeftExtra} ${styles.topbarLocation}`}>tacoma / pacific time</span>
        </div>
        <nav className={styles.topbarRight} aria-label="Site navigation">
          {NAV.map(([label, href]) => (
            <a key={href} className={`${styles.navLink} ${styles.desktopOnly}`} href={href}>
              {label}
            </a>
          ))}
          <a className={`${styles.navLink} ${styles.party} ${styles.topbarParty}`} href="/party">full on party</a>
          <a className={`${styles.simpleLink} ${styles.desktopOnly}`} href="/simple">plain text</a>
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
          <ContactLink className={`${styles.ok} ${styles.desktopOnly}`} label="Email me" copiedLabel="✓ copied" />
          <button
            type="button"
            className={styles.menuButton}
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu" aria-expanded={menuOpen} aria-controls="mobile-menu" aria-haspopup="dialog"
          >
            ▤ menu
          </button>
        </nav>
      </header>

      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} items={[...NAV, ['full on party', '/party'], ['plain text', '/simple']]} />

      <main id="main-content" tabIndex={-1}>
        {/* ── hero ── */}
        <section className={styles.hero} id="whoami">
          <Alias id="intro" />
          <div className={styles.heroLabel}><SectionLabel hash="whoami">whoami</SectionLabel></div>
          <h1 className={`${styles.display} ${styles.heroH1}`}>
            From business problems to <span className={styles.ok}>working software</span>.
          </h1>
          <p className={styles.heroIntro}>
            {PROFESSIONAL_TITLE} with over seven years of experience connecting business requirements, design, and technology to deliver digital products.
          </p>
          <ul className={styles.capabilityTags} aria-label="Capabilities" role="list">
            {CAPABILITIES.map((capability) => (
              <li key={capability}>{capability}</li>
            ))}
          </ul>
          <dl className={styles.metaGrid}>
            <dt className={styles.dim}>role</dt>
            <dd>{PROFESSIONAL_TITLE}</dd>
            <dt className={styles.dim}>experience</dt>
            <dd>{INDUSTRY_EXPERIENCE} · {PROJECT_ENGAGEMENT_COUNT} project engagements</dd>
            <dt className={styles.dim}>based</dt>
            <dd>Tacoma, WA · Pacific Time</dd>
            <dt className={styles.dim}>status</dt>
            <dd className={styles.ok}>{AVAILABILITY}</dd>
          </dl>
          <div className={styles.heroActions}>
            <a className={styles.heroPrimary} href="#work">Explore my work</a>
            <a href="#now">Get in touch</a>
          </div>
        </section>

        <Rule />

        {/* ── featured: buildcore ── */}
        <section className={styles.section} id="work">
          <Alias id="buildcore" />
          <div className={study.featureGrid}>
            <div>
              <SectionLabel hash="work">featured work</SectionLabel>
              <h2 className={`${styles.display} ${study.featureTitle}`}>BuildCore</h2>
              <p className={styles.csProse}>{BUILDCORE_SUMMARY}</p>
              <p className={styles.csProse}>{BUILDCORE_OUTCOME}</p>
              <div className={styles.featureLinks}>
                <Link className={`${styles.csBack} ${study.studyLink}`} to={BUILDCORE_PATH}>Read the BuildCore case study →</Link>
                <Link className={`${styles.csBack} ${study.studyLink}`} to={MIGRATION_PATH}>AWS migration deep dive →</Link>
              </div>
            </div>
            <BuildCoreVisual compact />
          </div>
        </section>

        <Rule />

        {/* ── selected client projects ── */}
        <section className={styles.section} id="ship-log">
          <Alias id="projects" />
          <div className={styles.sectionHead}>
            <SectionLabel hash="ship-log">selected work</SectionLabel>
            <h2 className={`${styles.display} ${styles.h2}`}>Selected client projects.</h2>
          </div>
          <div className={styles.shipTable}>
            {SELECTED_PROJECTS.map(({ id, name, year, summary, industry }) => (
              <Link key={id} className={styles.shipRow} to={`/work#${id}`}>
                <span>
                  <span className={styles.dim}>{year} · </span>
                  <span className={styles.shipProject}>{name}</span>
                </span>
                <span className={`${styles.dim} ${styles.shipScope}`}>{summary}</span>
                <span className={`${styles.dim} ${styles.shipIndustry}`}>{industry}</span>
                <span className={styles.ok}>Details →</span>
              </Link>
            ))}
          </div>
          <Link to="/work" className={styles.shipAll}>Explore all work →</Link>
        </section>

        <Rule />

        {/* ── stack ── */}
        <section className={styles.section} id="stack">
          <div className={styles.sectionHead}>
            <SectionLabel hash="stack">the stack</SectionLabel>
            <h2 className={`${styles.display} ${styles.h2}`}>
              Tools I work with.
            </h2>
          </div>
          <div className={styles.stackGrid}>
            {STACK.map(([head, items]) => (
              <div key={head} className={styles.stackCol}>
                <div className={styles.stackColLabel}>{head}/</div>
                {items.map((t) => (
                  <div key={t} className={styles.stackItem}>· {t}</div>
                ))}
              </div>
            ))}
          </div>
        </section>

        <Rule />

        {/* ── professional approach ── */}
        <section className={styles.section} id="how">
          <Alias id="approach" />
          <div className={styles.sectionHead}>
            <SectionLabel hash="how">approach</SectionLabel>
            <h2 className={`${styles.display} ${styles.h2}`}>How I approach projects.</h2>
          </div>
          <ol className={styles.processGrid} role="list">
            {APPROACH.map(([stage, description]) => (
              <li key={stage} className={styles.processCell}>
                <h3 className={styles.processTitle}>{stage}</h3>
                <p className={styles.processBody}>{description}</p>
              </li>
            ))}
          </ol>
        </section>

        <Rule />

        {/* ── now / contact ── */}
        <section className={styles.nowSection} id="now">
          <Alias id="contact" />
          <div className={styles.nowGrid}>
            <div>
              <SectionLabel hash="now">/now</SectionLabel>
              <h2 className={`${styles.display} ${styles.nowH2}`}>
                Get in touch.
              </h2>
              <MailtoLine />
            </div>
            <div>
              <div className={styles.dim} style={{ marginBottom: 18 }}># status</div>
              <div className={styles.statusGrid}>
                <span className={styles.dim}>availability</span>
                <span className={styles.ok}>{CONTACT_AVAILABILITY}</span>
                <span className={styles.dim}>timezone</span>
                <span>Pacific Time</span>
                <span className={styles.dim}>elsewhere</span>
                <span>
                  <a href={UPWORK} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>upwork</a>
                  {' · '}
                  <a href={LINKEDIN} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>linkedin</a>
                </span>
              </div>
            </div>
          </div>
        </section>

      </main>

      {/* ── footer (inverts) ── */}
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
