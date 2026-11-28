import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createApi } from './server/api.mjs';

export default defineConfig({
  // Client variables require an explicit COURSEPATH_PUBLIC_ prefix.
  envPrefix: 'COURSEPATH_PUBLIC_',
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.coursepath-data/**'] },
    watch: { ignored: '**/.coursepath-data/**' },
  },
  plugins: [
    react(),
    {
      name: 'coursepath-api',
      configureServer(server) {
        server.middlewares.use(createApi());
      },
    },
  ],
});
