import { screen } from '@testing-library/react';
import { renderApp } from '../test-utils/render-app';
import { paths } from './routes';

describe('routes', () => {
  it.each([
    ['/', 'Productos'],
    ['/products/p-1', 'Producto'],
    ['/checkout/status', 'Estado del pago'],
    ['/does-not-exist', 'Página no encontrada'],
  ])('renders %s inside the layout', (url, heading) => {
    renderApp(url);

    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Product Checkout' })).toHaveAttribute('href', '/');
  });

  it('offers a way back from the not found page', () => {
    renderApp('/nope');

    expect(screen.getByRole('link', { name: 'Volver a los productos' })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('builds encoded product paths', () => {
    expect(paths.product('p 1')).toBe('/products/p%201');
  });
});
