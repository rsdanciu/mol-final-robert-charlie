import { defineConfig } from 'vite';

// GitHub Pages serves this project from https://<user>.github.io/mol-final-robert-charlie/
// so every URL must be prefixed with this base. In code, never hard-code it —
// use import.meta.env.BASE_URL (see src/core/paths.js).
export default defineConfig({
  base: '/mol-final-robert-charlie/',
  publicDir: 'public',
  server: {
    port: 5173,
    strictPort: false,
  },
  preview: {
    port: 4173,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    // three.js is ~700 kB minified on its own; keep the warning meaningful for app code.
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        // Put three.js in its own long-lived chunk. App-code changes then do not
        // change the three.js file hash, so returning visitors keep it cached.
        codeSplitting: {
          groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }],
        },
      },
    },
  },
});
