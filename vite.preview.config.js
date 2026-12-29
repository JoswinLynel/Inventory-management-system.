// Builds the clickable preview: same screens and rules, no server, sample logins.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ plugins: [react()], base: './', publicDir: false, resolve: { conditions: ['preview', 'module', 'browser', 'development|production'] },
  build: { outDir: 'preview', assetsInlineLimit: 200000, chunkSizeWarningLimit: 3000, modulePreload: false } });
