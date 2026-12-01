import express from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { resolveEffectivePermissions } from '../lib/permissions.js'
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  signSessionToken,
} from '../middleware/auth.js'

const router = express.Router()

const loginSchema = z.object({
  email: z.string().email('Email inválido').trim().toLowerCase(),
  password: z.string().min(6, 'Contraseña requerida'),
})

const demoLoginSchema = z.object({
  role: z.enum(['OWNER', 'RECEPTION', 'SPECIALIST']),
})

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Ingresá tu contraseña actual.'),
  newPassword: z
    .string()
    .min(8, 'La nueva contraseña debe tener al menos 8 caracteres.')
    .max(100),
})

function serializeUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    permissions: resolveEffectivePermissions(user),
    staffProfileId: user.staffProfileId,
  }
}

router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message })
    }

    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email },
    })

    if (!user || !user.active) {
      return res.status(401).json({ error: 'Credenciales inválidas.' })
    }

    const valid = await bcrypt.compare(parsed.data.password, user.passwordHash)
    if (!valid) {
      return res.status(401).json({ error: 'Credenciales inválidas.' })
    }

    const token = signSessionToken(user)
    setSessionCookie(res, token)

    return res.json({ user: serializeUser(user) })
  } catch (err) {
    return next(err)
  }
})

router.post('/demo-login', async (req, res, next) => {
  try {
    const settings = await prisma.businessSettings.findUnique({ where: { id: 1 } })
    if (!settings?.demoModeEnabled) {
      return res.status(403).json({
        error: 'El acceso rápido de demostración está desactivado en Configuración.',
      })
    }

    const parsed = demoLoginSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: 'Rol inválido.' })
    }

    const user = await prisma.user.findFirst({
      where: { role: parsed.data.role, active: true },
      orderBy: { createdAt: 'asc' },
    })

    if (!user) {
      return res.status(404).json({ error: 'No hay cuenta demo para ese rol.' })
    }

    const token = signSessionToken(user)
    setSessionCookie(res, token)

    return res.json({ user: serializeUser(user) })
  } catch (err) {
    return next(err)
  }
})

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message })
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.id } })
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado.' })

    const valid = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash)
    if (!valid) {
      return res.status(400).json({ error: 'La contraseña actual es incorrecta.' })
    }

    const newHash = await bcrypt.hash(parsed.data.newPassword, 12)
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    })

    return res.json({ ok: true })
  } catch (err) {
    return next(err)
  }
})

router.post('/logout', (_req, res) => {
  clearSessionCookie(res)
  res.json({ ok: true })
})

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user })
})

export default router
