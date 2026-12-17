import { makeStore } from '../../app/store';
import { ApiError } from '../../shared/api/http-client';
import type { CheckoutApi } from '../../shared/api/checkout-api';
import { productFixture } from '../../test-utils/fixtures';
import {
  fetchProduct,
  fetchProducts,
  selectAllProducts,
  selectProductById,
  selectProductDetailError,
  selectProductDetailStatus,
  selectProductsListError,
  selectProductsListStatus,
} from './products.slice';

const storeWith = (api: Partial<CheckoutApi>) => makeStore({ api: api as CheckoutApi });

describe('products slice', () => {
  it('starts empty and idle', () => {
    const state = storeWith({}).getState();

    expect(selectAllProducts(state)).toEqual([]);
    expect(selectProductsListStatus(state)).toBe('idle');
    expect(selectProductDetailStatus(state, 'p-1')).toBe('idle');
    expect(selectProductDetailError(state, 'p-1')).toBeNull();
  });

  describe('fetchProducts', () => {
    it('stores the catalog', async () => {
      const products = [productFixture(), productFixture({ id: 'p-2', name: 'Reloj' })];
      const store = storeWith({ getProducts: jest.fn().mockResolvedValue(products) });

      const pending = store.dispatch(fetchProducts());
      expect(selectProductsListStatus(store.getState())).toBe('loading');
      await pending;

      expect(selectProductsListStatus(store.getState())).toBe('succeeded');
      expect(selectAllProducts(store.getState())).toEqual(products);
    });

    it('keeps the API error code when it fails', async () => {
      const store = storeWith({
        getProducts: jest.fn().mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'offline')),
      });

      await store.dispatch(fetchProducts());

      expect(selectProductsListStatus(store.getState())).toBe('failed');
      expect(selectProductsListError(store.getState())).toEqual({
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'offline',
      });
    });
  });

  describe('fetchProduct', () => {
    it('upserts a fresh copy with the current stock', async () => {
      const getProduct = jest
        .fn()
        .mockResolvedValueOnce(productFixture({ stock: 5 }))
        .mockResolvedValueOnce(productFixture({ stock: 4 }));
      const store = storeWith({ getProduct });

      await store.dispatch(fetchProduct('p-1'));
      await store.dispatch(fetchProduct('p-1'));

      expect(getProduct).toHaveBeenCalledWith('p-1');
      expect(selectProductById(store.getState(), 'p-1')?.stock).toBe(4);
      expect(selectProductDetailStatus(store.getState(), 'p-1')).toBe('succeeded');
    });

    it('tracks the error per product', async () => {
      const store = storeWith({
        getProduct: jest.fn().mockRejectedValue(new ApiError(404, 'PRODUCT_NOT_FOUND', 'missing')),
      });

      await store.dispatch(fetchProduct('nope'));

      expect(selectProductDetailStatus(store.getState(), 'nope')).toBe('failed');
      expect(selectProductDetailError(store.getState(), 'nope')?.code).toBe('PRODUCT_NOT_FOUND');
      expect(selectProductById(store.getState(), 'nope')).toBeUndefined();
    });
  });
});
