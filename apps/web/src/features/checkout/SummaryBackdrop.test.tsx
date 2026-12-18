import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { CheckoutApi } from '../../shared/api/checkout-api';
import { ApiError } from '../../shared/api/http-client';
import type { Transaction } from '../../shared/api/types';
import { productFixture } from '../../test-utils/fixtures';
import { renderApp } from '../../test-utils/render-app';
import { checkoutStarted, paymentDetailsSubmitted } from './checkout.slice';

const QUOTE = {
  productId: 'p-1',
  quantity: 2,
  productAmountInCents: 50_000_000,
  baseFeeInCents: 300_000,
  deliveryFeeInCents: 1_000_000,
  totalInCents: 51_300_000,
  currency: 'COP',
};
const CONFIG = {
  endUserPolicy: { acceptanceToken: 'acc_1', permalink: 'https://terms.test/user.pdf' },
  personalDataAuth: { acceptanceToken: 'acc_2', permalink: 'https://terms.test/data.pdf' },
};

const money = (text: string) => new RegExp(text.replace('$', '\\$\\s?').replace(/\./g, '\\.'));

/** Abre la página del producto con el checkout ya en el resumen. */
const openSummary = async (api: Partial<CheckoutApi> = {}, { withToken = true } = {}) => {
  const fullApi: Partial<CheckoutApi> = {
    getProduct: jest.fn().mockResolvedValue(productFixture()),
    getQuote: jest.fn().mockResolvedValue(QUOTE),
    getPaymentConfig: jest.fn().mockResolvedValue(CONFIG),
    createTransaction: jest.fn().mockResolvedValue({ id: 'tx-1', status: 'PENDING' }),
    ...api,
  };
  const view = renderApp('/products/p-1', fullApi);
  await screen.findByRole('heading', { level: 1 });
  act(() => {
    view.store.dispatch(checkoutStarted({ productId: 'p-1', quantity: 2 }));
    view.store.dispatch(
      paymentDetailsSubmitted({
        customer: { fullName: 'Pedro Pérez', email: 'pedro@example.com', phone: '3001234567' },
        delivery: { addressLine: 'Calle 1 # 2-3', city: 'Bogotá', region: 'Cundinamarca' },
        card: { brand: 'VISA', last4: '4242' },
        cardToken: withToken ? 'tok_1' : (null as unknown as string),
      }),
    );
  });
  return { ...view, api: fullApi };
};

const acceptAll = () => {
  fireEvent.click(screen.getByRole('checkbox', { name: /reglamento de uso/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: /tratamiento de mis datos/ }));
};

describe('SummaryBackdrop', () => {
  it('shows the amounts calculated by the backend', async () => {
    const { api } = await openSummary();

    expect(await screen.findByText('Tarifa base')).toBeInTheDocument();
    expect(api.getQuote).toHaveBeenCalledWith('p-1', 2);
    expect(screen.getByText(money('$ 500.000'))).toBeInTheDocument();
    expect(screen.getByText(money('$ 3.000'))).toBeInTheDocument();
    expect(screen.getByText(money('$ 10.000'))).toBeInTheDocument();
    expect(screen.getAllByText(money('$ 513.000')).length).toBeGreaterThan(0);
    expect(screen.getByText('•••• 4242')).toBeInTheDocument();
    expect(screen.getByText(/Entrega en Calle 1 # 2-3, Bogotá/)).toBeInTheDocument();
  });

  it('links to the provider terms and only enables the payment once both are accepted', async () => {
    await openSummary();
    const payButton = await screen.findByRole('button', { name: /Pagar \$/ });

    expect(screen.getByRole('link', { name: 'reglamento de uso' })).toHaveAttribute(
      'href',
      'https://terms.test/user.pdf',
    );
    expect(screen.getByRole('link', { name: 'reglamento de uso' })).toHaveAttribute(
      'rel',
      'noreferrer',
    );
    expect(payButton).toBeDisabled();

    fireEvent.click(screen.getByRole('checkbox', { name: /reglamento de uso/ }));
    expect(payButton).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /tratamiento de mis datos/ }));
    expect(payButton).toBeEnabled();
  });

  it('pays and goes to the status page', async () => {
    let resolve!: (transaction: Transaction) => void;
    const createTransaction = jest.fn(() => new Promise<Transaction>((r) => (resolve = r)));
    const { router, store } = await openSummary({ createTransaction });
    await screen.findByRole('button', { name: /Pagar \$/ });
    acceptAll();

    fireEvent.click(screen.getByRole('button', { name: /Pagar \$/ }));
    expect(screen.getByRole('button', { name: 'Procesando pago…' })).toBeDisabled();
    await act(async () => resolve({ id: 'tx-1', status: 'PENDING' } as Transaction));

    await waitFor(() => expect(router.state.location.pathname).toBe('/checkout/status'));
    expect(store.getState().checkout).toMatchObject({
      step: 'status',
      transactionId: 'tx-1',
    });
    expect(createTransaction).toHaveBeenCalledTimes(1);
  });

  it('explains a rejected purchase and stays on the summary', async () => {
    const { router } = await openSummary({
      createTransaction: jest.fn().mockRejectedValue(new ApiError(409, 'OUT_OF_STOCK', 'x')),
    });
    await screen.findByRole('button', { name: /Pagar \$/ });
    acceptAll();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Pagar \$/ }));
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Ya no hay unidades suficientes');
    expect(router.state.location.pathname).toBe('/products/p-1');
  });

  it('lets the user retry when the amounts cannot be loaded', async () => {
    const getQuote = jest
      .fn()
      .mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'offline'))
      .mockResolvedValueOnce(QUOTE);
    const getPaymentConfig = jest
      .fn()
      .mockRejectedValueOnce(new ApiError(502, 'PAYMENT_PROVIDER_ERROR', 'down'))
      .mockResolvedValueOnce(CONFIG);
    await openSummary({ getQuote, getPaymentConfig });

    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Tarifa base')).toBeInTheDocument();
    expect(await screen.findByRole('checkbox', { name: /reglamento de uso/ })).toBeInTheDocument();
    expect(getQuote).toHaveBeenCalledTimes(2);
    expect(getPaymentConfig).toHaveBeenCalledTimes(2);
  });

  it('shows a loading message while the amounts arrive', async () => {
    await openSummary({ getQuote: jest.fn(() => new Promise(() => undefined)) });

    expect(screen.getByText('Calculando el total…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pagar' })).toBeDisabled();
  });

  it('goes back to the card form to change the card or the address', async () => {
    const { store } = await openSummary();

    fireEvent.click(screen.getByRole('button', { name: 'Cambiar tarjeta o dirección' }));

    expect(store.getState().checkout.step).toBe('payment');
    expect(screen.getByRole('dialog', { name: 'Pago y entrega' })).toBeInTheDocument();
  });

  it('closes back to the product', async () => {
    const { store } = await openSummary();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));

    expect(store.getState().checkout.step).toBe('product');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('after a reload without the card token, reopens the card form with the data prefilled', async () => {
    const { store } = await openSummary({}, { withToken: false });

    expect(await screen.findByRole('dialog', { name: 'Pago y entrega' })).toBeInTheDocument();
    expect(store.getState().checkout.step).toBe('payment');
    expect(screen.getByLabelText('Nombre completo')).toHaveValue('Pedro Pérez');
    expect(screen.getByLabelText('Número de la tarjeta')).toHaveValue('');
  });
});
