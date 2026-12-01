import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import rateLimit from 'express-rate-limit'

import authRoutes from './routes/auth.js'
import publicRoutes from './routes/public.js'
import paymentsRoutes from './routes/payments.js'
import adminRoutes from './routes/admin.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootEnvPath = path.resolve(__dirname, '../../.env')
const serverEnvPath = path.resolve(__dirname, '../.env')
if (fs.existsSync(rootEnvPath)) dotenv.config({ path: rootEnvPath })
if (fs.existsSync(serverEnvPath)) dotenv.config({ path: serverEnvPath })

const app = express()
const port = Number(process.env.PORT || 3001)
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'
const adminPath = process.env.ADMIN_PATH || '/gestion'

app.set('trust proxy', 1)

app.use(
  helmet({
    contentSecurityPolicy: false,
  })
)

app.use(
  cors({
    origin: clientOrigin.split(',').map((o) => o.trim()),
    credentials: true,
  })
)

app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos. Esperá unos minutos antes de reintentar.' },
})

const checkoutLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Límite temporal de solicitudes alcanzado.' },
})

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'orileth-estetica-api' })
})

app.use('/api/auth', authLimiter, authRoutes)
app.use('/api/public', publicRoutes)
app.use('/api/payments', checkoutLimiter, paymentsRoutes)
app.use('/api/admin', adminRoutes)

// Disallow indexing of private management portal
app.get('/robots.txt', (_req, res) => {
  res.type('text/plain').send(`User-agent: *\nDisallow: ${adminPath}\nDisallow: /api/\n`)
})

// Serve built frontend in production (separated public vs private gestion bundle)
const distDir = path.resolve(__dirname, '../../dist')
if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
  app.use(express.static(distDir))

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next()

    const host = String(req.headers.host || '').toLowerCase()
    const isAdminSubdomain = host.startsWith('gestion.') || host.startsWith('panel.')
    const isAdminRoute = req.path === adminPath || req.path.startsWith(`${adminPath}/`)

    if (isAdminSubdomain || isAdminRoute) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow')
      return res.sendFile(path.join(distDir, 'gestion.html'))
    }

    return res.sendFile(path.join(distDir, 'index.html'))
  })
}

app.use((err, _req, res, _next) => {
  console.error(err)
  res.status(500).json({
    error:
      process.env.NODE_ENV === 'production'
        ? 'Error interno del servidor.'
        : err.message || 'Error interno del servidor.',
  })
})

app.listen(port, '127.0.0.1', () => {
  console.log(`Orileth Estética API escuchando en http://127.0.0.1:${port}`)
})
