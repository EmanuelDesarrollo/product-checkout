/**
 * Configuración pública del front. Todo lo que está aquí termina en el bundle y lo
 * puede ver cualquiera: por eso solo URLs y la llave PÚBLICA del proveedor, nunca secretos.
 * En Jest este módulo se reemplaza por test/env-stub.cjs (import.meta no existe en CommonJS).
 */
export interface WebEnv {
  apiBaseUrl: string;
  paymentProviderBaseUrl: string;
  paymentProviderPublicKey: string;
}

export const env: WebEnv = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? '',
  paymentProviderBaseUrl: import.meta.env.VITE_PAYMENT_PROVIDER_BASE_URL ?? '',
  paymentProviderPublicKey: import.meta.env.VITE_PAYMENT_PROVIDER_PUBLIC_KEY ?? '',
};
