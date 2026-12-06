import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createViteStorePlugin } from './server/store.mjs';

export default defineConfig({
  plugins: [react(), tailwindcss(), createViteStorePlugin()],
  server: {
    port: 5173,
    proxy: {
      '/api/ai': {
        target: 'http://localhost:8787',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'node',
    globals: true,
  },
});
