/// <reference types="vitest/config" />
import { defineConfig, type Connect, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Local servers only (`npm run dev`, `npm run preview`). On the site,
 * `public/_redirects` answers every `/next/…` address with the redesign's start
 * page; without this Vite would answer with index.html, the current site.
 */
const answerNext: Connect.NextHandleFunction = (req, _res, next) => {
  if (req.url?.startsWith('/next/')) req.url = '/next.html'
  next()
}

const nextScreens: Plugin = {
  name: 'next-screens',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use(answerNext)
  },
  configurePreviewServer(server) {
    server.middlewares.use(answerNext)
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), nextScreens],
  build: {
    rolldownOptions: {
      // Two start pages while the redesign is built next to the current site.
      input: { index: 'index.html', next: 'next.html' },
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
