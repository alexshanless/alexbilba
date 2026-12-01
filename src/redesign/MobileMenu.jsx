import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import ContactLink from './ContactLink';
import styles from './RedesignHome.module.css';

export default function MobileMenu({ open, onClose, items }) {
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && !dialog.open) {
      dialog.showModal();
      closeButtonRef.current.focus({ preventScroll: true });
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const close = () => dialogRef.current.close();

  return (
    <dialog id="mobile-menu" ref={dialogRef} className={styles.mobileOverlay} aria-label="Site menu" onClose={onClose}>
      <div className={styles.overlayTop}>
        <Link to="/" style={{ color: 'inherit', textDecoration: 'none' }} onClick={close}>alex.bilba</Link>
        <button type="button" className={styles.overlayClose} onClick={close} aria-label="Close menu" ref={closeButtonRef}>
          ✗
        </button>
      </div>
      <nav className={styles.overlayNav} aria-label="Mobile site navigation">
        {items.map(([label, href]) => (
          href.startsWith('#') || href.startsWith('/#') ? (
            <a key={href} href={href} onClick={close}>{label}</a>
          ) : (
            <Link key={href} to={href} onClick={close}>{label}</Link>
          )
        ))}
      </nav>
      <ContactLink className={styles.overlayStatus} label="→ email me" onClick={close} />
    </dialog>
  );
}
