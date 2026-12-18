import { detectBrand, type CardBrand } from '../card/detect-brand';
import { lastFour, onlyDigits } from '../card/formatters';
import { parseExpiry, type CardInput } from '../card/validate-card';
import { env } from '../config/env';
import { ApiError, createHttpClient, type HttpClient } from './http-client';

/** Lo que queda de la tarjeta tras tokenizarla: el token y datos no sensibles. */
export interface TokenizedCard {
  token: string;
  brand: CardBrand;
  last4: string;
}

export interface PaymentProviderApi {
  tokenizeCard(card: CardInput): Promise<TokenizedCard>;
}

interface TokenResponse {
  status: string;
  data: { id: string };
}

export interface PaymentProviderConfig {
  baseUrl: string;
  publicKey: string;
}

/**
 * La config es válida si la URL es absoluta (http/https) y hay llave pública. Con un
 * placeholder del .env.example (p. ej. "<...>") el navegador resolvería la URL como una
 * ruta relativa a la página y la petición iría a nuestro propio sitio.
 */
export const isPaymentProviderConfigured = ({ baseUrl, publicKey }: PaymentProviderConfig) =>
  /^https?:\/\/[^\s<>]+$/.test(baseUrl) && /^[^\s<>]+$/.test(publicKey);

/**
 * Tokeniza la tarjeta directamente con el proveedor usando la llave PÚBLICA.
 * Así el número, el CVC y el vencimiento nunca pasan por nuestro backend.
 */
export const createPaymentProviderApi = (
  http: HttpClient,
  config: PaymentProviderConfig,
): PaymentProviderApi => ({
  async tokenizeCard(card) {
    if (!isPaymentProviderConfigured(config)) {
      throw new ApiError(
        0,
        'PAYMENT_PROVIDER_NOT_CONFIGURED',
        'Payment provider is not configured',
      );
    }
    const digits = onlyDigits(card.number);
    const expiry = parseExpiry(card.expiry);
    const brand = detectBrand(digits);
    // El formulario ya validó; esto solo protege si se llama con datos inválidos.
    if (!expiry || !brand) throw new ApiError(0, 'INVALID_CARD_DATA', 'Invalid card data');

    let response: TokenResponse;
    try {
      response = await http<TokenResponse>('/tokens/cards', {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.publicKey}` },
        body: {
          number: digits,
          cvc: card.cvc,
          exp_month: String(expiry.month).padStart(2, '0'),
          exp_year: String(expiry.year % 100).padStart(2, '0'),
          card_holder: card.holder.trim().replace(/\s+/g, ' '),
        },
      });
    } catch (error) {
      // 422: el proveedor rechazó los datos de la tarjeta (no es una falla de red).
      if (error instanceof ApiError && error.status === 422) {
        throw new ApiError(422, 'INVALID_CARD_DATA', 'The card data was rejected');
      }
      throw error;
    }

    if (response?.status !== 'CREATED' || typeof response.data?.id !== 'string') {
      throw new ApiError(0, 'PAYMENT_PROVIDER_ERROR', 'Unexpected tokenization response');
    }
    return { token: response.data.id, brand, last4: lastFour(digits) };
  },
});

/** Instancia por defecto con la URL y la llave pública del proveedor. */
export const paymentProviderApi = createPaymentProviderApi(
  createHttpClient(env.paymentProviderBaseUrl),
  { baseUrl: env.paymentProviderBaseUrl, publicKey: env.paymentProviderPublicKey },
);
