import { fireEvent, screen } from '@testing-library/react';
import { ApiError } from '../../shared/api/http-client';
import { productFixture } from '../../test-utils/fixtures';
import { renderApp } from '../../test-utils/render-app';

describe('ProductListPage', () => {
  it('lists the products with price, stock and a link to each one', async () => {
    renderApp('/', {
      getProducts: jest
        .fn()
        .mockResolvedValue([
          productFixture(),
          productFixture({ id: 'p-2', name: 'Parlante portátil', stock: 0 }),
        ]),
    });

    expect(screen.getByRole('status')).toHaveTextContent('Cargando productos…');

    const first = await screen.findByRole('link', { name: /Audífonos inalámbricos/ });
    expect(first).toHaveAttribute('href', '/products/p-1');
    expect(first).toHaveTextContent(/\$\s250\.000/);
    expect(first).toHaveTextContent('10 disponibles');

    const soldOut = screen.getByRole('link', { name: /Parlante portátil/ });
    expect(soldOut).toHaveTextContent('Agotado');
  });

  it('only lazy-loads the images below the first one, with fixed dimensions', async () => {
    renderApp('/', {
      getProducts: jest
        .fn()
        .mockResolvedValue([productFixture(), productFixture({ id: 'p-2', name: 'Reloj' })]),
    });

    const [first, second] = await screen.findAllByRole('img');
    expect(first).toHaveAttribute('loading', 'eager');
    expect(second).toHaveAttribute('loading', 'lazy');
    expect(second).toHaveAttribute('width', '600');
    expect(second).toHaveAttribute('height', '600');
  });

  it('tells the user when there are no products', async () => {
    renderApp('/', { getProducts: jest.fn().mockResolvedValue([]) });

    expect(await screen.findByText('No hay productos disponibles.')).toBeInTheDocument();
  });

  it('shows an error and retries', async () => {
    const getProducts = jest
      .fn()
      .mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'offline'))
      .mockResolvedValueOnce([productFixture()]);
    renderApp('/', { getProducts });

    expect(await screen.findByRole('alert')).toHaveTextContent('Revisa tu conexión');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('link', { name: /Audífonos/ })).toBeInTheDocument();
    expect(getProducts).toHaveBeenCalledTimes(2);
  });
});
