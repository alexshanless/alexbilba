import { useClipboard } from './useClipboard';

const EMAIL = 'direct@alexbilba.com';

export default function ContactLink({ className, style, label, copiedLabel = '✓ copied', onClick }) {
  const { copy, status } = useClipboard(2000);

  function handle(e) {
    copy(EMAIL);
    onClick?.(e);
  }

  return (
    <a className={className} style={style} href={`mailto:${EMAIL}`} onClick={handle}>
      <span aria-hidden="true">{status === 'copied' ? copiedLabel : label}</span>
      <span className="sr-only">Email {EMAIL}</span>
      <span className="sr-only" role="status">{status === 'copied' ? 'Email address copied.' : ''}</span>
    </a>
  );
}
