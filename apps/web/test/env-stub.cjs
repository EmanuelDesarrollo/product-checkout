// Sustituto de src/shared/config/env.ts en Jest: valores ficticios y deterministas.
module.exports = {
  env: {
    apiBaseUrl: 'https://api.test/api/v1',
    paymentProviderBaseUrl: 'https://payment-provider.test/v1',
    paymentProviderPublicKey: 'pub_test',
  },
};
