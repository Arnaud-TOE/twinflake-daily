import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

// Local bench to play generated flakes without Reddit: `npm run bench`.
export default defineConfig({
  root: 'bench',
  plugins: [react(), tailwind()],
  server: { port: 5199, strictPort: true },
});
