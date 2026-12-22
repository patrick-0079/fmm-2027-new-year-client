import { defineConfig } from 'vite'

// The standalone fallback must work after the server has disappeared.
// Compile out the debug inspector and generate scenery locally in both modes.
export default defineConfig({
  define: { __GAME_DEBUG__: 'false', __PACKS__: 'null' },
})
