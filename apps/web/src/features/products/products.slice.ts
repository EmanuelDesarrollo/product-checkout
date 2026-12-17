import { createEntityAdapter, createSlice } from '@reduxjs/toolkit';
import { createAppAsyncThunk } from '../../app/hooks';
import { toApiErrorPayload, type ApiErrorPayload } from '../../shared/api/http-client';
import type { Product } from '../../shared/api/types';

export type LoadStatus = 'idle' | 'loading' | 'succeeded' | 'failed';

const productsAdapter = createEntityAdapter<Product>();

/**
 * Catálogo en memoria. NO se persiste: el stock cambia con cada compra,
 * así que siempre se pide fresco a la API.
 */
export interface ProductsState extends ReturnType<typeof productsAdapter.getInitialState> {
  listStatus: LoadStatus;
  listError: ApiErrorPayload | null;
  /** Estado de carga del detalle, por id de producto. */
  detailStatus: Record<string, LoadStatus>;
  detailError: Record<string, ApiErrorPayload | null>;
}

const initialState: ProductsState = productsAdapter.getInitialState({
  listStatus: 'idle',
  listError: null,
  detailStatus: {},
  detailError: {},
});

export const fetchProducts = createAppAsyncThunk(
  'products/fetchAll',
  async (_: void, { extra, rejectWithValue }) => {
    try {
      return await extra.api.getProducts();
    } catch (error) {
      return rejectWithValue(toApiErrorPayload(error));
    }
  },
);

export const fetchProduct = createAppAsyncThunk(
  'products/fetchOne',
  async (productId: string, { extra, rejectWithValue }) => {
    try {
      return await extra.api.getProduct(productId);
    } catch (error) {
      return rejectWithValue(toApiErrorPayload(error));
    }
  },
);

const productsSlice = createSlice({
  name: 'products',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchProducts.pending, (state) => {
        state.listStatus = 'loading';
        state.listError = null;
      })
      .addCase(fetchProducts.fulfilled, (state, action) => {
        state.listStatus = 'succeeded';
        productsAdapter.setAll(state, action.payload);
      })
      .addCase(fetchProducts.rejected, (state, action) => {
        state.listStatus = 'failed';
        state.listError = action.payload ?? toApiErrorPayload(action.error);
      })
      .addCase(fetchProduct.pending, (state, action) => {
        state.detailStatus[action.meta.arg] = 'loading';
        state.detailError[action.meta.arg] = null;
      })
      .addCase(fetchProduct.fulfilled, (state, action) => {
        state.detailStatus[action.meta.arg] = 'succeeded';
        productsAdapter.upsertOne(state, action.payload);
      })
      .addCase(fetchProduct.rejected, (state, action) => {
        state.detailStatus[action.meta.arg] = 'failed';
        state.detailError[action.meta.arg] = action.payload ?? toApiErrorPayload(action.error);
      });
  },
});

export const productsReducer = productsSlice.reducer;

type WithProducts = { products: ProductsState };

const adapterSelectors = productsAdapter.getSelectors((state: WithProducts) => state.products);

export const selectAllProducts = adapterSelectors.selectAll;
export const selectProductById = (state: WithProducts, id: string): Product | undefined =>
  adapterSelectors.selectById(state, id);
export const selectProductsListStatus = (state: WithProducts) => state.products.listStatus;
export const selectProductsListError = (state: WithProducts) => state.products.listError;
export const selectProductDetailStatus = (state: WithProducts, id: string): LoadStatus =>
  state.products.detailStatus[id] ?? 'idle';
export const selectProductDetailError = (state: WithProducts, id: string) =>
  state.products.detailError[id] ?? null;
