import { fail, ok, type Result } from '../../shared/result';

/** Configuración tipada del API. Se construye una sola vez al arrancar. */
export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  awsRegion: string;
  /** Solo en local: apunta a DynamoDB Local. En AWS se omite y se usa el endpoint real. */
  dynamodbEndpoint?: string;
  corsAllowedOrigins: string[];
  fees: { baseFeeInCents: number; deliveryFeeInCents: number };
  tables: { products: string; customers: string; transactions: string; deliveries: string };
  paymentProvider: {
    baseUrl: string;
    publicKey: string;
    privateKey: string;
    integritySecret: string;
  };
}

/** Variables de entorno crudas, tal como llegan de process.env o de SSM. */
export type RawEnv = Record<string, string | undefined>;

/** Tarifas por defecto en centavos COP: base 3.000 COP y envío 10.000 COP. */
export const DEFAULT_BASE_FEE_IN_CENTS = 300_000;
export const DEFAULT_DELIVERY_FEE_IN_CENTS = 1_000_000;

export type DatabaseConfig = Pick<AppConfig, 'awsRegion' | 'dynamodbEndpoint' | 'tables'>;

/**
 * Solo la parte de base de datos. Scripts como el seed la usan sin exigir
 * las llaves del proveedor de pagos.
 */
export const parseDatabaseConfig = (env: RawEnv): DatabaseConfig => ({
  awsRegion: env.AWS_REGION?.trim() || 'us-east-1',
  dynamodbEndpoint: env.DYNAMODB_ENDPOINT?.trim() || undefined,
  tables: {
    products: env.PRODUCTS_TABLE?.trim() || 'products',
    customers: env.CUSTOMERS_TABLE?.trim() || 'customers',
    transactions: env.TRANSACTIONS_TABLE?.trim() || 'transactions',
    deliveries: env.DELIVERIES_TABLE?.trim() || 'deliveries',
  },
});

const NODE_ENVS = ['development', 'test', 'production'] as const;

/**
 * Valida y tipa la configuración. Acumula todos los problemas para reportarlos
 * de una vez al arrancar. Los mensajes nunca incluyen valores: podrían ser secretos.
 */
export const parseConfig = (env: RawEnv): Result<AppConfig, string[]> => {
  const problems: string[] = [];

  const required = (name: string): string => {
    const value = env[name]?.trim();
    if (!value) problems.push(`${name} is required`);
    return value ?? '';
  };

  const nonNegativeInteger = (name: string, fallback: number): number => {
    const raw = env[name]?.trim();
    if (!raw) return fallback;
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < 0) {
      problems.push(`${name} must be a non negative integer`);
    }
    return value;
  };

  const httpsUrl = (name: string): string => {
    const value = required(name);
    if (value && !isHttpsUrl(value)) problems.push(`${name} must be an https URL`);
    return value;
  };

  const nodeEnv = env.NODE_ENV ?? 'development';
  if (!(NODE_ENVS as readonly string[]).includes(nodeEnv)) {
    problems.push(`NODE_ENV must be one of ${NODE_ENVS.join(', ')}`);
  }

  const config: AppConfig = {
    nodeEnv: nodeEnv as AppConfig['nodeEnv'],
    port: nonNegativeInteger('PORT', 3000),
    ...parseDatabaseConfig(env),
    corsAllowedOrigins: (env.CORS_ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    fees: {
      baseFeeInCents: nonNegativeInteger('BASE_FEE_IN_CENTS', DEFAULT_BASE_FEE_IN_CENTS),
      deliveryFeeInCents: nonNegativeInteger(
        'DELIVERY_FEE_IN_CENTS',
        DEFAULT_DELIVERY_FEE_IN_CENTS,
      ),
    },
    paymentProvider: {
      baseUrl: httpsUrl('PAYMENT_PROVIDER_BASE_URL'),
      publicKey: required('PAYMENT_PROVIDER_PUBLIC_KEY'),
      privateKey: required('PAYMENT_PROVIDER_PRIVATE_KEY'),
      integritySecret: required('PAYMENT_PROVIDER_INTEGRITY_SECRET'),
    },
  };

  return problems.length === 0 ? ok(config) : fail(problems);
};

const isHttpsUrl = (value: string): boolean => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};
