import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { makeStore, type AppStore, type ThunkExtra } from '../app/store';
import { routes } from '../app/routes';
import type { CheckoutApi } from '../shared/api/checkout-api';
import type { PaymentProviderApi } from '../shared/api/payment-provider-api';

/**
 * Renderiza la app completa (store real + rutas reales) en una URL dada.
 * La API se reemplaza por un mock: los tests de componentes nunca usan red.
 */
export const renderApp = (
  url = '/',
  api: Partial<CheckoutApi> = {},
  paymentProvider: Partial<PaymentProviderApi> = {},
  /** Prepara el estado antes del primer render (p. ej. un checkout ya pagado). */
  prepare: (store: AppStore) => void = () => {},
) => {
  const extra: ThunkExtra = {
    api: api as CheckoutApi,
    paymentProvider: paymentProvider as PaymentProviderApi,
  };
  const store = makeStore(extra);
  prepare(store);
  const router = createMemoryRouter(routes, { initialEntries: [url] });
  const view = render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { ...view, store, router };
};
