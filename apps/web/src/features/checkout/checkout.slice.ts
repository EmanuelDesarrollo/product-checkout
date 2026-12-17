import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { CustomerInput, DeliveryInput, TransactionStatus } from '../../shared/api/types';

/** Pasos del flujo: producto → tarjeta y entrega → resumen → estado final. */
export type CheckoutStep = 'product' | 'payment' | 'summary' | 'status';

export type CardBrand = 'VISA' | 'MASTERCARD';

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
}

/**
 * Campos que redux-persist guarda en localStorage para recuperar el progreso al refrescar.
 * El tipo excluye cardToken: agregarlo aquí por error no compila.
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
] as const satisfies readonly Exclude<keyof CheckoutState, 'cardToken'>[];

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
};

/**
 * Slice del checkout (Flux: acción → reducer → store → vista). Por ahora solo las
 * transiciones básicas; las tareas siguientes agregan datos de pago y la transacción.
 */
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
    /** Vuelve al producto y descarta todo, incluido el token en memoria. */
    checkoutReset() {
      return initialCheckoutState;
    },
  },
});

export const { checkoutStarted, stepChanged, checkoutReset } = checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;
