import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import styles from './RedesignHome.module.css';
import study from './CaseStudyBuildCore.module.css';
import { useTheme } from './useTheme';
import CaseStudyHeader from './CaseStudyHeader';
import SectionLabel from './SectionLabel';
import BuildCoreVisual from './BuildCoreVisual';
import { MIGRATION_PATH, STUDIO_CREDIT } from './buildcoreContent';

const FACTS = [
  ['industry', 'Construction and property management'],
  ['engagement', 'Concluded'],
  ['product status', 'Launched for internal use at last report'],
];

const ENGAGEMENT_STATS = [
  ['3+', 'years on the product'],
  ['5–6', 'developers managed initially', 'Historical estimate'],
  ['~30', 'internal platform users', 'Historical estimate'],
  ['~100–150', 'concurrent projects, including scoping', 'Historical estimate'],
  ['4', 'core modules I owned'],
  ['2–3', 'months to implement migration', 'Approximate duration'],
];

const EVOLUTION = [
  ['UI/UX design', 'I mapped the first workflows and drew on years of building React projects to identify implementation constraints during design.'],
  ['Technical project management', 'I turned business requirements into technical specifications, decided how features would work, and set the MVP and roadmap. I took proposals to the CTO for review and recruited and managed frontend and backend developers.'],
  ['Operations automation', 'I replaced paperwork with digital forms and automated routine admin in the tools staff already used.'],
  ['Hands-on development', 'The CTO later prototyped the internal portal in Supabase. I proposed reusing the AWS foundation to consolidate data and avoid maintaining duplicate infrastructure. We split feature development.'],
];

const WORKFLOWS = [
  ['Before', 'Work spread across tools', [
    'Monday.com', 'Google Sheets', 'Google Forms', 'Manual communication', 'Zapier and Make.com automations',
  ]],
  ['After', 'Shared operational records in BuildCore', [
    'Property management', 'Construction project management', 'Client and vendor management',
    'Scheduling', 'Reporting and analytics', 'Catalog management',
  ]],
];

const SECTIONS = [
  ['discovery', 'Discovery'],
  ['delivery', 'Product and team'],
  ['operations', 'Operations and portal'],
  ['contributions', 'Contribution modules'],
  ['migration', 'Migration'],
  ['outcomes', 'Outcomes'],
  ['reflection', 'Reflection'],
];

const LIFECYCLE = [
  'Scope', 'Estimate', 'Approve', 'Procure', 'Execute', 'Quality check', 'Walk through', 'Resolve punch list', 'Complete',
];

const MODULES = [
  ['users', 'User management', 'I built the workflows staff used to maintain client and vendor records and connect those organizations to active projects. Keeping those records in the portal supported the team’s day-to-day project work.'],
  ['properties', 'Property management', 'I built the workflows for creating and editing properties. Staff could bring in and verify external data before scoping a job, then link each construction project to the same property record.'],
  ['projects', 'Project management', 'I designed and built the relationship between properties and projects. Staff could run several jobs at the same site while keeping their stages, approvals, and handoffs separate.'],
  ['calendar', 'Scheduling and calendar', 'I built scheduling for site visits, progress inspections, walkthroughs, and quality checks. Staff could see upcoming events in the same system where they tracked construction work.'],
];

function Statistics({ items }) {
  return (
    <ul className={study.stats} role="list">
      {items.map(([value, label, note]) => (
        <li key={label}>
          <strong>{value}</strong>
          <span>{label}</span>
          {note && <small>{note}</small>}
        </li>
      ))}
    </ul>
  );
}

function Chapter({ id, label, title, children }) {
  return (
    <section id={id} className={study.chapter} aria-labelledby={id + '-title'}>
      <SectionLabel hash={id}>{label}</SectionLabel>
      <h2 id={id + '-title'} className={`${styles.display} ${study.chapterTitle}`}>{title}</h2>
      {children}
    </section>
  );
}

export default function CaseStudyBuildCore() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className={styles.page} data-theme={theme}>
      <CaseStudyHeader theme={theme} onToggleTheme={toggleTheme} />

      <main className={study.main} id="main-content" tabIndex={-1}>
        <header className={study.intro}>
          <div className={study.introGrid}>
            <div>
              <div className={styles.csKicker}># case study · buildcore</div>
              <h1 className={`${styles.display} ${study.title}`}>
                BuildCore <span className={styles.ok}>From procurement to an integrated business operations platform.</span>
              </h1>
              <p className={styles.csProse}>
                BuildCore grew from a procurement brief into an internal platform for construction and property operations.
                I led product delivery and partnered with the CTO to build the portal.
              </p>
            </div>
            <BuildCoreVisual />
          </div>
          <div className={study.engagementScale} role="region" aria-labelledby="engagement-scale-title">
            <h2 id="engagement-scale-title" className={study.statsHeading}>Engagement at a glance</h2>
            <Statistics items={ENGAGEMENT_STATS} />
          </div>
          <dl className={study.facts}>
            {FACTS.map(([label, value]) => (
              <Fragment key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </Fragment>
            ))}
          </dl>
        </header>

        <nav className={study.contents} aria-label="Case study contents">
          <span className={styles.dim}>On this page</span>
          {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
        </nav>

        <Chapter id="discovery" label="origins and discovery" title="The brief started with procurement">
          <p className={styles.csProse}>
            I joined Valorem to design procurement in Figma. Purchasing depended on earlier decisions about property
            scope, estimates, and vendors. I used the design to show where those decisions fit before an order could
            be placed. As the brief expanded into construction management, that work became BuildCore.
          </p>
          <div className={study.chapterVisual}><BuildCoreVisual view="procurement" /></div>
        </Chapter>

        <Chapter id="delivery" label="product and team" title="From designing workflows to leading delivery">
          <figure className={study.evolution}>
            <figcaption>How my role and the product evolved</figcaption>
            <ol role="list">
              {EVOLUTION.map(([role, milestone]) => (
                <li key={role}><strong>{role}</strong><span>{milestone}</span></li>
              ))}
            </ol>
          </figure>
          <p className={styles.csProse}>
            The first Supabase release went to a limited group for scoping and vendor management. Expanding
            requirements and development costs shaped that rollout. The development team established the AWS
            foundation in the same phase.
          </p>
        </Chapter>

        <Chapter id="operations" label="operations and portal" title="From separate tools to one portal">
          <p className={styles.csProse}>
            I added <strong>deadline approvals and a schedule change log</strong> in the tools staff already used.
            Staff could see which dates had moved. Working inside those tools showed me which workflows needed a
            shared record and which a form or automation could already handle.
          </p>
          <figure className={study.workflow}>
            <figcaption>Operational workflow before and after BuildCore</figcaption>
            <div className={study.workflowGrid}>
              {WORKFLOWS.map(([phase, label, items]) => (
                <div key={phase}>
                  <h3>{phase} · {label}</h3>
                  <ul role="list">{items.map((item) => <li key={item}>{item}</li>)}</ul>
                </div>
              ))}
            </div>
          </figure>
        </Chapter>

        <Chapter id="contributions" label="individual contributions" title="What I built">
          <div className={study.modules}>
            {MODULES.map(([view, title, body]) => (
              <article key={view} className={study.module}>
                <h3>{title}</h3>
                <p>{body}</p>
                <BuildCoreVisual view={view} compact />
              </article>
            ))}
          </div>
          <figure className={study.lifecycle}>
            <figcaption>The wider construction project lifecycle</figcaption>
            <ol>
              {LIFECYCLE.map((step) => <li key={step}>{step}</li>)}
            </ol>
          </figure>
        </Chapter>

        <Chapter id="migration" label="architecture consolidation" title="One data model, with a reversible cutover">
          <p className={styles.csProse}>
            The two backends used separate data models and duplicated maintenance. I <strong>independently
            planned and implemented</strong> the phased migration to AWS. Supabase Auth stayed in place where
            needed for session continuity. I designed for reversibility and zero downtime. The final production
            read cutover and downtime remained unverified when I left.
          </p>
          <figure className={study.architecture}>
            <figcaption>Migration design</figcaption>
            <ol role="list">
              <li><strong>Supabase / PostgreSQL</strong><span>Production writes stayed authoritative.</span></li>
              <li><strong>Dual-write mirror</strong><span>The same changes flowed to the existing AWS infrastructure.</span></li>
              <li><strong>DynamoDB</strong><span>Shadow reads compared both stores. Validation gates controlled whether reads could switch.</span></li>
            </ol>
          </figure>
          <Link className={study.deepDiveLink} to={MIGRATION_PATH}>Read the AWS migration deep dive →</Link>
        </Chapter>

        <Chapter id="outcomes" label="business outcomes" title="Less manual coordination">
          <ul className={study.outcomes}>
            <li>
              <strong>Construction moved into BuildCore.</strong> The portal took over workflows previously run in Monday.com.
            </li>
            <li>
              <strong>Operational data came together.</strong> Reporting and catalog data moved out of separate Google Sheets.
            </li>
            <li>
              <strong>Teams relied less on workarounds.</strong> The business gained more control over its workflows and staff could trace changes in shared records.
            </li>
          </ul>
        </Chapter>

        <Chapter id="reflection" label="professional reflection" title="What I took from the engagement">
          <p className={styles.csProse}>
            Working through the same approvals, exceptions, and handoffs as staff made it easier to decide
            what belonged in the MVP and where the existing tools were enough.
          </p>
          <Link className={`${styles.csBack} ${study.studyLink}`} to="/work">← All work</Link>
        </Chapter>
      </main>

      <footer className={styles.footer}>
        <span>© 2026 alex bilba · tacoma</span>
        <span>{STUDIO_CREDIT}</span>
      </footer>
    </div>
  );
}
