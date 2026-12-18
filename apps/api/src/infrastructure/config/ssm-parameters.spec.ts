import { GetParametersCommand, SSMClient } from '@aws-sdk/client-ssm';
import { mockClient } from 'aws-sdk-client-mock';
import { unwrap, unwrapError } from '../../testing/unwrap';
import { loadSsmSecrets } from './ssm-parameters';

const ssmMock = mockClient(SSMClient);

const allParameters = [
  { Name: '/checkout/payment-provider/base-url', Value: 'https://sandbox.example.com' },
  { Name: '/checkout/payment-provider/public-key', Value: 'pub_fake' },
  { Name: '/checkout/payment-provider/private-key', Value: 'prv_fake' },
  { Name: '/checkout/payment-provider/integrity-secret', Value: 'integrity_fake' },
];

describe('loadSsmSecrets', () => {
  beforeEach(() => ssmMock.reset());

  it('reads the decrypted secrets and maps them to environment variable names', async () => {
    ssmMock.on(GetParametersCommand).resolves({ Parameters: allParameters });

    const env = unwrap(await loadSsmSecrets(new SSMClient({}), '/checkout'));

    expect(env).toEqual({
      PAYMENT_PROVIDER_BASE_URL: 'https://sandbox.example.com',
      PAYMENT_PROVIDER_PUBLIC_KEY: 'pub_fake',
      PAYMENT_PROVIDER_PRIVATE_KEY: 'prv_fake',
      PAYMENT_PROVIDER_INTEGRITY_SECRET: 'integrity_fake',
    });
    expect(ssmMock.commandCalls(GetParametersCommand)[0].args[0].input).toEqual({
      Names: allParameters.map((parameter) => parameter.Name),
      WithDecryption: true,
    });
  });

  it('accepts a prefix that already ends with a slash', async () => {
    ssmMock.on(GetParametersCommand).resolves({ Parameters: allParameters });

    expect((await loadSsmSecrets(new SSMClient({}), '/checkout/')).ok).toBe(true);
  });

  it('reports the parameters that do not exist', async () => {
    ssmMock.on(GetParametersCommand).resolves({ Parameters: allParameters.slice(0, 2) });

    expect(unwrapError(await loadSsmSecrets(new SSMClient({}), '/checkout'))).toEqual([
      'SSM parameter /checkout/payment-provider/private-key not found',
      'SSM parameter /checkout/payment-provider/integrity-secret not found',
    ]);
  });

  it('treats an empty response as missing parameters', async () => {
    ssmMock.on(GetParametersCommand).resolves({});

    expect(unwrapError(await loadSsmSecrets(new SSMClient({}), '/checkout'))).toHaveLength(4);
  });

  it('turns an SDK exception into a typed failure without leaking details', async () => {
    const error = new Error('AccessDenied for secret-arn-details');
    error.name = 'AccessDeniedException';
    ssmMock.on(GetParametersCommand).rejects(error);

    expect(unwrapError(await loadSsmSecrets(new SSMClient({}), '/checkout'))).toEqual([
      'SSM request failed: AccessDeniedException',
    ]);
  });

  it('handles a non Error rejection', async () => {
    ssmMock.on(GetParametersCommand).callsFake(() => Promise.reject('boom'));

    expect(unwrapError(await loadSsmSecrets(new SSMClient({}), '/checkout'))).toEqual([
      'SSM request failed: unknown error',
    ]);
  });
});
