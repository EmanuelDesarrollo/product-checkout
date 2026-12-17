import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Un único .env en la raíz del monorepo; Vite solo expone al bundle las variables VITE_*.
  envDir: '../../',
  server: { port: 5173 },
});
