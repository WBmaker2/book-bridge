import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          genai: ['@google/genai'],
          hwpx: ['jszip', 'papaparse', 'qrcode'],
          icons: ['lucide-react'],
          vendor: ['react', 'react-dom', 'zod', 'idb'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    globals: true,
    include: ['src/__tests__/**/*.test.ts'],
  },
});
