import {
  combineReducers,
  configureStore,
  type ThunkAction,
  type UnknownAction,
} from '@reduxjs/toolkit';
import {
  FLUSH,
  PAUSE,
  PERSIST,
  persistReducer,
  persistStore,
  PURGE,
  REGISTER,
  REHYDRATE,
} from 'redux-persist';
import autoMergeLevel1 from 'redux-persist/lib/stateReconciler/autoMergeLevel1';
import {
  checkoutReducer,
  type CheckoutState,
  PERSISTED_CHECKOUT_FIELDS,
} from '../features/checkout/checkout.slice';
import { productsReducer } from '../features/products/products.slice';
import { type CheckoutApi, checkoutApi } from '../shared/api/checkout-api';
import { type PaymentProviderApi, paymentProviderApi } from '../shared/api/payment-provider-api';

/**
 * Solo el slice checkout se persiste, y solo los campos de la lista blanca:
 * el token de la tarjeta nunca llega a localStorage.
 */
/**
 * Almacenamiento de redux-persist sobre localStorage. Se escribe aquí en vez de usar
 * 'redux-persist/lib/storage' porque ese módulo es CommonJS y Vite lo importa como
 * { default } en el navegador (storage.getItem no existiría).
 */
export const localStorageAdapter = {
  getItem: (key: string) => Promise.resolve(window.localStorage.getItem(key)),
  setItem: (key: string, value: string) => Promise.resolve(window.localStorage.setItem(key, value)),
  removeItem: (key: string) => Promise.resolve(window.localStorage.removeItem(key)),
};

const persistedFields: readonly string[] = PERSISTED_CHECKOUT_FIELDS;

/**
 * La whitelist solo filtra lo que se ESCRIBE. Al leer, este reconciliador descarta
 * cualquier campo fuera de la lista (p. ej. un cardToken puesto a mano en localStorage),
 * así el token nunca puede venir del almacenamiento.
 */
const reconcileWhitelisted = (
  inbound: Partial<CheckoutState>,
  original: CheckoutState,
  reduced: CheckoutState,
  config: { debug?: boolean },
): CheckoutState => {
  const allowed = Object.fromEntries(
    Object.entries(inbound).filter(([key]) => persistedFields.includes(key)),
  ) as unknown as CheckoutState;
  return autoMergeLevel1(allowed, original, reduced, config as never);
};

export const checkoutPersistConfig = {
  key: 'checkout',
  version: 1,
  storage: localStorageAdapter,
  whitelist: [...PERSISTED_CHECKOUT_FIELDS],
  stateReconciler: reconcileWhitelisted,
};

export const rootReducer = combineReducers({
  checkout: persistReducer(checkoutPersistConfig, checkoutReducer),
  // Sin persistencia: el catálogo y el stock siempre se piden frescos a la API.
  products: productsReducer,
});

/** Dependencias que reciben los thunks (createAsyncThunk) como extra: en tests se usa un mock. */
export interface ThunkExtra {
  api: CheckoutApi;
  /** Solo tokenización con la llave pública: la tarjeta nunca va a nuestro backend. */
  paymentProvider: PaymentProviderApi;
}

const defaultExtra: ThunkExtra = { api: checkoutApi, paymentProvider: paymentProviderApi };

export const makeStore = (extra: Partial<ThunkExtra> = {}) =>
  configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        thunk: { extraArgument: { ...defaultExtra, ...extra } },
        // Las acciones internas de redux-persist llevan funciones: no son serializables.
        serializableCheck: { ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER] },
      }),
  });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = AppStore['dispatch'];
export type AppThunk<R = void> = ThunkAction<R, RootState, ThunkExtra, UnknownAction>;

export const store = makeStore();
export const persistor = persistStore(store);
