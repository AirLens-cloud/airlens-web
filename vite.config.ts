/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      // The start page of the former site is still built: deploy.yml looks for its files.
      input: { index: 'index.html', old: 'old.html' },
      output: {
        // deploy.yml recognises a build by its one index-*.js. A chunk the two
        // pages share is named after a module, which can be called index too.
        chunkFileNames: (chunk) =>
          `assets/${chunk.name === 'index' ? 'shared' : '[name]'}-[hash].js`,
      },
    },
  },
  server: {
    // Dev-only bridge to the community API Worker: its ALLOWED_ORIGINS
    // allowlist rejects localhost, so the browser talks same-origin to Vite
    // and this proxy forwards without the localhost Origin header. Use
    // VITE_COMMUNITY_API_BASE="" (same-origin) in .env.local for dev.
    proxy: {
      '/api/proxy': {
        target: 'https://airlens.cloud',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            proxyReq.removeHeader('origin')
          })
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
  },
})
