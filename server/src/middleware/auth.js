import jwt from 'jsonwebtoken'
import { prisma } from '../lib/prisma.js'
import { hasPermission, resolveEffectivePermissions } from '../lib/permissions.js'

export const AUTH_COOKIE_NAME = 'orileth_session'

function getJwtSecret() {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET inseguro o no configurado en producción')
    }
    return 'dev-only-fallback-secret-change-in-env-123456'
  }
  return secret
}

export function signSessionToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      staffProfileId: user.staffProfileId || null,
    },
    getJwtSecret(),
    { expiresIn: '7d' }
  )
}

export function setSessionCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production'
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  })
}

export function clearSessionCookie(res) {
  res.clearCookie(AUTH_COOKIE_NAME, { path: '/' })
}

export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME]
    if (!token) {
      return res.status(401).json({ error: 'Sesión requerida. Iniciá sesión para continuar.' })
    }

    const decoded = jwt.verify(token, getJwtSecret())
    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        permissions: true,
        active: true,
        staffProfileId: true,
      },
    })

    if (!user || !user.active) {
      clearSessionCookie(res)
      return res.status(401).json({ error: 'Usuario inactivo o inválido.' })
    }

    req.user = {
      ...user,
      permissions: resolveEffectivePermissions(user),
    }
    return next()
  } catch {
    return res.status(401).json({ error: 'Sesión expirada o inválida.' })
  }
}

export function requirePermission(...requiredPerms) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'No autenticado.' })
    }
    const ok = requiredPerms.some((perm) => hasPermission(req.user, perm))
    if (!ok) {
      return res.status(403).json({
        error: 'No tenés permisos suficientes para realizar esta acción.',
      })
    }
    return next()
  }
}
