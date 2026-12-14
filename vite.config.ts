import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { vibeDesign } from 'vibe-design/vite';

// `npm start` construit dist/ puis server.mjs le sert avec l'API (port 5190).
// `npm run dev` : Vite sur 5191, l'API reste celle de server.mjs (à lancer à côté).
export default defineConfig({
  plugins: [react(), tailwindcss(), vibeDesign({ app: 'aylabs-tierlists' })],
  publicDir: 'static',
  server: { port: 5191, proxy: { '/api': 'http://localhost:5190' } },
});
