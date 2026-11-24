import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { devvit } from '@devvit/start/vite';

// Source maps are disabled: the CLI uploads the server map with the bundle
// (6+ MB), and that slow upload made Reddit's app-version create time out
// (503, then a misleading "You must be logged in" on retry).
export default defineConfig({
  plugins: [
    react(),
    tailwind(),
    devvit({
      client: { build: { sourcemap: false } },
      server: { build: { sourcemap: false } },
    }),
  ],
});
