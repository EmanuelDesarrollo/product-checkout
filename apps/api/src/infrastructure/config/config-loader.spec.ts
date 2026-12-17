import { GetParametersCommand, SSMClient } from '@aws-sdk/client-ssm';
import { mockClient } from 'aws-sdk-client-mock';
import { unwrap, unwrapError } from '../../testing/unwrap';
import type { RawEnv } from './app-config';
import { getConfig, resetConfigCache, resolveConfig } from './config-loader';

const ssmMock = mockClient(SSMClient);

const providerEnv: RawEnv = {
  PAYMENT_PROVIDER_BASE_URL: 'https://sandbox.example.com',
  PAYMENT_PROVIDER_PUBLIC_KEY: 'pub_fake',
  PAYMENT_PROVIDER_PRIVATE_KEY: 'prv_fake',
  PAYMENT_PROVIDER_INTEGRITY_SECRET: 'integrity_fake',
};

const ssmParameters = [
  { Name: '/checkout/payment-provider/base-url', Value: 'https://ssm.example.com' },
  { Name: '/checkout/payment-provider/public-key', Value: 'pub_ssm' },
  { Name: '/checkout/payment-provider/private-key', Value: 'prv_ssm' },
  { Name: '/checkout/payment-provider/integrity-secret', Value: 'integrity_ssm' },
];

const depsWith = (env: RawEnv) => {
  const createSsmClient = jest.fn((region: string) => new SSMClient({ region }));
  return { env, createSsmClient };
};

describe('config loader', () => {
  beforeEach(() => {
    ssmMock.reset();
    resetConfigCache();
  });

  describe('resolveConfig', () => {
    it('uses only the environment when there is no SSM prefix (local development)', async () => {
      const deps = depsWith(providerEnv);

      const config = unwrap(await resolveConfig(deps));

      expect(config.paymentProvider.publicKey).toBe('pub_fake');
      expect(deps.createSsmClient).not.toHaveBeenCalled();
    });

    it('merges the SSM secrets over the environment in Lambda', async () => {
      ssmMock.on(GetParametersCommand).resolves({ Parameters: ssmParameters });
      const deps = depsWith({
        SSM_PARAMETERS_PREFIX: '/checkout',
        AWS_REGION: 'us-east-2',
        PRODUCTS_TABLE: 'prod-products',
      });

      const config = unwrap(await resolveConfig(deps));

      expect(deps.createSsmClient).toHaveBeenCalledWith('us-east-2');
      expect(config.paymentProvider.privateKey).toBe('prv_ssm');
      expect(config.tables.products).toBe('prod-products');
    });

    it('defaults the SSM region to us-east-1', async () => {
      ssmMock.on(GetParametersCommand).resolves({ Parameters: ssmParameters });
      const deps = depsWith({ SSM_PARAMETERS_PREFIX: '/checkout' });

      await resolveConfig(deps);

      expect(deps.createSsmClient).toHaveBeenCalledWith('us-east-1');
    });

    it('propagates SSM failures', async () => {
      ssmMock.on(GetParametersCommand).resolves({});

      expect(
        unwrapError(await resolveConfig(depsWith({ SSM_PARAMETERS_PREFIX: '/checkout' }))),
      ).toHaveLength(4);
    });
  });

  describe('getConfig', () => {
    it('resolves the configuration once and caches it', async () => {
      const deps = depsWith(providerEnv);

      const first = await getConfig(deps);
      const second = await getConfig(depsWith({}));

      expect(second).toBe(first);
    });

    it('throws a startup error listing the problems and allows retrying', async () => {
      await expect(getConfig(depsWith({}))).rejects.toThrow(
        'Invalid configuration:\n- PAYMENT_PROVIDER_BASE_URL is required',
      );

      await expect(getConfig(depsWith(providerEnv))).resolves.toBeDefined();
    });

    it('uses process.env and the real SSM client by default', async () => {
      // aws-sdk-client-mock intercepta cualquier SSMClient, así que no se llama a AWS.
      ssmMock.on(GetParametersCommand).resolves({ Parameters: ssmParameters });
      const original = { ...process.env };
      process.env.SSM_PARAMETERS_PREFIX = '/checkout';

      const config = await getConfig();

      expect(config.paymentProvider.publicKey).toBe('pub_ssm');
      process.env = original;
    });
  });
});
