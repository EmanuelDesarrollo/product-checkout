import { combineReducers, configureStore } from '@reduxjs/toolkit';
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
import storage from 'redux-persist/lib/storage';
import {
  checkoutReducer,
  type CheckoutState,
  PERSISTED_CHECKOUT_FIELDS,
} from '../features/checkout/checkout.slice';
import { type CheckoutApi, checkoutApi } from '../shared/api/checkout-api';

/**
 * Solo el slice checkout se persiste, y solo los campos de la lista blanca:
 * el token de la tarjeta nunca llega a localStorage.
 */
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
  storage,
  whitelist: [...PERSISTED_CHECKOUT_FIELDS],
  stateReconciler: reconcileWhitelisted,
};

export const rootReducer = combineReducers({
  checkout: persistReducer(checkoutPersistConfig, checkoutReducer),
});

/** Dependencias que reciben los thunks (createAsyncThunk) como extra: en tests se usa un mock. */
export interface ThunkExtra {
  api: CheckoutApi;
}

export const makeStore = (extra: ThunkExtra = { api: checkoutApi }) =>
  configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        thunk: { extraArgument: extra },
        // Las acciones internas de redux-persist llevan funciones: no son serializables.
        serializableCheck: { ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER] },
      }),
  });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = AppStore['dispatch'];

export const store = makeStore();
export const persistor = persistStore(store);
