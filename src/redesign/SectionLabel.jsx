import styles from './RedesignHome.module.css';
import { useClipboard } from './useClipboard';

export default function SectionLabel({ hash, children }) {
  const { copy, status } = useClipboard();

  function copyLink() {
    const url = new URL(window.location.href);
    url.hash = hash;
    window.history.replaceState(window.history.state, '', url);
    copy(url.href);
  }

  return (
    <div>
      <button
        type="button"
        className={styles.secLabel}
        onClick={copyLink}
        aria-label={`Copy link to ${children}`}
      >
        #<span className={styles.secCursor} aria-hidden="true">▍</span> {children}
        {status === 'copied' && <span className={styles.linkToast} aria-hidden="true">$ link copied</span>}
      </button>
      <span className="sr-only" role="status">
        {status === 'copied' ? 'Section link copied.' : status === 'unavailable' ? 'Copy unavailable. The section link is in the address bar.' : ''}
      </span>
    </div>
  );
}
