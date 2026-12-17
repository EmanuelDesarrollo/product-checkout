import type { AcceptanceTokens, PaymentGateway } from '../../domain/ports/payment-gateway';
import type { AsyncResult } from '../../shared/result';

export type GetPaymentConfigError = 'PAYMENT_PROVIDER_ERROR';

/**
 * Obtiene los tokens de aceptación y los enlaces a los términos del proveedor,
 * que el front muestra antes de pagar y luego reenvía al crear la transacción.
 */
export class GetPaymentConfigUseCase {
  constructor(private readonly paymentGateway: PaymentGateway) {}

  execute(): AsyncResult<AcceptanceTokens, GetPaymentConfigError> {
    return this.paymentGateway.getAcceptanceTokens();
  }
}
