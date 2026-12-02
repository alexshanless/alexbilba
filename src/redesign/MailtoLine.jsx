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
        aria-label={status === 'copied' ? `copied · ${EMAIL}` : `mail ${EMAIL}, copy email address`}
      >
        <span className={styles.mailEdge} aria-hidden="true">▍ </span>
        {status === 'copied' ? (
          <span><span className={styles.prompt} aria-hidden="true">$</span> copied · {EMAIL}</span>
        ) : (
          <span>
            <span className={styles.prompt} aria-hidden="true">$</span> mail {EMAIL}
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
