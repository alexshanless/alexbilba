import { FiBarChart2, FiBell, FiCalendar, FiClipboard, FiFolder, FiHome, FiMenu, FiSearch, FiUsers } from 'react-icons/fi';
import styles from './BuildCoreVisual.module.css';

const VIEWS = {
  procurement: {
    title: 'Purchase requests',
    description: 'An illustrative early procurement wireframe showing a request queue and the details needed to review one request.',
  },
  users: {
    title: 'Users',
    description: 'BuildCore Users view with a fictional client and vendor directory with role and invitation status, plus the active vendor’s assignment.',
  },
  properties: {
    title: 'Properties',
    description: 'BuildCore Properties view with a fictional property directory showing verification status and the selected property’s two linked construction projects.',
  },
  projects: {
    title: 'Projects',
    description: 'BuildCore Projects view with two fictional projects at Alder Row with separate stages and the quality check to walkthrough handoff for Unit refresh.',
  },
  calendar: {
    title: 'Calendar',
    description: 'BuildCore Calendar view with three fictional days with times and properties for a site visit, progress inspection, and walkthrough.',
  },
};

const LINKED_PROJECTS = [
  ['Entry repairs', 'DEMO-14', 'Pre-construction'],
  ['Unit refresh', 'DEMO-21', 'Quality check'],
];

const SAMPLE_EVENTS = [
  ['Mon 10', '09:00', 'Site visit', 'Alder Row'],
  ['Tue 11', '11:30', 'Progress inspection', 'Birch Court'],
  ['Wed 12', '14:00', 'Walkthrough', 'Alder Row'],
];

const DASHBOARD_IMAGE = '/images/buildcore-dashboard.webp';

const WORKSPACE_NAV = [
  ['overview', 'Home', FiHome],
  ['properties', 'Properties', FiClipboard],
  ['projects', 'Projects', FiFolder],
  ['calendar', 'Calendar', FiCalendar],
  ['users', 'Users', FiUsers],
  ['analytics', 'Analytics', FiBarChart2],
];

function Workspace({ view, title, children }) {
  return (
    <div className={styles.workspace}>
      <div className={styles.dashboardBar}>
        <FiMenu />
        <strong>Build<span>Core</span></strong>
        <span className={styles.searchPreview}><FiSearch /> Search</span>
        <FiBell className={styles.notification} />
        <span className={styles.avatar}>SR</span>
      </div>
      <div className={styles.workspaceLayout}>
        <div className={styles.workspaceNav}>
          {WORKSPACE_NAV.map(([id, label, icon]) => {
            const Icon = icon;
            return (
              <span key={id} className={id === view ? styles.selectedNav : undefined}>
                <Icon /><span>{label}</span>
              </span>
            );
          })}
        </div>
        <div className={styles.screen}>
          <div className={styles.screenTitle}>{title}</div>
          {children}
        </div>
      </div>
    </div>
  );
}

function SampleTable({ title, columns, rows }) {
  return (
    <div className={styles.tablePanel}>
      <div className={styles.panelTitle}>{title}</div>
      <table className={styles.sampleTable}>
        <thead>
          <tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(([record, detail, category, status]) => (
            <tr key={record}>
              <th scope="row">{record}<small>{detail}</small></th>
              <td>{category}</td>
              <td><span className={styles.badge} data-stage={status}>{status}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DashboardImage({ compact }) {
  return (
    <figure className={styles.figure} data-preview="overview">
      <img
        className={styles.dashboardImage}
        src={DASHBOARD_IMAGE}
        srcSet={`/images/buildcore-dashboard-780.webp 780w, ${DASHBOARD_IMAGE} 1563w`}
        sizes="(max-width: 768px) 90vw, 600px"
        width={1563}
        height={1152}
        alt="BuildCore dashboard showing the project review queue, calendar and team summaries, open invoices, and the property list."
        loading={compact ? 'lazy' : 'eager'}
        fetchPriority={compact ? undefined : 'high'}
        decoding="async"
      />
      <figcaption>
        <span>BuildCore · Operations overview</span> · Screenshot with fictional data
        {!compact && <> · <a className={styles.fullImageLink} href={DASHBOARD_IMAGE} target="_blank" rel="noreferrer">View full size ↗</a></>}
      </figcaption>
    </figure>
  );
}

function Procurement() {
  return (
    <div className={styles.procurement}>
      <div>
        <strong>Request queue</strong>
        <ul role="list">
          <li>Door hardware <span>In review</span></li>
          <li>Paint supplies <span>Draft</span></li>
        </ul>
      </div>
      <div>
        <strong>Door hardware</strong>
        <dl>
          <dt>Property</dt><dd>Alder Row</dd>
          <dt>Needed for</dt><dd>Entry repairs</dd>
          <dt>Decision</dt><dd>Awaiting approval</dd>
        </dl>
      </div>
    </div>
  );
}

function Users() {
  return (
    <>
      <SampleTable title="Client and vendor directory" columns={['Organization', 'Role', 'Access']} rows={[
        ['Alder Row Housing', 'Property team', 'Client', 'Active'],
        ['Juniper Field Works', 'Field services', 'Vendor', 'Active'],
        ['Cedar Bench Supply', 'Materials supplier', 'Vendor', 'Invite pending'],
      ]} />
      <div className={styles.detailPanel}>
        <span>Vendor assignment</span>
        <strong>Juniper Field Works · Entry repairs</strong>
        <small>Alder Row · Assigned to site visit</small>
      </div>
    </>
  );
}

function Properties() {
  return (
    <>
      <SampleTable title="Property records" columns={['Property', 'Type', 'Verification']} rows={[
        ['Alder Row', '2 linked projects', 'Residential', 'Verified'],
        ['Birch Court', '1 linked project', 'Residential', 'Review needed'],
      ]} />
      <div className={styles.detailPanel}>
        <span>Alder Row · Linked projects</span>
        <ul className={styles.detailList} role="list">
          {LINKED_PROJECTS.map(([name, id, stage]) => (
            <li key={id}><strong>{name}</strong><span className={styles.badge} data-stage={stage}>{stage}</span></li>
          ))}
        </ul>
      </div>
    </>
  );
}

function Projects() {
  return (
    <>
      <SampleTable title="Project register" columns={['Project', 'Property', 'Stage']} rows={
        LINKED_PROJECTS.map(([name, id, stage]) => [name, id, 'Alder Row', stage])
      } />
      <div className={styles.detailPanel}>
        <span>Unit refresh · Next handoff</span>
        <strong>Quality check → Walkthrough</strong>
        <small>Confirm the visit before closing the punch list.</small>
      </div>
    </>
  );
}

function Calendar() {
  return (
    <>
      <div className={styles.calendarRange}><strong><FiCalendar /> Week of Jun 10</strong><span>Week</span></div>
      <ul className={styles.calendar} role="list">
        {SAMPLE_EVENTS.map(([day, time, event, property]) => (
          <li key={day}>
            <span>{day}</span>
            <div>
              <small>{time}</small>
              <strong>{event}</strong>
              <small>{property}</small>
            </div>
          </li>
        ))}
      </ul>
      <div className={styles.detailPanel}>
        <span>Next visit</span>
        <strong>Alder Row · Entry repairs</strong>
        <small>Mon 10 · Juniper Field Works</small>
      </div>
    </>
  );
}

const SAMPLE_VIEWS = { procurement: Procurement, users: Users, properties: Properties, projects: Projects, calendar: Calendar };

export default function BuildCoreVisual({ view = 'overview', compact = false }) {
  if (view === 'overview') return <DashboardImage compact={compact} />;

  const { title, description } = VIEWS[view];
  const SampleView = SAMPLE_VIEWS[view];
  const caption = view === 'procurement' ? 'Early procurement concept' : `BuildCore · ${title}`;

  return (
    <figure className={`${styles.figure} ${compact ? styles.compact : ''}`} data-preview={view}>
      <div className={styles.window} role="img" aria-label={description}>
        {view === 'procurement' ? (
          <div className={styles.screen}>
            <div className={styles.screenTitle}>{title}</div>
            <SampleView />
          </div>
        ) : (
          <Workspace view={view} title={title}><SampleView /></Workspace>
        )}
      </div>
      <figcaption><span>{caption}</span> · Illustrative reconstruction with fictional data</figcaption>
    </figure>
  );
}
