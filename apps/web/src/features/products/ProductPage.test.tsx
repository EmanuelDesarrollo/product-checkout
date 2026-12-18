import { fireEvent, screen } from '@testing-library/react';
import { ApiError } from '../../shared/api/http-client';
import { productFixture } from '../../test-utils/fixtures';
import { renderApp } from '../../test-utils/render-app';

const renderProduct = (getProduct: jest.Mock) => renderApp('/products/p-1', { getProduct });

describe('ProductPage', () => {
  it('shows the product details with a fixed-size main image', async () => {
    renderProduct(jest.fn().mockResolvedValue(productFixture()));

    expect(screen.getByRole('status')).toHaveTextContent('Cargando producto…');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Audífonos inalámbricos' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/\$\s250\.000/)).toBeInTheDocument();
    expect(screen.getByText('10 unidades disponibles')).toBeInTheDocument();
    expect(screen.getByText(/cancelación de ruido/)).toBeInTheDocument();
    const image = screen.getByRole('img', { name: 'Audífonos inalámbricos' });
    expect(image).toHaveAttribute('width', '600');
    expect(image).not.toHaveAttribute('loading', 'lazy');
    expect(image).toHaveAttribute('fetchpriority', 'high');
  });

  it('limits the quantity to the available stock', async () => {
    renderProduct(jest.fn().mockResolvedValue(productFixture({ stock: 2 })));
    const add = await screen.findByRole('button', { name: 'Agregar una unidad' });
    const remove = screen.getByRole('button', { name: 'Quitar una unidad' });

    expect(remove).toBeDisabled();
    fireEvent.click(add);
    expect(screen.getByRole('group', { name: 'Cantidad' })).toHaveTextContent('2');
    expect(add).toBeDisabled();
    fireEvent.click(remove);
    expect(screen.getByRole('group', { name: 'Cantidad' })).toHaveTextContent('1');
  });

  it('never offers more than the per-purchase limit', async () => {
    renderProduct(jest.fn().mockResolvedValue(productFixture({ stock: 50 })));
    const add = await screen.findByRole('button', { name: 'Agregar una unidad' });

    for (let i = 0; i < 15; i += 1) fireEvent.click(add);

    expect(screen.getByRole('group', { name: 'Cantidad' })).toHaveTextContent('10');
    expect(add).toBeDisabled();
  });

  it('starts the checkout with the chosen quantity', async () => {
    const { store } = renderProduct(jest.fn().mockResolvedValue(productFixture()));
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar una unidad' }));

    fireEvent.click(screen.getByRole('button', { name: 'Pagar con tarjeta de crédito' }));

    expect(store.getState().checkout).toMatchObject({
      step: 'payment',
      productId: 'p-1',
      quantity: 2,
    });
  });

  it('disables the payment when the product is sold out', async () => {
    renderProduct(jest.fn().mockResolvedValue(productFixture({ stock: 0 })));

    expect(await screen.findByText('Agotado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pagar con tarjeta de crédito' })).toBeDisabled();
    expect(screen.queryByRole('group', { name: 'Cantidad' })).not.toBeInTheDocument();
  });

  it('explains a missing product without offering a retry', async () => {
    renderProduct(jest.fn().mockRejectedValue(new ApiError(404, 'PRODUCT_NOT_FOUND', 'x')));

    expect(await screen.findByRole('alert')).toHaveTextContent('no existe');
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver a los productos' })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('retries after a network error', async () => {
    const getProduct = jest
      .fn()
      .mockRejectedValueOnce(new ApiError(0, 'TIMEOUT', 'slow'))
      .mockResolvedValueOnce(productFixture());
    renderProduct(getProduct);

    expect(await screen.findByRole('alert')).toHaveTextContent('tardó demasiado');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Audífonos');
  });
});
