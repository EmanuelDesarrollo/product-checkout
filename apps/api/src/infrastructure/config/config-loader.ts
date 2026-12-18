import { SSMClient } from '@aws-sdk/client-ssm';
import { type AsyncResult, fail } from '../../shared/result';
import { type AppConfig, parseConfig, type RawEnv } from './app-config';
import { loadSsmSecrets } from './ssm-parameters';

export interface ConfigLoaderDeps {
  env: RawEnv;
  createSsmClient: (region: string) => SSMClient;
}

const defaultDeps = (): ConfigLoaderDeps => ({
  env: process.env,
  createSsmClient: (region) => new SSMClient({ region }),
});

/**
 * Resuelve la configuración del entorno actual:
 * - Local: todo sale de process.env (main.ts carga antes el .env).
 * - Lambda: si existe SSM_PARAMETERS_PREFIX, los secretos se leen de SSM y se
 *   combinan con las variables de entorno no sensibles.
 */
export const resolveConfig = async (
  deps: ConfigLoaderDeps = defaultDeps(),
): AsyncResult<AppConfig, string[]> => {
  const prefix = deps.env.SSM_PARAMETERS_PREFIX?.trim();
  if (!prefix) return parseConfig(deps.env);

  const region = deps.env.AWS_REGION?.trim() || 'us-east-1';
  const secrets = await loadSsmSecrets(deps.createSsmClient(region), prefix);
  if (!secrets.ok) return fail(secrets.error);
  return parseConfig({ ...deps.env, ...secrets.value });
};

let cached: Promise<AppConfig> | undefined;

/**
 * Configuración cacheada por instancia: en Lambda, SSM se consulta solo en el arranque
 * en frío y las invocaciones siguientes reutilizan el resultado.
 * Si la configuración es inválida lanza un error: es un fallo de arranque, no de negocio.
 */
export const getConfig = (deps?: ConfigLoaderDeps): Promise<AppConfig> => {
  cached ??= resolveConfig(deps).then((result) => {
    if (!result.ok) {
      cached = undefined;
      throw new Error(`Invalid configuration:\n- ${result.error.join('\n- ')}`);
    }
    return result.value;
  });
  return cached;
};

/** Solo para tests: limpia la caché entre casos. */
export const resetConfigCache = (): void => {
  cached = undefined;
};
