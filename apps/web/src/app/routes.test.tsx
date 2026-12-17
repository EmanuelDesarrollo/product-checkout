import { screen } from '@testing-library/react';
import { renderApp } from '../test-utils/render-app';
import { productFixture } from '../test-utils/fixtures';
import { paths } from './routes';

describe('routes', () => {
  it.each([
    ['/', 'Productos'],
    ['/products/p-1', 'Audífonos inalámbricos'],
    ['/checkout/status', 'Estado del pago'],
    ['/does-not-exist', 'Página no encontrada'],
  ])('renders %s inside the layout', async (url, heading) => {
    renderApp(url, {
      getProducts: jest.fn().mockResolvedValue([]),
      getProduct: jest.fn().mockResolvedValue(productFixture()),
    });

    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Product Checkout' })).toHaveAttribute('href', '/');
  });

  it('offers a way back from the not found page', () => {
    renderApp('/nope', { getProducts: jest.fn().mockResolvedValue([]) });

    expect(screen.getByRole('link', { name: 'Volver a los productos' })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('builds encoded product paths', () => {
    expect(paths.product('p 1')).toBe('/products/p%201');
  });
});
