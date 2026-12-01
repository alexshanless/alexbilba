import styles from './BuildCoreVisual.module.css';

const VIEWS = {
  overview: {
    title: 'Operations overview',
    description: 'A sample BuildCore dashboard with a workspace sidebar, a project review queue, and upcoming site visits.',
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

const NAVIGATION = [
  ['overview', 'Overview'],
  ['projects', 'Projects'],
  ['properties', 'Properties'],
  ['calendar', 'Calendar'],
  ['users', 'Users'],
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
    <>
      <div className={styles.queue}>
        <div className={styles.queueLabel}>Review queue</div>
        <SampleTable columns={['Task', 'Project', 'Status']} rows={[
          ['Review estimate', 'Entry repairs', 'Ready'],
          ['Confirm walkthrough', 'Unit refresh', 'Scheduled'],
        ]} />
      </div>
      <div className={styles.dashboardEvent}>
        <span>Next on the calendar</span>
        <strong>Site visit · Alder Row</strong>
        <small>Mon 10 · 09:00</small>
      </div>
    </>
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

const SAMPLE_VIEWS = { overview: Overview, procurement: Procurement, properties: Properties, calendar: Calendar };

export default function BuildCoreVisual({ view = 'overview', compact = false }) {
  const { title, description, columns, rows } = VIEWS[view];
  const SampleView = SAMPLE_VIEWS[view];
  const caption = view === 'procurement' ? 'Early procurement concept' : `BuildCore · ${title}`;

  return (
    <figure className={`${styles.figure} ${compact ? styles.compact : ''}`} data-preview={view}>
      <div className={styles.window} role="img" aria-label={description}>
        {view === 'overview' && (
          <div className={styles.sidebar}>
            <strong>BuildCore</strong>
            {NAVIGATION.map(([id, label]) => (
              <span key={id} className={id === view ? styles.active : undefined}>{label}</span>
            ))}
          </div>
        )}
        <div className={styles.screen}>
          <div className={styles.screenTitle}>{title}</div>
          {SampleView ? <SampleView /> : <SampleTable columns={columns} rows={rows} />}
        </div>
      </div>
      <figcaption><span>{caption}</span> · Illustrative reconstruction with fictional data</figcaption>
    </figure>
  );
}
