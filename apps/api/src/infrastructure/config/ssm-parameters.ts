import { GetParametersCommand, type SSMClient } from '@aws-sdk/client-ssm';
import { type AsyncResult, fail, fromPromise, ok } from '../../shared/result';
import type { RawEnv } from './app-config';

/**
 * Secretos que en AWS viven en SSM Parameter Store (SecureString) y no en variables
 * de entorno de la Lambda. Clave: nombre de la variable; valor: sufijo del parámetro.
 */
export const SSM_SECRET_PARAMETERS = {
  PAYMENT_PROVIDER_BASE_URL: 'payment-provider/base-url',
  PAYMENT_PROVIDER_PUBLIC_KEY: 'payment-provider/public-key',
  PAYMENT_PROVIDER_PRIVATE_KEY: 'payment-provider/private-key',
  PAYMENT_PROVIDER_INTEGRITY_SECRET: 'payment-provider/integrity-secret',
} as const;

/**
 * Lee los secretos bajo un prefijo (p. ej. /product-checkout/) y los devuelve con el
 * nombre de variable de entorno que espera parseConfig.
 */
export const loadSsmSecrets = async (
  client: SSMClient,
  prefix: string,
): AsyncResult<RawEnv, string[]> => {
  const base = prefix.endsWith('/') ? prefix : `${prefix}/`;
  const entries = Object.entries(SSM_SECRET_PARAMETERS).map(
    ([envName, suffix]) => [envName, `${base}${suffix}`] as const,
  );

  const response = await fromPromise(
    () =>
      client.send(
        new GetParametersCommand({
          Names: entries.map(([, name]) => name),
          WithDecryption: true,
        }),
      ),
    // Solo se reporta el tipo de error, nunca el detalle (podría incluir datos sensibles).
    (cause) => [`SSM request failed: ${cause instanceof Error ? cause.name : 'unknown error'}`],
  );
  if (!response.ok) return response;

  const values = new Map(
    (response.value.Parameters ?? []).map((parameter) => [parameter.Name, parameter.Value]),
  );
  const missing = entries.filter(([, name]) => !values.get(name)).map(([, name]) => name);
  if (missing.length > 0) return fail(missing.map((name) => `SSM parameter ${name} not found`));

  return ok(Object.fromEntries(entries.map(([envName, name]) => [envName, values.get(name)])));
};
