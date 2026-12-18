import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AppThunk } from '../../app/store';
import { toApiErrorPayload, type ApiErrorPayload } from '../../shared/api/http-client';
import type {
  CustomerInput,
  DeliveryInput,
  PaymentConfig,
  Quote,
  Transaction,
  TransactionStatus,
} from '../../shared/api/types';
import type { CardBrand } from '../../shared/card/detect-brand';
import type { CardInput } from '../../shared/card/validate-card';
import {
  fetchPaymentConfig,
  fetchQuote,
  fetchTransaction,
  payTransaction,
} from './checkout.thunks';

/** Pasos del flujo: producto → tarjeta y entrega → resumen → estado final. */
export type CheckoutStep = 'product' | 'payment' | 'summary' | 'status';

export type { CardBrand };

/** Estado del envío del formulario de tarjeta y entrega (no se persiste). */
export interface PaymentDetailsSubmission {
  status: 'idle' | 'submitting' | 'failed';
  error: ApiErrorPayload | null;
}

export type RequestStatus = 'idle' | 'loading' | 'succeeded' | 'failed';

/** Datos del resumen y estado del pago. Efímero: al refrescar se vuelven a pedir. */
export interface SummaryState {
  quote: Quote | null;
  quoteStatus: RequestStatus;
  quoteError: ApiErrorPayload | null;
  paymentConfig: PaymentConfig | null;
  paymentConfigStatus: RequestStatus;
  paymentConfigError: ApiErrorPayload | null;
  payStatus: RequestStatus;
  payError: ApiErrorPayload | null;
}

const initialSummaryState: SummaryState = {
  quote: null,
  quoteStatus: 'idle',
  quoteError: null,
  paymentConfig: null,
  paymentConfigStatus: 'idle',
  paymentConfigError: null,
  payStatus: 'idle',
  payError: null,
};

/** Estado final del pago. Final = cualquiera distinto de PENDING. */
export const isFinalStatus = (status: TransactionStatus | null): status is TransactionStatus =>
  status !== null && status !== 'PENDING';

/** Última respuesta de la transacción (no se persiste: al refrescar se vuelve a consultar). */
export interface StatusCheckState {
  transaction: Transaction | null;
  requestStatus: RequestStatus;
  error: ApiErrorPayload | null;
}

const initialStatusCheckState: StatusCheckState = {
  transaction: null,
  requestStatus: 'idle',
  error: null,
};

/** Lo único de la tarjeta que se guarda: nunca el número, el CVC ni el vencimiento. */
export interface CardSummary {
  brand: CardBrand;
  last4: string;
}

export interface CheckoutState {
  step: CheckoutStep;
  productId: string | null;
  quantity: number;
  customer: CustomerInput | null;
  delivery: DeliveryInput | null;
  card: CardSummary | null;
  /** Token de la tarjeta: vive solo en memoria, NUNCA se persiste (ver PERSISTED_CHECKOUT_FIELDS). */
  cardToken: string | null;
  /** UUID v4 por intento de compra: los reintentos lo reutilizan y el backend no cobra dos veces. */
  idempotencyKey: string | null;
  transactionId: string | null;
  transactionStatus: TransactionStatus | null;
  paymentDetails: PaymentDetailsSubmission;
  summary: SummaryState;
  statusCheck: StatusCheckState;
}

/**
 * Campos que redux-persist guarda en localStorage para recuperar el progreso al refrescar.
 * El tipo excluye cardToken (y el estado efímero del envío): agregarlo aquí por error no compila.
 */
export const PERSISTED_CHECKOUT_FIELDS = [
  'step',
  'productId',
  'quantity',
  'customer',
  'delivery',
  'card',
  'idempotencyKey',
  'transactionId',
  'transactionStatus',
] as const satisfies readonly Exclude<
  keyof CheckoutState,
  'cardToken' | 'paymentDetails' | 'summary' | 'statusCheck'
>[];

export const initialCheckoutState: CheckoutState = {
  step: 'product',
  productId: null,
  quantity: 1,
  customer: null,
  delivery: null,
  card: null,
  cardToken: null,
  idempotencyKey: null,
  transactionId: null,
  transactionStatus: null,
  paymentDetails: { status: 'idle', error: null },
  summary: initialSummaryState,
  statusCheck: initialStatusCheckState,
};

/** Slice del checkout (Flux: acción → reducer → store → vista). */
const checkoutSlice = createSlice({
  name: 'checkout',
  initialState: initialCheckoutState,
  reducers: {
    /** Empieza una compra nueva desde la página del producto. */
    checkoutStarted(_state, action: PayloadAction<{ productId: string; quantity: number }>) {
      return { ...initialCheckoutState, ...action.payload, step: 'payment' };
    },
    stepChanged(state, action: PayloadAction<CheckoutStep>) {
      state.step = action.payload;
    },
    paymentDetailsSubmitting(state) {
      state.paymentDetails = { status: 'submitting', error: null };
    },
    /** La tarjeta ya se tokenizó: se guarda solo marca, últimos 4 y el token (en memoria). */
    paymentDetailsSubmitted(
      state,
      action: PayloadAction<{
        customer: CustomerInput;
        delivery: DeliveryInput;
        card: CardSummary;
        cardToken: string;
      }>,
    ) {
      Object.assign(state, action.payload);
      state.paymentDetails = { status: 'idle', error: null };
      state.step = 'summary';
    },
    paymentDetailsFailed(state, action: PayloadAction<ApiErrorPayload>) {
      state.paymentDetails = { status: 'failed', error: action.payload };
    },
    /** Cierra el formulario sin pagar: vuelve al producto conservando lo ya escrito. */
    paymentDetailsCancelled(state) {
      state.step = 'product';
      state.paymentDetails = { status: 'idle', error: null };
    },
    /** Vuelve al producto y descarta todo, incluido el token en memoria. */
    checkoutReset() {
      return initialCheckoutState;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchQuote.pending, (state) => {
        state.summary.quoteStatus = 'loading';
        state.summary.quoteError = null;
      })
      .addCase(fetchQuote.fulfilled, (state, action) => {
        state.summary.quoteStatus = 'succeeded';
        state.summary.quote = action.payload;
      })
      .addCase(fetchQuote.rejected, (state, action) => {
        state.summary.quoteStatus = 'failed';
        state.summary.quoteError = action.payload ?? toApiErrorPayload(action.error);
      })
      .addCase(fetchPaymentConfig.pending, (state) => {
        state.summary.paymentConfigStatus = 'loading';
        state.summary.paymentConfigError = null;
      })
      .addCase(fetchPaymentConfig.fulfilled, (state, action) => {
        state.summary.paymentConfigStatus = 'succeeded';
        state.summary.paymentConfig = action.payload;
      })
      .addCase(fetchPaymentConfig.rejected, (state, action) => {
        state.summary.paymentConfigStatus = 'failed';
        state.summary.paymentConfigError = action.payload ?? toApiErrorPayload(action.error);
      })
      .addCase(payTransaction.pending, (state, action) => {
        // Se guarda la llave antes de enviar: si la página se recarga, se reutiliza.
        state.idempotencyKey = action.meta.arg;
        state.summary.payStatus = 'loading';
        state.summary.payError = null;
      })
      .addCase(payTransaction.fulfilled, (state, action) => {
        state.summary.payStatus = 'succeeded';
        state.transactionId = action.payload.id;
        state.transactionStatus = action.payload.status;
        state.statusCheck = {
          transaction: action.payload,
          requestStatus: 'succeeded',
          error: null,
        };
        // El token es de un solo uso: ya se consumió.
        state.cardToken = null;
        state.step = 'status';
      })
      .addCase(payTransaction.rejected, (state, action) => {
        const error = action.payload ?? toApiErrorPayload(action.error);
        state.summary.payStatus = 'failed';
        state.summary.payError = error;
        // Sin token (p. ej. tras recargar) hay que volver a ingresar la tarjeta.
        if (error.code === 'CARD_TOKEN_MISSING') state.step = 'payment';
      })
      .addCase(fetchTransaction.pending, (state) => {
        state.statusCheck.requestStatus = 'loading';
        state.statusCheck.error = null;
      })
      .addCase(fetchTransaction.fulfilled, (state, action) => {
        state.statusCheck = {
          transaction: action.payload,
          requestStatus: 'succeeded',
          error: null,
        };
        state.transactionStatus = action.payload.status;
      })
      .addCase(fetchTransaction.rejected, (state, action) => {
        state.statusCheck.requestStatus = 'failed';
        state.statusCheck.error = action.payload ?? toApiErrorPayload(action.error);
      });
  },
});

export const {
  checkoutStarted,
  stepChanged,
  checkoutReset,
  paymentDetailsSubmitting,
  paymentDetailsSubmitted,
  paymentDetailsFailed,
  paymentDetailsCancelled,
} = checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;

export interface PaymentDetailsInput {
  customer: CustomerInput;
  delivery: DeliveryInput;
  card: CardInput;
}

/**
 * Tokeniza la tarjeta con el proveedor y guarda el resultado.
 * Es un thunk manual y no createAsyncThunk a propósito: createAsyncThunk copia el
 * argumento en action.meta.arg, y así el número y el CVC quedarían dentro de acciones
 * de Redux (DevTools, middlewares). Aquí ninguna acción lleva datos de la tarjeta.
 */
export const submitPaymentDetails =
  ({ customer, delivery, card }: PaymentDetailsInput): AppThunk<Promise<boolean>> =>
  async (dispatch, _getState, { paymentProvider }) => {
    dispatch(paymentDetailsSubmitting());
    try {
      const { token, brand, last4 } = await paymentProvider.tokenizeCard(card);
      dispatch(
        paymentDetailsSubmitted({ customer, delivery, card: { brand, last4 }, cardToken: token }),
      );
      return true;
    } catch (error) {
      dispatch(paymentDetailsFailed(toApiErrorPayload(error)));
      return false;
    }
  };
