import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import styles from './RedesignHome.module.css';
import study from './CaseStudyBuildCore.module.css';
import { useTheme } from './useTheme';
import CaseStudyHeader from './CaseStudyHeader';
import SectionLabel from './SectionLabel';
import BuildCoreVisual from './BuildCoreVisual';
import { MIGRATION_METRICS, MIGRATION_PATH, STUDIO_CREDIT } from './buildcoreContent';

const FACTS = [
  ['industry', 'Construction and property management'],
  ['roles', 'UI/UX Designer, Technical Project Manager, technical contributor'],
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

const ENGINEERING_STATS = [
  [MIGRATION_METRICS.backendTests, 'backend tests'],
  [MIGRATION_METRICS.mirroredTables, 'DynamoDB tables mirrored'],
  [MIGRATION_METRICS.entityTypes, 'entity types migrated'],
  [MIGRATION_METRICS.soakWindows, 'validated soak windows'],
];

const EVOLUTION = [
  ['UI/UX design', 'I designed procurement workflows for the original Valorem initiative.'],
  ['Technical project management', 'I defined the roadmap and recruited the team as the product expanded into scoping and construction.'],
  ['Operations automation', 'I worked with the CTO to improve day-to-day workflows in the tools staff already used.'],
  ['Hands-on development', 'The CTO and I built out the internal portal. I later implemented the phased AWS migration.'],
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
  ['users', 'User management', 'Operations needed a dependable way to manage the clients and vendors involved in projects. I built the client and vendor management workflows so staff could maintain those records and use them in day-to-day project work.'],
  ['properties', 'Property management', 'Teams needed reliable property information before scoping a job. I built workflows to create and edit properties, retrieve and verify external property data, and connect each property record to its construction projects.'],
  ['projects', 'Project management', 'A single property could have several construction projects, each at a different stage. I built the property-to-project relationship and connected project management workflows to the wider property system so staff could manage each job through its own lifecycle.'],
  ['calendar', 'Scheduling and calendar', 'Project events needed a place in the same system where staff tracked the work. I built scheduling for site visits, progress inspections, walkthroughs, and quality control visits, keeping those events connected to the construction workflow.'],
];

function Statistics({ items, compact = false }) {
  return (
    <ul className={`${study.stats} ${compact ? study.engineeringStats : ''}`} role="list">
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

      <main className={study.main}>
        <header className={study.intro}>
          <div className={study.introGrid}>
            <div>
              <div className={styles.csKicker}># case study · buildcore</div>
              <h1 className={`${styles.display} ${study.title}`}>
                BuildCore <span className={styles.ok}>From procurement to an integrated business operations platform.</span>
              </h1>
              <p className={styles.csProse}>
                I joined a construction and property management company to design procurement workflows in Figma.
                I went on to lead product delivery, automate operations, and help the CTO build the internal portal.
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
            The original Valorem initiative started with a procurement brief. My first assignment was to design
            it in Figma. As we worked through how purchasing decisions were made, it became clear that
            procurement depended on work that happened earlier. Staff needed to scope properties, estimate
            costs, and manage vendors before they could procure materials or services.
          </p>
          <p className={styles.csProse}>
            Those requirements expanded the product into construction project management. Valorem evolved into
            BuildCore as part of the same product journey. I used design to work through how these processes
            connected and where a shared workflow would help.
          </p>
          <div className={study.chapterVisual}><BuildCoreVisual view="procurement" /></div>
        </Chapter>

        <Chapter id="delivery" label="product and team" title="From designing workflows to leading delivery">
          <p className={styles.csProse}>
            I had been studying React independently and building personal software projects since 2019.
            That helped me reason about application logic, technical feasibility, and implementation
            constraints in design discussions. I translated business requirements into technical specifications,
            proposed features, decided how workflows should behave, and evaluated implementation approaches.
            I brought my product proposals to the CTO for review and took responsibility for roadmap planning
            and MVP prioritization.
          </p>
          <p className={styles.csProse}>
            I recruited a frontend developer who set up the first application on Supabase. As the scope grew,
            I recruited and onboarded more frontend and backend developers. The team reached roughly five to six
            people in the initial development phase, with some variation over time. I defined requirements,
            coordinated delivery and priorities, and helped make infrastructure decisions. The team established
            the AWS foundation we would later reuse.
          </p>
          <p className={styles.csProse}>
            Expanding requirements and development costs made it harder to define a manageable first release.
            The application rolled out to a limited group for scoping and vendor management. Broader construction
            operations continued in Monday.com and supporting tools.
          </p>
          <figure className={study.evolution}>
            <figcaption>How my role and the product evolved</figcaption>
            <ol role="list">
              {EVOLUTION.map(([role, milestone]) => (
                <li key={role}><strong>{role}</strong><span>{milestone}</span></li>
              ))}
            </ol>
          </figure>
        </Chapter>

        <Chapter id="operations" label="operations and portal" title="Learning from the tools the business already used">
          <p className={styles.csProse}>
            I worked directly with the CTO on operational research and automation. I evaluated the tools
            available, replaced manual paperwork with digital forms, and automated repetitive administrative
            steps using Monday.com, Make.com, Zapier, Google Forms, and Google Sheets.
          </p>
          <p className={styles.csProse}>
            For example, I introduced approval for project deadline changes and recorded schedule adjustments in
            the activity history so staff could trace what changed. Working inside the existing tools showed me
            which problems could be solved with a form or an automation and which workflows needed a
            common system.
          </p>
          <h3 className={study.subheading}>A shared portal became practical</h3>
          <p className={styles.csProse}>
            When AI coding agents became capable of working directly in repositories, the CTO independently
            prototyped an internal portal on Supabase. I reviewed the prototype and proposed reusing the AWS
            foundation. For this organization, the existing investment, access patterns and future scale, opportunity
            to consolidate data, operating costs, and maintenance burden made reuse worth pursuing.
          </p>
          <p className={styles.csProse}>
            The CTO and I divided feature development and expanded the portal into a platform for construction
            management, reporting, analytics, and catalog management. Coding agents helped us work in the
            repositories while we owned the product and engineering decisions.
          </p>
        </Chapter>

        <Chapter id="contributions" label="individual contributions" title="Four modules I owned">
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
          <p className={styles.csProse}>
            These modules supported the wider lifecycle. The CTO and I shared responsibility for building the
            portal, including the workflows beyond the modules described here.
          </p>
        </Chapter>

        <Chapter id="migration" label="architecture consolidation" title="One data model, with a reversible cutover">
          <p className={styles.csProse}>
            The Supabase/PostgreSQL internal portal and the existing AWS platform used separate backends and data
            models. That duplicated work and added maintenance overhead. I independently designed, planned, and
            implemented a phased migration to the existing AWS serverless infrastructure over roughly two to
            three months. My goals were to reuse the existing investment, consolidate data, and give the
            platform room to scale while protecting production operations and data integrity.
          </p>
          <p className={styles.csProse}>
            I mirrored writes to both systems, compared records in the background, and built validation
            gates before reads could switch. The read change was reversible by entity. Supabase
            authentication stayed in place where needed for session continuity. Zero downtime was a design
            objective. My engagement ended before I could verify the final production read cutover or its
            downtime outcome.
          </p>
          <figure className={study.architecture}>
            <figcaption>Migration design</figcaption>
            <ol role="list">
              <li><strong>Supabase / PostgreSQL</strong><span>Production writes stayed authoritative.</span></li>
              <li><strong>Dual-write mirror</strong><span>The same changes flowed to the existing AWS infrastructure.</span></li>
              <li><strong>DynamoDB</strong><span>Shadow reads compared both stores. Validation gates controlled whether reads could switch.</span></li>
            </ol>
          </figure>
          <div className={study.migrationScale} role="region" aria-labelledby="migration-scale-title">
            <h3 id="migration-scale-title">Migration validation</h3>
            <Statistics items={ENGINEERING_STATS} compact />
            <p>Figures from the migration deep dive. Pending owner confirmation before publication.</p>
          </div>
          <Link className={study.deepDiveLink} to={MIGRATION_PATH}>Read the AWS migration deep dive →</Link>
        </Chapter>

        <Chapter id="outcomes" label="business outcomes" title="One portal for construction operations">
          <p className={styles.csProse}>
            The internal portal took over construction workflows previously run in Monday.com and consolidated
            reporting and catalog data from Google Sheets. At last report, the platform supported roughly 30 internal
            users and 100–150 active projects, including projects still in scoping.
          </p>
          <figure className={study.workflow}>
            <figcaption>From separate tools to shared workflows</figcaption>
            <div className={study.workflowGrid}>
              {WORKFLOWS.map(([phase, label, items]) => (
                <div key={phase}>
                  <h3>{phase} · {label}</h3>
                  <ul role="list">{items.map((item) => <li key={item}>{item}</li>)}</ul>
                </div>
              ))}
            </div>
          </figure>
          <p className={styles.csProse}>
            Centralizing the work reduced reliance on third-party tools and manual workarounds. The company
            gained more control over workflows specific to its business, and staff had a more traceable
            record of operational changes.
          </p>
        </Chapter>

        <Chapter id="reflection" label="professional reflection" title="What I took from the engagement">
          <p className={styles.csProse}>
            I learned to understand the work as it happens before designing the software around it. That made
            it easier to decide what belonged in the first release, where an existing tool was enough, and which
            parts of the long-term product justified custom development.
          </p>
          <p className={styles.csProse}>
            I also learned to treat prior technical investments and reversibility as product decisions. Reusing
            the AWS foundation gave us a starting point, and making the migration reversible gave the business
            options. As development tools changed, connecting business requirements, design, and engineering
            remained the part of the work I was accountable for.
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
