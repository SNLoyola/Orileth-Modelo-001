import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

function privatePortalRewrite() {
  const rewrite = (req, _res, next) => {
    const url = req.url?.split('?')[0] || '/'
    const host = String(req.headers.host || '').toLowerCase()
    const isAdminSubdomain = host.startsWith('gestion.') || host.startsWith('panel.')
    if (
      !url.startsWith('/api') &&
      !url.startsWith('/@') &&
      !url.includes('.') &&
      (isAdminSubdomain || url === '/gestion' || url.startsWith('/gestion/'))
    ) {
      req.url = '/gestion.html'
    }
    next()
  }
  return {
    name: 'private-portal-rewrite',
    configureServer(server) {
      server.middlewares.use(rewrite)
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite)
    },
  }
}

export default defineConfig({
  plugins: [react(), privatePortalRewrite()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        gestion: resolve(__dirname, 'gestion.html'),
      },
    },
  },
})
