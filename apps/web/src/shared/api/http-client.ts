import type { ApiErrorBody } from './types';

/** Error de red o de la API, con el código que el front usa para decidir qué mostrar. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Versión serializable del error, apta para guardarse en Redux (rejectWithValue). */
export interface ApiErrorPayload {
  status: number;
  code: string;
  message: string;
}

export const toApiErrorPayload = (error: unknown): ApiErrorPayload =>
  error instanceof ApiError
    ? { status: error.status, code: error.code, message: error.message }
    : { status: 0, code: 'UNKNOWN_ERROR', message: 'Unexpected error' };

export interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  headers?: Record<string, string>;
}

export type HttpClient = <T>(path: string, options?: RequestOptions) => Promise<T>;

const DEFAULT_TIMEOUT_MS = 15_000;

const isApiErrorBody = (value: unknown): value is ApiErrorBody =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as ApiErrorBody).error === 'string' &&
  typeof (value as ApiErrorBody).message === 'string';

/**
 * Cliente HTTP mínimo sobre fetch. Convierte cualquier fallo (red, timeout, status
 * no 2xx) en ApiError, así los thunks manejan un solo tipo de error.
 */
export const createHttpClient = (
  baseUrl: string,
  // Se inyecta para probar sin red; por defecto el fetch del navegador.
  fetchFn: typeof fetch = (...args) => globalThis.fetch(...args),
  timeoutMs = DEFAULT_TIMEOUT_MS,
): HttpClient => {
  const base = baseUrl.replace(/\/+$/, '');

  return async <T>(path: string, { method = 'GET', body, headers }: RequestOptions = {}) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    try {
      response = await fetchFn(`${base}${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      throw controller.signal.aborted
        ? new ApiError(0, 'TIMEOUT', 'The server took too long to respond')
        : new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server');
    } finally {
      clearTimeout(timer);
    }

    const payload: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      if (isApiErrorBody(payload)) {
        throw new ApiError(response.status, payload.error, payload.message);
      }
      throw new ApiError(response.status, `HTTP_${response.status}`, 'Unexpected server response');
    }
    return payload as T;
  };
};
