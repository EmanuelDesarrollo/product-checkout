import { fail } from '../../shared/result';
import { unwrap, unwrapError } from '../../testing/unwrap';
import {
  DEFAULT_BASE_FEE_IN_CENTS,
  DEFAULT_DELIVERY_FEE_IN_CENTS,
  parseConfig,
  type RawEnv,
} from './app-config';

// Valores ficticios: nunca usar llaves reales en los tests.
const providerEnv: RawEnv = {
  PAYMENT_PROVIDER_BASE_URL: 'https://sandbox.payments.example.com/v1',
  PAYMENT_PROVIDER_PUBLIC_KEY: 'pub_test_fake',
  PAYMENT_PROVIDER_PRIVATE_KEY: 'prv_test_fake',
  PAYMENT_PROVIDER_INTEGRITY_SECRET: 'integrity_fake',
};

describe('parseConfig', () => {
  it('applies sensible defaults when only the provider secrets are present', () => {
    const config = unwrap(parseConfig(providerEnv));

    expect(config).toEqual({
      nodeEnv: 'development',
      port: 3000,
      awsRegion: 'us-east-1',
      dynamodbEndpoint: undefined,
      corsAllowedOrigins: [],
      fees: {
        baseFeeInCents: DEFAULT_BASE_FEE_IN_CENTS,
        deliveryFeeInCents: DEFAULT_DELIVERY_FEE_IN_CENTS,
      },
      tables: {
        products: 'products',
        customers: 'customers',
        transactions: 'transactions',
        deliveries: 'deliveries',
      },
      paymentProvider: {
        baseUrl: 'https://sandbox.payments.example.com/v1',
        publicKey: 'pub_test_fake',
        privateKey: 'prv_test_fake',
        integritySecret: 'integrity_fake',
      },
    });
  });

  it('reads every optional value from the environment', () => {
    const config = unwrap(
      parseConfig({
        ...providerEnv,
        NODE_ENV: 'production',
        PORT: '8080',
        AWS_REGION: 'us-east-2',
        DYNAMODB_ENDPOINT: 'http://localhost:8000',
        CORS_ALLOWED_ORIGINS: 'https://shop.example.com, http://localhost:5173 ,',
        BASE_FEE_IN_CENTS: '0',
        DELIVERY_FEE_IN_CENTS: '500000',
        PRODUCTS_TABLE: 'prod-products',
        CUSTOMERS_TABLE: 'prod-customers',
        TRANSACTIONS_TABLE: 'prod-transactions',
        DELIVERIES_TABLE: 'prod-deliveries',
      }),
    );

    expect(config.nodeEnv).toBe('production');
    expect(config.port).toBe(8080);
    expect(config.awsRegion).toBe('us-east-2');
    expect(config.dynamodbEndpoint).toBe('http://localhost:8000');
    expect(config.corsAllowedOrigins).toEqual([
      'https://shop.example.com',
      'http://localhost:5173',
    ]);
    expect(config.fees).toEqual({ baseFeeInCents: 0, deliveryFeeInCents: 500_000 });
    expect(config.tables.transactions).toBe('prod-transactions');
  });

  it('reports every missing provider secret at once', () => {
    expect(parseConfig({})).toEqual(
      fail([
        'PAYMENT_PROVIDER_BASE_URL is required',
        'PAYMENT_PROVIDER_PUBLIC_KEY is required',
        'PAYMENT_PROVIDER_PRIVATE_KEY is required',
        'PAYMENT_PROVIDER_INTEGRITY_SECRET is required',
      ]),
    );
  });

  it.each(['http://sandbox.example.com', 'not a url'])(
    'rejects the non https provider URL %p',
    (url) => {
      expect(unwrapError(parseConfig({ ...providerEnv, PAYMENT_PROVIDER_BASE_URL: url }))).toEqual([
        'PAYMENT_PROVIDER_BASE_URL must be an https URL',
      ]);
    },
  );

  it.each(['-1', '1.5', 'abc'])('rejects the fee %p', (fee) => {
    expect(unwrapError(parseConfig({ ...providerEnv, BASE_FEE_IN_CENTS: fee }))).toEqual([
      'BASE_FEE_IN_CENTS must be a non negative integer',
    ]);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(unwrapError(parseConfig({ ...providerEnv, NODE_ENV: 'staging' }))).toEqual([
      'NODE_ENV must be one of development, test, production',
    ]);
  });

  it('never includes the secret values in the error messages', () => {
    const problems = unwrapError(
      parseConfig({ ...providerEnv, PAYMENT_PROVIDER_BASE_URL: 'http://leaky-secret-value' }),
    );

    expect(problems.join(' ')).not.toContain('leaky-secret-value');
  });
});
