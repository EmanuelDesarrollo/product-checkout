import { Link, Navigate } from 'react-router';
import { useAppSelector } from '../../app/hooks';
import { paths } from '../../app/routes';
import type { TransactionStatus } from '../../shared/api/types';
import { formatMoney } from '../../shared/format/money';
import { CardBrandLogo } from '../../shared/ui/CardBrandLogo';
import { ErrorState } from '../../shared/ui/ErrorState';
import styles from './StatusPage.module.css';
import { useTransactionPolling } from './useTransactionPolling';

type Outcome = 'approved' | 'declined' | 'error';

const OUTCOME_BY_STATUS: Record<Exclude<TransactionStatus, 'PENDING'>, Outcome> = {
  APPROVED: 'approved',
  DECLINED: 'declined',
  VOIDED: 'declined',
  ERROR: 'error',
};

const COPY: Record<Outcome, { title: string; text: string }> = {
  approved: {
    title: '¡Pago aprobado!',
    text: 'Tu compra quedó confirmada y ya estamos preparando el envío.',
  },
  declined: {
    title: 'Pago rechazado',
    text: 'Tu banco no aprobó el pago. No se hizo ningún cobro.',
  },
  error: {
    title: 'No pudimos procesar el pago',
    text: 'Hubo un problema con el proveedor de pagos. No se hizo ningún cobro.',
  },
};

/** Ícono del resultado: decorativo, el texto del título ya dice lo que pasó. */
function OutcomeIcon({ outcome }: { outcome: Outcome }) {
  const path = {
    approved: 'M7 12.5l3.2 3.2L17 9',
    declined: 'M8.5 8.5l7 7m0-7l-7 7',
    error: 'M12 7v6m0 3.5v.5',
  }[outcome];
  return (
    <svg viewBox="0 0 24 24" className={`${styles.icon} ${styles[outcome]}`} aria-hidden="true">
      <circle cx="12" cy="12" r="11" />
      <path d={path} />
    </svg>
  );
}

/**
 * Estado final del pago. Consulta la transacción en polling hasta que deje de estar
 * PENDING. Al recargar retoma el polling con el transactionId persistido; sin
 * transacción no hay nada que mostrar y vuelve al listado.
 */
export function StatusPage() {
  const { transactionId, transactionStatus, productId, card, delivery, statusCheck } =
    useAppSelector((state) => state.checkout);
  const { timedOut, retry } = useTransactionPolling();

  if (!transactionId) return <Navigate to={paths.products} replace />;

  // Al volver, la página del producto reinicia el checkout y pide el stock actualizado.
  const backLink = (
    <Link to={productId ? paths.product(productId) : paths.products} className={styles.primary}>
      Volver al producto
    </Link>
  );

  if (!transactionStatus || transactionStatus === 'PENDING') {
    return (
      <section className={styles.page} aria-labelledby="status-title">
        <div className={styles.card} role="status" aria-live="polite">
          {timedOut ? (
            <>
              <h1 id="status-title" className={styles.title}>
                Tu pago sigue en proceso
              </h1>
              {statusCheck.error ? (
                <ErrorState error={statusCheck.error} />
              ) : (
                <p className={styles.text}>
                  El proveedor aún no confirma el resultado. Consulta de nuevo en un momento.
                </p>
              )}
              <button type="button" className={styles.primary} onClick={retry}>
                Consultar de nuevo
              </button>
            </>
          ) : (
            <>
              <span className={styles.spinner} aria-hidden="true" />
              <h1 id="status-title" className={styles.title}>
                Estamos procesando tu pago
              </h1>
              <p className={styles.text}>
                Esto puede tardar unos segundos. No cierres esta página.
              </p>
            </>
          )}
        </div>
      </section>
    );
  }

  const outcome = OUTCOME_BY_STATUS[transactionStatus];
  const transaction = statusCheck.transaction;
  return (
    <section className={styles.page} aria-labelledby="status-title">
      <div className={styles.card} role="status" aria-live="polite">
        <OutcomeIcon outcome={outcome} />
        <h1 id="status-title" className={styles.title}>
          {COPY[outcome].title}
        </h1>
        <p className={styles.text}>{COPY[outcome].text}</p>

        {outcome === 'approved' && (
          <dl className={styles.details}>
            {transaction && (
              <div>
                <dt>Total pagado</dt>
                <dd>{formatMoney(transaction.totalInCents, transaction.currency)}</dd>
              </div>
            )}
            {card && (
              <div>
                <dt>Tarjeta</dt>
                <dd className={styles.cardValue}>
                  <CardBrandLogo brand={card.brand} />
                  •••• {card.last4}
                </dd>
              </div>
            )}
            {delivery && (
              <div>
                <dt>Envío a</dt>
                <dd>
                  {delivery.addressLine}, {delivery.city}
                </dd>
              </div>
            )}
            <div>
              <dt>Referencia</dt>
              <dd className={styles.reference}>{transactionId}</dd>
            </div>
          </dl>
        )}

        {backLink}
      </div>
    </section>
  );
}
