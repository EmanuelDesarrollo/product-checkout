import { act, renderHook } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { Provider } from 'react-redux';
import { checkoutStarted } from '../features/checkout/checkout.slice';
import { ApiError } from '../shared/api/http-client';
import type { CheckoutApi } from '../shared/api/checkout-api';
import { createAppAsyncThunk, useAppDispatch, useAppSelector } from './hooks';
import { makeStore } from './store';

describe('typed hooks', () => {
  it('read and update the store', () => {
    const store = makeStore({ api: {} as CheckoutApi });
    const wrapper = ({ children }: PropsWithChildren) => (
      <Provider store={store}>{children}</Provider>
    );
    const { result } = renderHook(
      () => ({ step: useAppSelector((state) => state.checkout.step), dispatch: useAppDispatch() }),
      { wrapper },
    );

    act(() => {
      result.current.dispatch(checkoutStarted({ productId: 'p-1', quantity: 1 }));
    });

    expect(result.current.step).toBe('payment');
  });
});

describe('createAppAsyncThunk', () => {
  const loadProducts = createAppAsyncThunk(
    'test/loadProducts',
    async (_: void, { extra, rejectWithValue }) => {
      try {
        return await extra.api.getProducts();
      } catch (error) {
        return rejectWithValue({ status: 500, code: (error as ApiError).code, message: 'failed' });
      }
    },
  );

  it('receives the API as the extra argument', async () => {
    const api = { getProducts: jest.fn().mockResolvedValue([{ id: 'p-1' }]) };
    const store = makeStore({ api: api as unknown as CheckoutApi });

    const action = await store.dispatch(loadProducts());

    expect(action.payload).toEqual([{ id: 'p-1' }]);
  });

  it('rejects with a typed error payload', async () => {
    const api = {
      getProducts: jest.fn().mockRejectedValue(new ApiError(500, 'PERSISTENCE_ERROR', 'x')),
    };
    const store = makeStore({ api: api as unknown as CheckoutApi });

    const action = await store.dispatch(loadProducts());

    expect(action.payload).toEqual({ status: 500, code: 'PERSISTENCE_ERROR', message: 'failed' });
  });
});
