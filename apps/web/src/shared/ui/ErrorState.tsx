import type { ApiErrorPayload } from '../api/http-client';
import styles from './ErrorState.module.css';

/** Mensajes para el usuario según el código de error de la API o de red. */
const MESSAGE_BY_CODE: Record<string, string> = {
  NETWORK_ERROR: 'No pudimos conectar con el servidor. Revisa tu conexión.',
  TIMEOUT: 'El servidor tardó demasiado en responder.',
  PRODUCT_NOT_FOUND: 'Este producto no existe o ya no está disponible.',
  INVALID_CARD_DATA: 'No pudimos validar la tarjeta. Revisa los datos e inténtalo de nuevo.',
  PAYMENT_PROVIDER_ERROR: 'El proveedor de pagos no respondió. Inténtalo de nuevo.',
  PAYMENT_PROVIDER_NOT_CONFIGURED: 'El pago con tarjeta no está disponible en este momento.',
  OUT_OF_STOCK: 'Ya no hay unidades suficientes de este producto.',
};

const DEFAULT_MESSAGE = 'Algo salió mal. Inténtalo de nuevo.';

export const errorMessageFor = (error: ApiErrorPayload | null): string =>
  (error && MESSAGE_BY_CODE[error.code]) ?? DEFAULT_MESSAGE;

interface ErrorStateProps {
  error: ApiErrorPayload | null;
  onRetry?: () => void;
}

/** Bloque de error con reintento opcional; role="alert" para que lo anuncien los lectores de pantalla. */
export function ErrorState({ error, onRetry }: ErrorStateProps) {
  return (
    <div role="alert" className={styles.box}>
      <p>{errorMessageFor(error)}</p>
      {onRetry && (
        <button type="button" className={styles.retry} onClick={onRetry}>
          Reintentar
        </button>
      )}
    </div>
  );
}
