import { type ReactNode, useEffect, useId, useRef } from 'react';
import styles from './Backdrop.module.css';

interface BackdropProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Backdrop estilo Material: la pantalla de atrás queda visible (atenuada) y una capa
 * frontal sube desde abajo con el contenido. Se cierra con Escape, el botón o tocando
 * la capa de atrás; el foco va al panel y vuelve al cerrar.
 */
export function Backdrop({ title, onClose, children }: BackdropProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, []);

  return (
    <div className={styles.root}>
      {/* La capa de atrás: tocarla cierra el panel (el botón Cerrar hace lo mismo con teclado). */}
      <div className={styles.scrim} aria-hidden="true" onClick={onClose} />
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={styles.front}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose();
        }}
      >
        <span className={styles.handle} aria-hidden="true" />
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          <button type="button" className={styles.close} aria-label="Cerrar" onClick={onClose}>
            ×
          </button>
        </header>
        <div className={styles.body}>{children}</div>
      </section>
    </div>
  );
}
