import type { PaymentOutcome } from '../../domain/entities/transaction';
import type {
  AcceptanceTokens,
  CardChargeRequest,
  ChargeResult,
  PaymentGateway,
} from '../../domain/ports/payment-gateway';
import { type AsyncResult, fail, ok } from '../../shared/result';
import { integritySignature } from './integrity-signature';
import { mapProviderStatus } from './provider-status.mapper';

export interface HttpPaymentGatewayConfig {
  /** URL base del proveedor incluyendo la versión (p. ej. https://.../v1). */
  baseUrl: string;
  publicKey: string;
  privateKey: string;
  integritySecret: string;
  /** Tiempo máximo por petición; evita que la Lambda quede esperando indefinidamente. */
  timeoutMs?: number;
}

type ProviderError = 'PAYMENT_PROVIDER_ERROR';
type Json = Record<string, unknown>;

const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * Adaptador HTTP del puerto PaymentGateway. Es el único lugar que conoce el formato
 * del proveedor: firma, rutas, nombres de campos y estados. Cualquier fallo de red,
 * respuesta no exitosa o cuerpo inesperado se convierte en PAYMENT_PROVIDER_ERROR.
 * Nunca registra llaves, tokens ni el cuerpo de las peticiones.
 */
export class HttpPaymentGateway implements PaymentGateway {
  private readonly baseUrl: string;

  constructor(
    private readonly config: HttpPaymentGatewayConfig,
    // Se inyecta para poder probar el adaptador sin red.
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
  }

  async getAcceptanceTokens(): AsyncResult<AcceptanceTokens, ProviderError> {
    const response = await this.request(`/merchants/${encodeURIComponent(this.config.publicKey)}`, {
      method: 'GET',
    });
    if (!response.ok) return response;

    const data = asRecord(response.value.data);
    const policy = asRecord(data?.presigned_acceptance);
    const personal = asRecord(data?.presigned_personal_data_auth);
    const tokens = [
      policy?.acceptance_token,
      policy?.permalink,
      personal?.acceptance_token,
      personal?.permalink,
    ];
    if (!tokens.every(isNonEmptyString)) return fail('PAYMENT_PROVIDER_ERROR');

    const [policyToken, policyLink, personalToken, personalLink] = tokens as string[];
    return ok({
      endUserPolicy: { token: policyToken, permalink: policyLink },
      personalDataAuth: { token: personalToken, permalink: personalLink },
    });
  }

  async createCardTransaction(
    request: CardChargeRequest,
  ): AsyncResult<ChargeResult, ProviderError> {
    const { amount, reference } = request;
    const body = {
      acceptance_token: request.acceptanceToken,
      accept_personal_auth: request.personalAuthToken,
      amount_in_cents: amount.cents,
      currency: amount.currency,
      signature: integritySignature({
        reference,
        amountInCents: amount.cents,
        currency: amount.currency,
        integritySecret: this.config.integritySecret,
      }),
      customer_email: request.customerEmail.value,
      reference,
      payment_method: {
        type: 'CARD',
        token: request.cardToken,
        installments: request.installments,
      },
    };

    const response = await this.request('/transactions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.privateKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) return response;

    const outcome = toOutcome(response.value);
    if (!outcome?.providerTransactionId) return fail('PAYMENT_PROVIDER_ERROR');
    return ok({ ...outcome, providerTransactionId: outcome.providerTransactionId });
  }

  async getTransactionStatus(
    providerTransactionId: string,
  ): AsyncResult<PaymentOutcome, ProviderError> {
    const response = await this.request(
      `/transactions/${encodeURIComponent(providerTransactionId)}`,
      { method: 'GET' },
    );
    if (!response.ok) return response;

    const outcome = toOutcome(response.value);
    return outcome ? ok(outcome) : fail('PAYMENT_PROVIDER_ERROR');
  }

  /** Ejecuta la petición y devuelve el JSON solo si el status es 2xx. Nunca lanza. */
  private async request(path: string, init: RequestInit): AsyncResult<Json, ProviderError> {
    try {
      const response = await this.fetchFn(`${this.baseUrl}${path}`, {
        ...init,
        signal: AbortSignal.timeout(this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS),
      });
      if (!response.ok) return fail('PAYMENT_PROVIDER_ERROR');
      const json = asRecord(await response.json());
      return json ? ok(json) : fail('PAYMENT_PROVIDER_ERROR');
    } catch {
      // Red caída, timeout o JSON inválido: fallo de infraestructura convertido al riel de error.
      return fail('PAYMENT_PROVIDER_ERROR');
    }
  }
}

/** Lee { data: { id, status, status_message? } } y lo traduce a nuestro PaymentOutcome. */
const toOutcome = (json: Json): PaymentOutcome | undefined => {
  const data = asRecord(json.data);
  if (!data || !isNonEmptyString(data.id) || !isNonEmptyString(data.status)) return undefined;
  return {
    providerTransactionId: data.id,
    status: mapProviderStatus(data.status),
    message: isNonEmptyString(data.status_message) ? data.status_message : undefined,
  };
};

const asRecord = (value: unknown): Json | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Json)
    : undefined;

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0;
