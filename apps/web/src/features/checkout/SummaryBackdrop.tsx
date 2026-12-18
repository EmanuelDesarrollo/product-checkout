import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { paths } from '../../app/routes';
import { formatMoney } from '../../shared/format/money';
import { Backdrop } from '../../shared/ui/Backdrop';
import { CardBrandLogo } from '../../shared/ui/CardBrandLogo';
import { ErrorState } from '../../shared/ui/ErrorState';
import { stepChanged } from './checkout.slice';
import { fetchPaymentConfig, fetchQuote, pay } from './checkout.thunks';
import styles from './SummaryBackdrop.module.css';

/**
 * Paso 3: resumen con los montos que calcula el backend (producto + tarifa base +
 * envío = total), aceptación de los términos del proveedor y el botón de pago.
 */
export function SummaryBackdrop({ productName }: { productName: string }) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { quantity, card, delivery, summary } = useAppSelector((state) => state.checkout);
  const { quote, paymentConfig } = summary;
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedDataPolicy, setAcceptedDataPolicy] = useState(false);

  useEffect(() => {
    void dispatch(fetchQuote());
    void dispatch(fetchPaymentConfig());
  }, [dispatch]);

  const paying = summary.payStatus === 'loading';
  const canPay = Boolean(quote && paymentConfig && acceptedTerms && acceptedDataPolicy && !paying);

  const onPay = async () => {
    const result = await dispatch(pay());
    if (result.meta.requestStatus === 'fulfilled') void navigate(paths.checkoutStatus);
  };

  const loadError = summary.quoteError ?? summary.paymentConfigError;
  const retryLoad = () => {
    if (summary.quoteStatus === 'failed') void dispatch(fetchQuote());
    if (summary.paymentConfigStatus === 'failed') void dispatch(fetchPaymentConfig());
  };

  return (
    <Backdrop title="Resumen de tu compra" onClose={() => dispatch(stepChanged('product'))}>
      <div className={styles.content}>
        <p className={styles.product}>
          {productName} <span className={styles.muted}>× {quantity}</span>
        </p>

        {loadError && <ErrorState error={loadError} onRetry={retryLoad} />}

        {quote ? (
          <dl className={styles.amounts}>
            <dt>Producto</dt>
            <dd>{formatMoney(quote.productAmountInCents, quote.currency)}</dd>
            <dt>Tarifa base</dt>
            <dd>{formatMoney(quote.baseFeeInCents, quote.currency)}</dd>
            <dt>Envío</dt>
            <dd>{formatMoney(quote.deliveryFeeInCents, quote.currency)}</dd>
            <dt className={styles.total}>Total</dt>
            <dd className={styles.total}>{formatMoney(quote.totalInCents, quote.currency)}</dd>
          </dl>
        ) : (
          !loadError && (
            <p role="status" className={styles.muted}>
              Calculando el total…
            </p>
          )
        )}

        {card && (
          <div className={styles.detail}>
            <CardBrandLogo brand={card.brand} />
            <span>•••• {card.last4}</span>
          </div>
        )}
        {delivery && (
          <p className={styles.detail}>
            Entrega en {delivery.addressLine}, {delivery.city}, {delivery.region}
          </p>
        )}
        <button
          type="button"
          className={styles.link}
          onClick={() => dispatch(stepChanged('payment'))}
        >
          Cambiar tarjeta o dirección
        </button>

        {paymentConfig && (
          <div className={styles.terms}>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
              />
              <span>
                Acepto el{' '}
                <a href={paymentConfig.endUserPolicy.permalink} target="_blank" rel="noreferrer">
                  reglamento de uso
                </a>{' '}
                del proveedor de pagos.
              </span>
            </label>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={acceptedDataPolicy}
                onChange={(e) => setAcceptedDataPolicy(e.target.checked)}
              />
              <span>
                Autorizo el{' '}
                <a href={paymentConfig.personalDataAuth.permalink} target="_blank" rel="noreferrer">
                  tratamiento de mis datos personales
                </a>
                .
              </span>
            </label>
          </div>
        )}

        {summary.payError && <ErrorState error={summary.payError} />}

        <button
          type="button"
          className={styles.pay}
          disabled={!canPay}
          aria-busy={paying}
          onClick={() => void onPay()}
        >
          {paying
            ? 'Procesando pago…'
            : quote
              ? `Pagar ${formatMoney(quote.totalInCents, quote.currency)}`
              : 'Pagar'}
        </button>
      </div>
    </Backdrop>
  );
}
