import type { PaymentGateway } from '../domain/ports/payment-gateway';
import { fail } from '../shared/result';

/**
 * Doble de PaymentGateway para tests. Por defecto todos los métodos fallan, de modo
 * que cada test configura de forma explícita solo las respuestas que necesita.
 */
export const aPaymentGatewayStub = (
  overrides: Partial<Record<keyof PaymentGateway, jest.Mock>> = {},
): PaymentGateway & Record<keyof PaymentGateway, jest.Mock> => ({
  getAcceptanceTokens: jest.fn().mockResolvedValue(fail('PAYMENT_PROVIDER_ERROR')),
  createCardTransaction: jest.fn().mockResolvedValue(fail('PAYMENT_PROVIDER_ERROR')),
  getTransactionStatus: jest.fn().mockResolvedValue(fail('PAYMENT_PROVIDER_ERROR')),
  ...overrides,
});
