import type { RouteObject } from 'react-router';
import { App } from '../App';
import { StatusPage } from '../features/checkout/StatusPage';
import { ProductListPage } from '../features/products/ProductListPage';
import { ProductPage } from '../features/products/ProductPage';
import { NotFoundPage } from './NotFoundPage';

/** Rutas de la SPA. CloudFront responde index.html ante 403/404 para que funcionen al recargar. */
export const paths = {
  products: '/',
  product: (productId: string) => `/products/${encodeURIComponent(productId)}`,
  checkoutStatus: '/checkout/status',
};

/** Se comparten entre el router del navegador (main.tsx) y el de memoria de los tests. */
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <ProductListPage /> },
      { path: 'products/:productId', element: <ProductPage /> },
      { path: 'checkout/status', element: <StatusPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
