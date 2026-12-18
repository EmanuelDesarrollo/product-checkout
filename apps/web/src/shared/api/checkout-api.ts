import { env } from '../config/env';
import { createHttpClient, type HttpClient } from './http-client';
import type { CreateTransactionRequest, PaymentConfig, Product, Quote, Transaction } from './types';

/** Una función por endpoint de nuestra API. Los thunks dependen de esta interfaz. */
export interface CheckoutApi {
  getProducts(): Promise<Product[]>;
  getProduct(id: string): Promise<Product>;
  getQuote(productId: string, quantity: number): Promise<Quote>;
  getPaymentConfig(): Promise<PaymentConfig>;
  createTransaction(
    idempotencyKey: string,
    request: CreateTransactionRequest,
  ): Promise<Transaction>;
  getTransaction(id: string): Promise<Transaction>;
}

export const createCheckoutApi = (http: HttpClient): CheckoutApi => ({
  getProducts: () => http<Product[]>('/products'),
  getProduct: (id) => http<Product>(`/products/${encodeURIComponent(id)}`),
  getQuote: (productId, quantity) =>
    http<Quote>(
      `/quotes?${new URLSearchParams({ productId, quantity: String(quantity) }).toString()}`,
    ),
  getPaymentConfig: () => http<PaymentConfig>('/payment-config'),
  // El Idempotency-Key lo genera el front una vez por intento de compra y lo reutiliza
  // en los reintentos: así el backend nunca cobra dos veces.
  createTransaction: (idempotencyKey, request) =>
    http<Transaction>('/transactions', {
      method: 'POST',
      body: request,
      headers: { 'Idempotency-Key': idempotencyKey },
    }),
  getTransaction: (id) => http<Transaction>(`/transactions/${encodeURIComponent(id)}`),
});

/** Instancia por defecto apuntando a VITE_API_BASE_URL. */
export const checkoutApi = createCheckoutApi(createHttpClient(env.apiBaseUrl));
