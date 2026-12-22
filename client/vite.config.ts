import { defineConfig } from 'vite'

// The host page owns solo play, the login and multiplayer game load on demand.
export default defineConfig({
  base: './',
  publicDir: false,
  define: { __GAME_DEBUG__: 'false', __PACKS__: 'null' },
  build: {
    manifest: true,
    rolldownOptions: { input: 'src/login.ts' },
    chunkSizeWarningLimit: 1100,
  },
})
