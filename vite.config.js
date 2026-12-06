import { defineConfig } from 'vite';

/**
 * The game ships as an ES-module Vite app. Three.js is the largest dependency
 * and changes far less often than game code, so it gets its own cacheable
 * chunk. Game scenes and data stay in the entry chunk because they are needed
 * as soon as the title screen appears.
 */
export default defineConfig({
  build: {
    // Three.js is a single 608 kB minified module; splitting it further would
    // only break its internal module graph. The warning is raised so real
    // regressions in game code still surface.
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
          return undefined;
        }
      }
    }
  }
});
