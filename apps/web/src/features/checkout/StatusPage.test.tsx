import { act, fireEvent, screen } from '@testing-library/react';
import type { AppStore } from '../../app/store';
import { ApiError } from '../../shared/api/http-client';
import type { Transaction, TransactionStatus } from '../../shared/api/types';
import { productFixture } from '../../test-utils/fixtures';
import { renderApp } from '../../test-utils/render-app';
import { checkoutStarted, paymentDetailsSubmitted } from './checkout.slice';
import { payTransaction } from './checkout.thunks';

const transaction = (status: TransactionStatus): Transaction =>
  ({ id: 'tx-1', status, totalInCents: 26_300_000, currency: 'COP' }) as Transaction;

/** Deja el store como queda justo después de pagar (transacción creada en PENDING). */
const paid = (store: AppStore) => {
  store.dispatch(checkoutStarted({ productId: 'p-1', quantity: 1 }));
  store.dispatch(
    paymentDetailsSubmitted({
      customer: { fullName: 'Pedro Pérez', email: 'pedro@example.com', phone: '3001234567' },
      delivery: { addressLine: 'Calle 1 # 2-3', city: 'Bogotá', region: 'Cundinamarca' },
      card: { brand: 'VISA', last4: '4242' },
      cardToken: 'tok_1',
    }),
  );
  store.dispatch(payTransaction.fulfilled(transaction('PENDING'), 'req-1', 'key-1'));
};

const renderStatus = (getTransaction: jest.Mock, url = '/checkout/status') =>
  renderApp(
    url,
    { getTransaction, getProduct: jest.fn().mockResolvedValue(productFixture()) },
    {},
    paid,
  );

/** Avanza el reloj simulado y deja que se resuelvan las promesas pendientes. */
const advance = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

describe('StatusPage', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('goes back to the product list when there is no transaction', async () => {
    renderApp('/checkout/status', { getProducts: jest.fn().mockResolvedValue([]) });

    expect(await screen.findByRole('heading', { level: 1, name: 'Productos' })).toBeInTheDocument();
  });

  it('polls while the payment is pending and shows the approved purchase', async () => {
    const getTransaction = jest
      .fn()
      .mockResolvedValueOnce(transaction('PENDING'))
      .mockResolvedValue(transaction('APPROVED'));
    renderStatus(getTransaction);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Estamos procesando tu pago' }),
    ).toBeInTheDocument();
    await advance(0);
    expect(getTransaction).toHaveBeenCalledTimes(1);

    await advance(2000);

    expect(screen.getByRole('heading', { level: 1, name: '¡Pago aprobado!' })).toBeInTheDocument();
    expect(screen.getByText(/\$\s263\.000/)).toBeInTheDocument();
    expect(screen.getByText('•••• 4242')).toBeInTheDocument();
    expect(screen.getByText('Calle 1 # 2-3, Bogotá')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');

    // Con el estado final el polling se detiene.
    await advance(10_000);
    expect(getTransaction).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['DECLINED', 'Pago rechazado'],
    ['VOIDED', 'Pago rechazado'],
    ['ERROR', 'No pudimos procesar el pago'],
  ] as const)('shows %s as "%s" without purchase details', async (status, title) => {
    renderStatus(jest.fn().mockResolvedValue(transaction(status)));

    await advance(0);

    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByText(/No se hizo ningún cobro/)).toBeInTheDocument();
    expect(screen.queryByText('Total pagado')).not.toBeInTheDocument();
  });

  it('returns to the product with a fresh checkout and the updated stock', async () => {
    const { store } = renderStatus(jest.fn().mockResolvedValue(transaction('DECLINED')));
    await advance(0);

    fireEvent.click(screen.getByRole('link', { name: 'Volver al producto' }));
    await advance(0);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Audífonos inalámbricos' }),
    ).toBeInTheDocument();
    expect(store.getState().checkout).toMatchObject({
      step: 'product',
      transactionId: null,
      idempotencyKey: null,
    });
  });

  it('sends the product page back to the status while the payment is pending', async () => {
    const getTransaction = jest.fn().mockResolvedValue(transaction('PENDING'));
    const { router } = renderStatus(getTransaction, '/products/p-1');

    await advance(0);

    expect(router.state.location.pathname).toBe('/checkout/status');
  });

  it('stops after the attempts run out and lets the user check again', async () => {
    const getTransaction = jest.fn().mockResolvedValue(transaction('PENDING'));
    renderStatus(getTransaction);

    await advance(60_000);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Tu pago sigue en proceso' }),
    ).toBeInTheDocument();
    expect(getTransaction).toHaveBeenCalledTimes(30);

    getTransaction.mockResolvedValue(transaction('APPROVED'));
    fireEvent.click(screen.getByRole('button', { name: 'Consultar de nuevo' }));
    await advance(0);

    expect(screen.getByRole('heading', { level: 1, name: '¡Pago aprobado!' })).toBeInTheDocument();
  });

  it('keeps polling through network errors and reports the last one', async () => {
    renderStatus(jest.fn().mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'offline')));

    await advance(60_000);

    expect(screen.getByRole('alert')).toHaveTextContent('No pudimos conectar con el servidor');
  });
});
