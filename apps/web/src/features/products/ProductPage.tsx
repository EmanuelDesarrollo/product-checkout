import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { formatMoney } from '../../shared/format/money';
import { ErrorState } from '../../shared/ui/ErrorState';
import { CardDeliveryModal } from '../checkout/CardDeliveryModal';
import { paths } from '../../app/routes';
import {
  checkoutReset,
  checkoutStarted,
  isFinalStatus,
  stepChanged,
} from '../checkout/checkout.slice';
import { SummaryBackdrop } from '../checkout/SummaryBackdrop';
import styles from './ProductPage.module.css';
import {
  fetchProduct,
  selectProductById,
  selectProductDetailError,
  selectProductDetailStatus,
} from './products.slice';

/** Tope de unidades por compra: el mismo que valida el backend. */
export const MAX_QUANTITY_PER_PURCHASE = 10;

/** Detalle del producto: precio, stock, cantidad y el botón para empezar el pago. */
export function ProductPage() {
  const { productId = '' } = useParams();
  const dispatch = useAppDispatch();
  const product = useAppSelector((state) => selectProductById(state, productId));
  const status = useAppSelector((state) => selectProductDetailStatus(state, productId));
  const error = useAppSelector((state) => selectProductDetailError(state, productId));
  const [quantity, setQuantity] = useState(1);
  const checkout = useAppSelector((state) => state.checkout);
  // El modal se muestra mientras el checkout de ESTE producto está en el paso de pago.
  const isThisCheckout = checkout.productId === productId;
  const paymentOpen = isThisCheckout && checkout.step === 'payment';
  const summaryOpen = isThisCheckout && checkout.step === 'summary' && checkout.cardToken !== null;

  // Tras recargar en el resumen el token ya no existe (vive solo en memoria):
  // se vuelve al formulario, que precarga cliente y entrega.
  const tokenLost = isThisCheckout && checkout.step === 'summary' && checkout.cardToken === null;
  useEffect(() => {
    if (tokenLost) dispatch(stepChanged('payment'));
  }, [dispatch, tokenLost]);

  // Al volver de la pantalla de estado: si el pago ya terminó, la compra se cierra y
  // el próximo intento empieza limpio (con un Idempotency-Key nuevo). Si sigue en
  // PENDING, se regresa al estado para no perder el seguimiento.
  const atStatus = isThisCheckout && checkout.step === 'status';
  const purchaseFinished = atStatus && isFinalStatus(checkout.transactionStatus);
  const paymentInProgress = atStatus && !purchaseFinished && checkout.transactionId !== null;
  useEffect(() => {
    if (purchaseFinished) dispatch(checkoutReset());
  }, [dispatch, purchaseFinished]);

  // Siempre se pide fresco: al volver de un pago el stock debe verse actualizado.
  useEffect(() => {
    void dispatch(fetchProduct(productId));
  }, [dispatch, productId]);

  if (paymentInProgress) return <Navigate to={paths.checkoutStatus} replace />;

  if (!product) {
    if (status === 'failed') {
      const notFound = error?.code === 'PRODUCT_NOT_FOUND';
      return (
        <section className={styles.page}>
          <ErrorState
            error={error}
            onRetry={notFound ? undefined : () => void dispatch(fetchProduct(productId))}
          />
          <Link to="/" className={styles.back}>
            Volver a los productos
          </Link>
        </section>
      );
    }
    return (
      <p role="status" className={styles.muted}>
        Cargando producto…
      </p>
    );
  }

  const maxQuantity = Math.min(product.stock, MAX_QUANTITY_PER_PURCHASE);
  // Si el stock bajó por debajo de lo elegido, se ajusta la cantidad mostrada.
  const selected = Math.min(quantity, Math.max(maxQuantity, 1));
  const soldOut = product.stock <= 0;

  const startCheckout = () => {
    dispatch(checkoutStarted({ productId: product.id, quantity: selected }));
  };

  return (
    <article className={styles.page} aria-labelledby="product-title">
      <Link to="/" className={styles.back}>
        ← Productos
      </Link>

      <div className={styles.layout}>
        <img
          src={product.imageUrl}
          alt={product.name}
          width={600}
          height={600}
          className={styles.image}
          // Imagen principal de la pantalla: se carga de inmediato. React 18 no conoce la
          // prop fetchPriority (llega en React 19), así que se pasa el atributo HTML tal cual.
          {...{ fetchpriority: 'high' }}
        />

        <div className={styles.info}>
          <h1 id="product-title" className={styles.name}>
            {product.name}
          </h1>
          <p className={styles.price}>{formatMoney(product.priceInCents, product.currency)}</p>
          <p className={soldOut ? styles.soldOut : styles.stock} aria-live="polite">
            {soldOut ? 'Agotado' : `${product.stock} unidades disponibles`}
          </p>
          <p className={styles.description}>{product.description}</p>

          {!soldOut && (
            <div className={styles.quantity}>
              <span id="quantity-label">Cantidad</span>
              <div className={styles.stepper} role="group" aria-labelledby="quantity-label">
                <button
                  type="button"
                  aria-label="Quitar una unidad"
                  disabled={selected <= 1}
                  onClick={() => setQuantity(selected - 1)}
                >
                  −
                </button>
                <output aria-live="polite">{selected}</output>
                <button
                  type="button"
                  aria-label="Agregar una unidad"
                  disabled={selected >= maxQuantity}
                  onClick={() => setQuantity(selected + 1)}
                >
                  +
                </button>
              </div>
            </div>
          )}

          <button type="button" className={styles.pay} disabled={soldOut} onClick={startCheckout}>
            Pagar con tarjeta de crédito
          </button>
        </div>
      </div>
      {paymentOpen && <CardDeliveryModal />}
      {summaryOpen && <SummaryBackdrop productName={product.name} />}
    </article>
  );
}
