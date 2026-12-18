import { act, fireEvent, screen, within } from '@testing-library/react';
import { ApiError } from '../../shared/api/http-client';
import { productFixture } from '../../test-utils/fixtures';
import { renderApp } from '../../test-utils/render-app';
import { checkoutStarted } from './checkout.slice';

const VALID = {
  'Número de la tarjeta': '4242424242424242',
  'Vence (MM/AA)': '1229',
  CVC: '789',
  'Nombre en la tarjeta': 'Pedro Pérez',
  'Nombre completo': 'Pedro Pérez',
  'Correo electrónico': 'pedro@example.com',
  Teléfono: '300 123 4567',
  Dirección: 'Calle 1 # 2-3',
  Ciudad: 'Bogotá',
  Departamento: 'Cundinamarca',
};

const fill = (values: Record<string, string>) => {
  for (const [label, value] of Object.entries(values)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
};

const openModal = async (tokenizeCard = jest.fn()) => {
  const view = renderApp(
    '/products/p-1',
    { getProduct: jest.fn().mockResolvedValue(productFixture()) },
    { tokenizeCard },
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Pagar con tarjeta de crédito' }));
  return { ...view, tokenizeCard, dialog: screen.getByRole('dialog', { name: 'Pago y entrega' }) };
};

describe('CardDeliveryModal', () => {
  it('opens from the product page with the card number focused', async () => {
    await openModal();

    expect(screen.getByLabelText('Número de la tarjeta')).toHaveFocus();
  });

  it('formats the card number and expiry and shows the brand logo', async () => {
    await openModal();

    // Se escriben 20 dígitos: el campo se queda con 16.
    fill({
      'Número de la tarjeta': '42424242424242424242',
      'Vence (MM/AA)': '1229',
      CVC: '12a345',
    });

    expect(screen.getByLabelText('Número de la tarjeta')).toHaveValue('4242 4242 4242 4242');
    expect(screen.getByLabelText('Vence (MM/AA)')).toHaveValue('12/29');
    expect(screen.getByLabelText('CVC')).toHaveValue('1234');
    expect(screen.getByRole('img', { name: 'VISA' })).toBeInTheDocument();

    fill({ 'Número de la tarjeta': '5555555555554444' });
    expect(screen.getByRole('img', { name: 'Mastercard' })).toBeInTheDocument();
  });

  it('shows the errors only after trying to continue, without tokenizing', async () => {
    const { tokenizeCard } = await openModal();
    expect(screen.queryByText('Ingresa el número de la tarjeta')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(screen.getByText('Ingresa el número de la tarjeta')).toBeInTheDocument();
    expect(screen.getByText('Escribe un correo válido')).toBeInTheDocument();
    expect(screen.getByLabelText('Número de la tarjeta')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Número de la tarjeta')).toHaveAccessibleDescription(
      'Ingresa el número de la tarjeta',
    );
    expect(tokenizeCard).not.toHaveBeenCalled();
  });

  it('tokenizes and keeps only non-sensitive card data', async () => {
    const tokenizeCard = jest
      .fn()
      .mockResolvedValue({ token: 'tok_1', brand: 'VISA', last4: '4242' });
    const { store } = await openModal(tokenizeCard);
    fill(VALID);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    });

    expect(tokenizeCard).toHaveBeenCalledWith({
      number: '4242 4242 4242 4242',
      expiry: '12/29',
      cvc: '789',
      holder: 'Pedro Pérez',
    });
    expect(store.getState().checkout).toMatchObject({
      step: 'summary',
      card: { brand: 'VISA', last4: '4242' },
      cardToken: 'tok_1',
      customer: { fullName: 'Pedro Pérez', email: 'pedro@example.com', phone: '3001234567' },
      delivery: { addressLine: 'Calle 1 # 2-3', city: 'Bogotá', region: 'Cundinamarca' },
    });
    expect(JSON.stringify(store.getState())).not.toContain('4242 4242 4242 4242');
    expect(screen.queryByRole('dialog', { name: 'Pago y entrega' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Resumen de tu compra' })).toBeInTheDocument();
  });

  it('disables the button while the card is being validated', async () => {
    let resolve!: (value: unknown) => void;
    const tokenizeCard = jest.fn(() => new Promise((r) => (resolve = r)));
    await openModal(tokenizeCard);
    fill(VALID);

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(screen.getByRole('button', { name: 'Validando tarjeta…' })).toBeDisabled();
    await act(async () => resolve({ token: 'tok_1', brand: 'VISA', last4: '4242' }));
  });

  it('explains when the provider rejects the card', async () => {
    const { dialog } = await openModal(
      jest.fn().mockRejectedValue(new ApiError(422, 'INVALID_CARD_DATA', 'rejected')),
    );
    fill(VALID);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    });

    expect(within(dialog).getByRole('alert')).toHaveTextContent('No pudimos validar la tarjeta');
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeEnabled();
  });

  it('closes back to the product keeping the step on product', async () => {
    const { store } = await openModal();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(store.getState().checkout.step).toBe('product');
  });

  it('prefills the saved customer and delivery, but never the card', async () => {
    const view = renderApp('/products/p-1', {
      getProduct: jest.fn().mockResolvedValue(productFixture()),
    });
    await screen.findByRole('heading', { level: 1 });
    act(() => {
      view.store.dispatch(checkoutStarted({ productId: 'p-1', quantity: 1 }));
      view.store.dispatch({
        type: 'checkout/paymentDetailsSubmitted',
        payload: {
          customer: { fullName: 'Ana Gómez', email: 'ana@example.com', phone: '3001112233' },
          delivery: { addressLine: 'Carrera 7 # 8-9', city: 'Cali', region: 'Valle' },
          card: { brand: 'VISA', last4: '4242' },
          cardToken: 'tok_old',
        },
      });
      view.store.dispatch({ type: 'checkout/stepChanged', payload: 'payment' });
    });

    expect(screen.getByLabelText('Nombre completo')).toHaveValue('Ana Gómez');
    expect(screen.getByLabelText('Ciudad')).toHaveValue('Cali');
    expect(screen.getByLabelText('Código postal (opcional)')).toHaveValue('');
    expect(screen.getByLabelText('Número de la tarjeta')).toHaveValue('');
  });

  it('does not open for another product', async () => {
    const view = renderApp('/products/p-1', {
      getProduct: jest.fn().mockResolvedValue(productFixture()),
    });
    await screen.findByRole('heading', { level: 1 });

    act(() => {
      view.store.dispatch(checkoutStarted({ productId: 'p-2', quantity: 1 }));
    });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
