import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Forge serves the built files from a sub-path, so every asset URL must be relative
// ("./assets/x.js", not "/assets/x.js"). `outDir: 'build'` is what manifest.yml points at.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'build', emptyOutDir: true },
});
