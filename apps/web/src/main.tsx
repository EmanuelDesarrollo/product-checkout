import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { PersistGate } from 'redux-persist/integration/react';
import { persistor, store } from './app/store';
import { routes } from './app/routes';
import './shared/styles/global.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

const router = createBrowserRouter(routes);

createRoot(container).render(
  <StrictMode>
    <Provider store={store}>
      {/* Espera a recuperar el progreso guardado antes de pintar, así no "salta" la pantalla. */}
      <PersistGate loading={null} persistor={persistor}>
        <RouterProvider router={router} />
      </PersistGate>
    </Provider>
  </StrictMode>,
);
