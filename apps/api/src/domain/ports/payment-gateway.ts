import type { AsyncResult } from '../../shared/result';
import type { PaymentOutcome } from '../entities/transaction';
import type { Email } from '../value-objects/email';
import type { Money } from '../value-objects/money';

/** Términos que el usuario debe aceptar antes de pagar. */
export interface AcceptanceDocument {
  /** Token que demuestra la aceptación y se envía al crear el cobro. */
  token: string;
  /** Enlace al documento legal que se muestra al usuario. */
  permalink: string;
}

export interface AcceptanceTokens {
  /** Política de uso del proveedor (aceptación obligatoria). */
  endUserPolicy: AcceptanceDocument;
  /** Autorización de tratamiento de datos personales. */
  personalDataAuth: AcceptanceDocument;
}

/** Datos necesarios para cobrar con una tarjeta ya tokenizada por el front. */
export interface CardChargeRequest {
  reference: string;
  /** Monto total calculado por el backend, nunca el que envía el front. */
  amount: Money;
  customerEmail: Email;
  /** Token de la tarjeta: el número, el CVC y la fecha nunca llegan al backend. */
  cardToken: string;
  installments: number;
  acceptanceToken: string;
  personalAuthToken: string;
}

/** Al crear el cobro, el proveedor siempre devuelve su propio id de transacción. */
export type ChargeResult = PaymentOutcome & { providerTransactionId: string };

/**
 * Puerto hacia el proveedor de pagos. El adaptador traduce sus estados y formatos
 * a estos tipos; ningún tipo del proveedor sale de la capa de infraestructura.
 */
export interface PaymentGateway {
  getAcceptanceTokens(): AsyncResult<AcceptanceTokens, 'PAYMENT_PROVIDER_ERROR'>;

  createCardTransaction(
    request: CardChargeRequest,
  ): AsyncResult<ChargeResult, 'PAYMENT_PROVIDER_ERROR'>;

  getTransactionStatus(
    providerTransactionId: string,
  ): AsyncResult<PaymentOutcome, 'PAYMENT_PROVIDER_ERROR'>;
}
