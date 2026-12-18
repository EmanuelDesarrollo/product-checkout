import { createAppAsyncThunk } from '../../app/hooks';
import type { AppThunk } from '../../app/store';
import { ApiError, toApiErrorPayload } from '../../shared/api/http-client';
import { generateUuid } from '../../shared/id/uuid';

/** Montos calculados por el backend para el producto y la cantidad del checkout. */
export const fetchQuote = createAppAsyncThunk(
  'checkout/fetchQuote',
  async (_: void, { getState, extra, rejectWithValue }) => {
    const { productId, quantity } = getState().checkout;
    try {
      if (!productId) throw new ApiError(0, 'PRODUCT_NOT_FOUND', 'No product selected');
      return await extra.api.getQuote(productId, quantity);
    } catch (error) {
      return rejectWithValue(toApiErrorPayload(error));
    }
  },
);

/** Tokens de aceptación y enlaces a los términos del proveedor. */
export const fetchPaymentConfig = createAppAsyncThunk(
  'checkout/fetchPaymentConfig',
  async (_: void, { extra, rejectWithValue }) => {
    try {
      return await extra.api.getPaymentConfig();
    } catch (error) {
      return rejectWithValue(toApiErrorPayload(error));
    }
  },
);

/**
 * Crea la transacción. El argumento es el Idempotency-Key: el reducer de `pending` lo
 * guarda (y se persiste) antes de que salga la petición, así un reintento o un refresh
 * a mitad del pago reutiliza la misma llave y el backend no cobra dos veces.
 * El token de la tarjeta se lee del estado: no viaja en el argumento de la acción.
 * No se envía ningún monto: el backend los calcula.
 */
export const payTransaction = createAppAsyncThunk(
  'checkout/pay',
  async (idempotencyKey: string, { getState, extra, rejectWithValue }) => {
    const { productId, quantity, customer, delivery, cardToken, summary } = getState().checkout;
    if (!cardToken) {
      return rejectWithValue({ status: 0, code: 'CARD_TOKEN_MISSING', message: 'No card token' });
    }
    if (!productId || !customer || !delivery || !summary.paymentConfig) {
      return rejectWithValue({ status: 0, code: 'CHECKOUT_INCOMPLETE', message: 'Missing data' });
    }
    try {
      return await extra.api.createTransaction(idempotencyKey, {
        productId,
        quantity,
        customer,
        delivery,
        payment: {
          cardToken,
          installments: 1,
          acceptanceToken: summary.paymentConfig.endUserPolicy.acceptanceToken,
          acceptPersonalAuth: summary.paymentConfig.personalDataAuth.acceptanceToken,
        },
      });
    } catch (error) {
      return rejectWithValue(toApiErrorPayload(error));
    }
  },
);

/** Paga con la llave del intento actual o, si es el primer intento, con una nueva. */
export const pay =
  (): AppThunk<ReturnType<ReturnType<typeof payTransaction>>> => (dispatch, getState) =>
    dispatch(payTransaction(getState().checkout.idempotencyKey ?? generateUuid()));

/**
 * Consulta el estado de la transacción del checkout. El backend sincroniza con el
 * proveedor mientras esté PENDING, así que se llama en polling hasta un estado final.
 */
export const fetchTransaction = createAppAsyncThunk(
  'checkout/fetchTransaction',
  async (_: void, { getState, extra, rejectWithValue }) => {
    const { transactionId } = getState().checkout;
    try {
      if (!transactionId) throw new ApiError(0, 'TRANSACTION_NOT_FOUND', 'No transaction');
      return await extra.api.getTransaction(transactionId);
    } catch (error) {
      return rejectWithValue(toApiErrorPayload(error));
    }
  },
);
