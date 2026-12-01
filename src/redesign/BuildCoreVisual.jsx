import styles from './BuildCoreVisual.module.css';

const VIEWS = {
  overview: {
    title: 'Operations overview',
    description: 'A sample BuildCore dashboard with a project review queue, schedule and team summaries, and a property list.',
  },
  procurement: {
    title: 'Purchase requests',
    description: 'An illustrative early procurement wireframe showing a request queue and the details needed to review one request.',
  },
  users: {
    title: 'Users',
    description: 'A sample user directory showing a client and a vendor organization, their roles, and record status.',
    columns: ['Organization', 'Role', 'Status'],
    rows: [
      ['Alder Row Housing', 'Client', 'Active'],
      ['Juniper Field Works', 'Vendor', 'Active'],
    ],
  },
  properties: {
    title: 'Properties',
    description: 'Two fictional property cards showing verification status and the number of linked construction projects.',
  },
  projects: {
    title: 'Projects',
    description: 'Two fictional construction projects linked to the same property, each with its own lifecycle status.',
    columns: ['Project', 'Property', 'Stage'],
    rows: [
      ['Entry repairs', 'Alder Row', 'Scoping'],
      ['Unit refresh', 'Alder Row', 'Quality check'],
    ],
  },
  calendar: {
    title: 'Calendar',
    description: 'A sample schedule showing a site visit on Monday, a progress inspection on Tuesday, and a walkthrough on Wednesday.',
  },
};

const NAVIGATION = ['Home', 'Properties', 'Calendar', 'Users', 'Analytics'];

const REVIEW_ITEMS = [
  ['DEMO-14', 'Estimate approval', 'Today', 'SR', 'Pre-construction'],
  ['DEMO-21', 'Walkthrough review', 'Yesterday', 'JC', 'Quality check'],
  ['DEMO-35', 'Vendor confirmation', 'Monday', 'SR', 'Construction'],
];

const SAMPLE_PROPERTIES = [
  ['Alder Row', 'Residential', 'Active'],
  ['Birch Court', 'Residential', 'In scoping'],
];

const SAMPLE_EVENTS = [
  ['Mon 10', 'Site visit', 'Alder Row'],
  ['Tue 11', 'Progress inspection', 'Birch Court'],
  ['Wed 12', 'Walkthrough', 'Alder Row'],
];

function SampleTable({ columns, rows }) {
  return (
    <table className={styles.sampleTable}>
      <thead>
        <tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map(([record, related, status]) => (
          <tr key={record}>
            <th scope="row">{record}</th>
            <td>{related}</td>
            <td><span className={styles.badge}>{status}</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Overview() {
  return (
    <div className={styles.dashboard}>
      <div className={styles.dashboardBar}>
        <strong><span aria-hidden="true">▤</span> BuildCore</strong>
        <span className={styles.dashboardSearch}>⌕ Search workspace</span>
      </div>
      <div className={styles.dashboardLayout}>
        <div className={styles.sidebar}>
          {NAVIGATION.map((label) => <span key={label}>{label}</span>)}
        </div>
        <div className={styles.dashboardContent}>
          <div className={styles.dashboardTitle}>Operations overview</div>
          <div className={styles.dashboardPanel}>
            <div className={styles.queueLabel}>Needs your attention</div>
            <table className={`${styles.sampleTable} ${styles.dashboardTable}`}>
              <thead><tr><th>Project</th><th>Submitted</th><th>Assignee</th><th>Stage</th></tr></thead>
              <tbody>
                {REVIEW_ITEMS.map(([id, task, submitted, initials, stage]) => (
                  <tr key={id}>
                    <th scope="row">{id}<small>{task}</small></th>
                    <td>{submitted}</td>
                    <td><span className={styles.initials}>{initials}</span></td>
                    <td><span className={styles.badge} data-stage={stage}>{stage}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.dashboardSummary}>
            <div><span>Schedule</span><strong>Site visit</strong><small>Mon 10 · Alder Row</small></div>
            <div><span>Team</span><strong>8 members</strong><small>1 invite pending</small></div>
            <div><span>Invoices</span><strong>2 open</strong><small>Awaiting payment</small></div>
          </div>
          <div className={styles.dashboardPanel}>
            <table className={`${styles.sampleTable} ${styles.dashboardTable} ${styles.propertyTable}`}>
              <thead><tr><th>Property</th><th>Type</th><th>Status</th></tr></thead>
              <tbody>
                {SAMPLE_PROPERTIES.map(([name, type, status]) => (
                  <tr key={name}><th scope="row">{name}</th><td>{type}</td><td><span className={styles.badge}>{status}</span></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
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

function Properties() {
  return (
    <ul className={styles.propertyCards} role="list">
      <li>
        <strong>Alder Row</strong>
        <span>2 linked projects</span>
        <span className={styles.badge}>Verified</span>
      </li>
      <li>
        <strong>Birch Court</strong>
        <span>1 linked project</span>
        <span className={styles.badge}>Review needed</span>
      </li>
    </ul>
  );
}

function Calendar() {
  return (
    <ul className={styles.calendar} role="list">
      {SAMPLE_EVENTS.map(([day, event, property]) => (
        <li key={day}>
          <span>{day}</span>
          <strong>{event}</strong>
          <small>{property}</small>
        </li>
      ))}
    </ul>
  );
}

const SAMPLE_VIEWS = { procurement: Procurement, properties: Properties, calendar: Calendar };

export default function BuildCoreVisual({ view = 'overview', compact = false }) {
  const { title, description, columns, rows } = VIEWS[view];
  const SampleView = SAMPLE_VIEWS[view];
  const caption = view === 'procurement' ? 'Early procurement concept' : `BuildCore · ${title}`;

  return (
    <figure className={`${styles.figure} ${compact ? styles.compact : ''}`} data-preview={view}>
      <div className={styles.window} role="img" aria-label={description}>
        {view === 'overview' ? <Overview /> : (
          <div className={styles.screen}>
            <div className={styles.screenTitle}>{title}</div>
            {SampleView ? <SampleView /> : <SampleTable columns={columns} rows={rows} />}
          </div>
        )}
      </div>
      <figcaption><span>{caption}</span> · Illustrative reconstruction with fictional data</figcaption>
    </figure>
  );
}
