import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
// ESM-сборка libsodium-wrappers-sumo ссылается на несуществующий
// ./libsodium-sumo.mjs. require.resolve уважает поле exports и возвращает
// абсолютный путь к самодостаточной CJS-сборке — на него и алиасим.
const sodiumCjs = require.resolve('libsodium-wrappers-sumo');

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
  },
  resolve: {
    alias: {
      'libsodium-wrappers-sumo': sodiumCjs,
    },
  },
  optimizeDeps: {
    include: ['libsodium-wrappers-sumo'],
  },
});
