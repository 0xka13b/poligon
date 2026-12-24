import { defineConfig } from 'vite';

async function multiplayer({ httpServer }) {
  if (!httpServer || process.env.VITE_GAME_SERVER) return;
  const { attachGame } = await import('./server/socket.js');
  attachGame(httpServer);
}

// HMR is off on purpose: many headless pages use this server while files change.
export default defineConfig({
  plugins: [{ name: 'poligon-server', configureServer: multiplayer, configurePreviewServer: multiplayer }],
  server: { port: 5180, strictPort: true, hmr: false },
  build: { target: 'esnext', chunkSizeWarningLimit: 4000, rollupOptions: { input: { main: 'index.html', viewer: 'viewer.html' } } },
});
