import styles from './RedesignHome.module.css';
import { useClipboard } from './useClipboard';

const EMAIL = 'direct@alexbilba.com';

export default function MailtoLine() {
  const { copy, status } = useClipboard();

  return (
    <div>
      <button
        type="button"
        className={`${styles.term} ${styles.mailLine}`}
        onClick={() => copy(EMAIL)}
        aria-label={`Copy email address: ${EMAIL}`}
      >
        <span className={styles.mailEdge} aria-hidden="true">▍ </span>
        {status === 'copied' ? (
          <span><span className={styles.prompt}>$</span> copied · {EMAIL}</span>
        ) : (
          <span>
            <span className={styles.prompt}>$</span> mail {EMAIL}
            <span className={`${styles.cursor} ${styles.cursorBlink}`} aria-hidden="true">_</span>
          </span>
        )}
      </button>
      <div className={styles.mailHint}>
        {status === 'unavailable' ? <a href={`mailto:${EMAIL}`}>Open in your email app</a> : '→ copy email'}
      </div>
      <span className="sr-only" role="status">
        {status === 'copied' ? 'Email address copied.' : status === 'unavailable' ? 'Copy unavailable. Use the email link.' : ''}
      </span>
    </div>
  );
}
