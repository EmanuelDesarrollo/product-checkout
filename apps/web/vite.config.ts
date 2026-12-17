import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Single .env at the monorepo root; Vite only exposes VITE_* variables to the bundle.
  envDir: '../../',
  server: { port: 5173 },
});
