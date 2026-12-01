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
  ['engagement', 'Over three years · concluded'],
  ['roles', 'UI/UX Designer, Technical Project Manager, technical contributor'],
  ['initial team', 'Approximately 5–6 developers'],
  ['internal users', 'Approximately 30 (historical estimate)'],
  ['active projects', 'Approximately 100–150, including scoping (historical estimate)'],
  ['product status', 'Launched and used internally, based on the last known status'],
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
  ['User management', 'Operations needed a dependable way to manage the clients and vendors involved in projects. I built the client and vendor management workflows so staff could maintain those records and use them in day-to-day project work.'],
  ['Property management', 'Teams needed reliable property information before scoping a job. I built workflows to create and edit properties, retrieve and verify external property data, and connect each property record to its construction projects.'],
  ['Project management', 'A single property could have several construction projects, each at a different stage. I built the property-to-project relationship and connected project management workflows to the wider property system so staff could manage each job through its own lifecycle.'],
  ['Scheduling and calendar', 'Project events needed a place in the same system where staff tracked the work. I built scheduling for site visits, progress inspections, walkthroughs, and quality control visits, keeping those events connected to the construction workflow.'],
];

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
          <div className={styles.csKicker}># case study · buildcore</div>
          <h1 className={`${styles.display} ${study.title}`}>
            BuildCore <span className={styles.ok}>From procurement to an integrated business operations platform.</span>
          </h1>
          <div className={study.introGrid}>
            <p className={styles.csProse}>
              I joined a construction and property management company to design a procurement product in Figma.
              Over more than three years, I took on product decisions, technical project management, and
              operations automation, then helped the CTO build the internal portal the business adopted.
            </p>
            <BuildCoreVisual />
            <dl className={study.facts}>
              {FACTS.map(([label, value]) => (
                <Fragment key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </Fragment>
              ))}
            </dl>
          </div>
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
            {MODULES.map(([title, body]) => (
              <div key={title}>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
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
          <Link className={`${styles.csBack} ${study.studyLink}`} to={MIGRATION_PATH}>Read the AWS migration deep dive →</Link>
        </Chapter>

        <Chapter id="outcomes" label="business outcomes" title="One portal for construction operations">
          <p className={styles.csProse}>
            The internal launch replaced Monday.com and consolidated Google Sheets used for reporting, catalog
            management, and other operations. At last report, the platform supported roughly 30 internal
            users and 100–150 active projects, including projects still in scoping.
          </p>
          <div className={study.workflow}>
            <div>
              <h3>Before</h3>
              <p>Staff ran projects in Monday.com, maintained reporting and catalogs in Google Sheets, and used forms and automations to connect parts of the process.</p>
            </div>
            <div>
              <h3>After</h3>
              <p>The internal portal brought construction management, scheduling, reporting, and catalog workflows together around shared operational data.</p>
            </div>
          </div>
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
