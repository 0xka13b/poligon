import { defineConfig } from 'vite';
// HMR is off on purpose: many headless pages use this server while files change.
export default defineConfig({
  server: { port: 5180, strictPort: true, hmr: false },
  build: { target: 'esnext', chunkSizeWarningLimit: 4000, rollupOptions: { input: { main: 'index.html', viewer: 'viewer.html' } } },
});
