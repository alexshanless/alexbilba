import styles from './CaseStudyBuildCore.module.css';

const EVOLUTION = [
  ['Procurement', 'Vendor sourcing and purchasing'],
  ['Construction', 'Property scoping, estimating, and delivery'],
  ['Internal operations', 'Scheduling, reporting, and catalog management'],
];

export default function BuildCoreVisual() {
  return (
    <figure className={styles.visual}>
      <figcaption>BuildCore product evolution <span>· workflow illustration</span></figcaption>
      <ol role="list">
        {EVOLUTION.map(([phase, scope]) => (
          <li key={phase}>
            <strong>{phase}</strong>
            <span className={styles.visualScope}>{scope}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
