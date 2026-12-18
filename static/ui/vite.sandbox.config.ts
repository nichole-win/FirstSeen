import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The browser sandbox (GitHub Pages): a second, separate build of the same components.
// vite.config.ts, which builds what Forge serves, does not know about it.
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here('./sandbox'),
  base: './', // Pages serves from /FirstSeen/, so asset URLs must be relative
  publicDir: here('./public'),
  plugins: [react()],
  resolve: { alias: { '@forge/bridge': here('./sandbox/bridge.ts') } },
  build: { outDir: here('../../docs-site'), emptyOutDir: true },
});
