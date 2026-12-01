import express from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { generateCode, normalizePhone } from '../lib/utils.js'
import {
  ALL_PERMISSION_IDS,
  PERMISSION_CATALOG,
  ROLE_DEFAULT_PERMISSIONS,
  hasPermission,
  resolveEffectivePermissions,
} from '../lib/permissions.js'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { findSlotConflict } from '../services/availability.js'

const router = express.Router()
router.use(requireAuth)

router.get('/dashboard', async (req, res, next) => {
  try {
    const date = String(req.query.date || '')
    const canAgendaAll = hasPermission(req.user, 'agenda.all')
    const canCashflow = hasPermission(req.user, 'cashflow.view')
    const canOrders = hasPermission(req.user, 'orders.manage')
    const canClientsAll = hasPermission(req.user, 'clients.edit')
    const canUsers = hasPermission(req.user, 'users.manage')
    const canTeam = hasPermission(req.user, 'team.manage')

    const staffScopeId = req.user.staffProfileId || '__none__'
    const bookingWhere = {
      ...(date ? { date } : {}),
      ...(!canAgendaAll ? { staffId: staffScopeId } : {}),
    }

    const [
      settings,
      bookings,
      services,
      staff,
      blocks,
      products,
      packs,
      clients,
      orders,
      payments,
      users,
    ] = await Promise.all([
      prisma.businessSettings.findUnique({ where: { id: 1 } }),
      prisma.booking.findMany({
        where: bookingWhere,
        include: {
          items: true,
          staff: true,
          client: true,
          payments: true,
        },
        orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
      }),
      prisma.service.findMany({ orderBy: { name: 'asc' } }),
      prisma.staffProfile.findMany({
        where: !canAgendaAll ? { id: staffScopeId } : undefined,
        orderBy: { name: 'asc' },
      }),
      prisma.staffBlock.findMany({ orderBy: { date: 'asc' } }),
      hasPermission(req.user, 'store.edit') || canOrders
        ? prisma.product.findMany({ orderBy: { name: 'asc' } })
        : [],
      hasPermission(req.user, 'store.edit') || canClientsAll
        ? prisma.servicePack.findMany({
            include: { service: { select: { id: true, name: true } } },
            orderBy: { name: 'asc' },
          })
        : [],
      prisma.client.findMany({
        where: !canClientsAll
          ? {
              bookings: {
                some: { staffId: staffScopeId },
              },
            }
          : undefined,
        include: {
          clientPacks: {
            include: { pack: true },
          },
          bookings: {
            select: {
              id: true,
              date: true,
              status: true,
              totalAmount: true,
              staffId: true,
            },
          },
        },
        orderBy: { name: 'asc' },
      }),
      canOrders
        ? prisma.order.findMany({
            include: { items: true, client: true },
            orderBy: { createdAt: 'desc' },
            take: 50,
          })
        : [],
      canCashflow
        ? prisma.payment.findMany({
            where: { status: 'approved' },
            include: {
              booking: { select: { code: true, client: { select: { name: true } } } },
              order: { select: { code: true, client: { select: { name: true } } } },
            },
            orderBy: { createdAt: 'desc' },
            take: 40,
          })
        : [],
      canUsers || canTeam
        ? prisma.user.findMany({
            select: {
              id: true,
              email: true,
              name: true,
              role: true,
              permissions: true,
              active: true,
              staffProfileId: true,
              createdAt: true,
            },
            orderBy: [{ role: 'asc' }, { name: 'asc' }],
          })
        : [],
    ])

    return res.json({
      settings,
      bookings,
      services,
      staff,
      blocks,
      products,
      packs,
      clients,
      orders,
      payments,
      users: canUsers
        ? users.map((u) => ({
            ...u,
            permissions: resolveEffectivePermissions(u),
          }))
        : [],
      teamEmployees: users.map((u) => ({
        id: u.id,
        name: u.name,
        role: u.role,
        active: u.active,
        staffProfileId: u.staffProfileId,
      })),
      permissionCatalog: PERMISSION_CATALOG,
      roleDefaultPermissions: ROLE_DEFAULT_PERMISSIONS,
    })
  } catch (err) {
    return next(err)
  }
})

// Create booking from reception/specialist
router.post('/bookings', requirePermission('agenda.own', 'agenda.all'), async (req, res, next) => {
  try {
    const schema = z.object({
      serviceIds: z.array(z.string()).min(1),
      staffId: z.string().min(1),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      startTime: z.string().regex(/^\d{2}:\d{2}$/),
      clientName: z.string().trim().min(2),
      clientPhone: z.string().trim().min(6),
      clientEmail: z.string().optional().default(''),
      notes: z.string().optional().default(''),
      status: z
        .enum(['pendiente_pago', 'confirmado', 'en_sala', 'completado', 'cancelado', 'ausente'])
        .default('confirmado'),
      source: z.string().default('recepcion'),
    })

    const parsed = schema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message })
    }
    const data = parsed.data

    if (!hasPermission(req.user, 'agenda.all') && data.staffId !== req.user.staffProfileId) {
      return res.status(403).json({ error: 'Solo podés agendar en tu propia agenda.' })
    }

    const cleanPhone = normalizePhone(data.clientPhone)

    const booking = await prisma.$transaction(async (tx) => {
      const [services, staffList, dayBookings, dayBlocks] = await Promise.all([
        tx.service.findMany({ where: { id: { in: data.serviceIds } } }),
        tx.staffProfile.findMany({ where: { active: true } }),
        tx.booking.findMany({
          where: { date: data.date, status: { notIn: ['cancelado', 'ausente'] } },
        }),
        tx.staffBlock.findMany({ where: { date: data.date } }),
      ])

      if (services.length !== data.serviceIds.length) {
        throw Object.assign(new Error('Servicios inválidos.'), { statusCode: 400 })
      }

      const duration = services.reduce((sum, s) => sum + s.duration, 0)
      const totalAmount = services.reduce((sum, s) => sum + s.price, 0)

      if (data.status !== 'cancelado') {
        const conflict = findSlotConflict({
          date: data.date,
          startTime: data.startTime,
          duration,
          staffId: data.staffId,
          staffList,
          bookings: dayBookings,
          blocks: dayBlocks,
        })
        if (conflict) throw Object.assign(new Error(conflict), { statusCode: 409 })
      }

      const client = await tx.client.upsert({
        where: { phone: cleanPhone },
        create: {
          phone: cleanPhone,
          rawPhone: data.clientPhone,
          name: data.clientName,
          email: data.clientEmail || '',
        },
        update: {
          name: data.clientName,
          rawPhone: data.clientPhone,
        },
      })

      return tx.booking.create({
        data: {
          code: generateCode('ORL'),
          date: data.date,
          startTime: data.startTime,
          duration,
          staffId: data.staffId,
          clientId: client.id,
          status: data.status,
          source: data.source,
          notes: data.notes,
          totalAmount,
          depositRequired: 0,
          paymentStatus: 'pendiente',
          items: {
            create: services.map((s) => ({
              serviceId: s.id,
              serviceName: s.name,
              unitPrice: s.price,
              duration: s.duration,
            })),
          },
        },
        include: { items: true, staff: true, client: true, payments: true },
      })
    })

    return res.status(201).json({ booking })
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message })
    return next(err)
  }
})

router.patch('/bookings/:id', requirePermission('agenda.own', 'agenda.all'), async (req, res, next) => {
  try {
    const existing = await prisma.booking.findUnique({ where: { id: req.params.id } })
    if (!existing) return res.status(404).json({ error: 'Turno no encontrado.' })

    if (!hasPermission(req.user, 'agenda.all') && existing.staffId !== req.user.staffProfileId) {
      return res.status(403).json({ error: 'No tenés permiso para modificar este turno.' })
    }

    const schema = z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      staffId: z.string().optional(),
      status: z
        .enum(['pendiente_pago', 'confirmado', 'en_sala', 'completado', 'cancelado', 'ausente'])
        .optional(),
      notes: z.string().optional(),
      serviceIds: z.array(z.string()).min(1).optional(),
    })

    const parsed = schema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message })
    }
    const patch = parsed.data

    const updated = await prisma.$transaction(async (tx) => {
      const targetDate = patch.date || existing.date
      const targetTime = patch.startTime || existing.startTime
      const targetStaffId = patch.staffId || existing.staffId
      const targetStatus = patch.status || existing.status

      let nextDuration = existing.duration
      let nextTotalAmount = existing.totalAmount
      let nextItemsCreate = null

      if (patch.serviceIds) {
        const services = await tx.service.findMany({
          where: { id: { in: patch.serviceIds } },
        })
        if (services.length !== patch.serviceIds.length) {
          throw Object.assign(new Error('Servicios inválidos.'), { statusCode: 400 })
        }
        nextDuration = services.reduce((sum, s) => sum + s.duration, 0)
        nextTotalAmount = services.reduce((sum, s) => sum + s.price, 0)
        nextItemsCreate = services.map((s) => ({
          serviceId: s.id,
          serviceName: s.name,
          unitPrice: s.price,
          duration: s.duration,
        }))
      }

      if (targetStatus !== 'cancelado' && targetStatus !== 'ausente') {
        const [staffList, dayBookings, dayBlocks] = await Promise.all([
          tx.staffProfile.findMany({ where: { active: true } }),
          tx.booking.findMany({
            where: { date: targetDate, status: { notIn: ['cancelado', 'ausente'] } },
          }),
          tx.staffBlock.findMany({ where: { date: targetDate } }),
        ])
        const conflict = findSlotConflict({
          date: targetDate,
          startTime: targetTime,
          duration: nextDuration,
          staffId: targetStaffId,
          staffList,
          bookings: dayBookings,
          blocks: dayBlocks,
          excludeBookingId: existing.id,
        })
        if (conflict) throw Object.assign(new Error(conflict), { statusCode: 409 })
      }

      if (nextItemsCreate) {
        await tx.bookingItem.deleteMany({ where: { bookingId: existing.id } })
      }

      if (patch.status === 'cancelado' && existing.status !== 'cancelado' && existing.clientPackId) {
        await tx.clientPack.update({
          where: { id: existing.clientPackId },
          data: { usedSessions: { decrement: 1 } },
        })
      }

      return tx.booking.update({
        where: { id: existing.id },
        data: {
          date: targetDate,
          startTime: targetTime,
          staffId: targetStaffId,
          status: targetStatus,
          duration: nextDuration,
          totalAmount: nextTotalAmount,
          ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
          ...(nextItemsCreate ? { items: { create: nextItemsCreate } } : {}),
        },
        include: { items: true, staff: true, client: true, payments: true },
      })
    })

    return res.json({ booking: updated })
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message })
    return next(err)
  }
})

router.delete('/bookings/:id', requirePermission('agenda.all'), async (req, res, next) => {
  try {
    await prisma.booking.delete({ where: { id: req.params.id } })
    return res.json({ ok: true })
  } catch (err) {
    return next(err)
  }
})

// Record in-studio payment (cash, transfer, POS card)
router.post(
  '/bookings/:id/manual-payment',
  requirePermission('cashflow.view'),
  async (req, res, next) => {
    try {
      const schema = z.object({
        amount: z.number().int().positive(),
        method: z.enum(['manual_cash', 'manual_transfer', 'manual_card']),
      })
      const parsed = schema.safeParse(req.body)
      if (!parsed.success) return res.status(400).json({ error: 'Monto o método inválido.' })

      const updated = await prisma.$transaction(async (tx) => {
        const booking = await tx.booking.findUnique({ where: { id: req.params.id } })
        if (!booking) throw Object.assign(new Error('Turno no encontrado.'), { statusCode: 404 })

        const nextPaidInStudio = booking.paidInStudio + parsed.data.amount
        const totalPaid = booking.paidOnline + nextPaidInStudio
        const nextPaymentStatus =
          totalPaid >= booking.totalAmount
            ? 'pagado'
            : totalPaid >= booking.depositRequired && booking.depositRequired > 0
            ? 'sena_abonada'
            : 'pendiente'

        await tx.payment.create({
          data: {
            provider: parsed.data.method,
            bookingId: booking.id,
            amount: parsed.data.amount,
            currency: 'ARS',
            status: 'approved',
            rawMetadata: { recordedBy: req.user.email },
          },
        })

        return tx.booking.update({
          where: { id: booking.id },
          data: {
            paidInStudio: nextPaidInStudio,
            paymentStatus: nextPaymentStatus,
            status: booking.status === 'pendiente_pago' ? 'confirmado' : booking.status,
          },
          include: { items: true, staff: true, client: true, payments: true },
        })
      })

      return res.json({ booking: updated })
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ error: err.message })
      return next(err)
    }
  }
)

// Services CRUD
router.post('/services', requirePermission('services.edit'), async (req, res, next) => {
  try {
    const schema = z.object({
      id: z.string().optional(),
      name: z.string().trim().min(2),
      category: z.string().min(1),
      duration: z.number().int().min(30, 'La duración mínima de un servicio es 30 minutos.').max(360),
      price: z.number().int().min(0),
      depositPercent: z.number().int().min(0).max(100).nullable().optional(),
      description: z.string().optional().default(''),
      prepNote: z.string().optional().default(''),
      active: z.boolean().optional().default(true),
      popular: z.boolean().optional().default(false),
    })
    const parsed = schema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'Datos de servicio inválidos.' })

    const { id, ...fields } = parsed.data
    const service = id
      ? await prisma.service.update({ where: { id }, data: fields })
      : await prisma.service.create({ data: fields })

    return res.json({ service })
  } catch (err) {
    return next(err)
  }
})

router.patch('/services/:id/toggle', requirePermission('services.edit'), async (req, res, next) => {
  try {
    const current = await prisma.service.findUnique({ where: { id: req.params.id } })
    if (!current) return res.status(404).json({ error: 'Servicio no encontrado.' })
    const service = await prisma.service.update({
      where: { id: current.id },
      data: { active: !current.active },
    })
    return res.json({ service })
  } catch (err) {
    return next(err)
  }
})

// Products & Stock CRUD
router.post('/products', requirePermission('store.edit'), async (req, res, next) => {
  try {
    const schema = z.object({
      id: z.string().optional(),
      name: z.string().trim().min(2),
      category: z.string().trim().min(2),
      description: z.string().optional().default(''),
      price: z.number().int().min(0),
      stock: z.number().int().min(0),
      type: z.enum(['PHYSICAL', 'VOUCHER']).default('PHYSICAL'),
      imageUrl: z.string().optional().default(''),
      active: z.boolean().optional().default(true),
    })
    const parsed = schema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'Datos de producto inválidos.' })
    const { id, ...fields } = parsed.data

    const product = id
      ? await prisma.product.update({ where: { id }, data: fields })
      : await prisma.product.create({ data: fields })

    return res.json({ product })
  } catch (err) {
    return next(err)
  }
})

// Service Packs CRUD & Client Pack Assignment
router.post('/packs', requirePermission('store.edit'), async (req, res, next) => {
  try {
    const schema = z.object({
      id: z.string().optional(),
      name: z.string().trim().min(2),
      description: z.string().optional().default(''),
      serviceId: z.string().min(1),
      sessionsCount: z.number().int().min(2).max(30),
      price: z.number().int().min(0),
      validityDays: z.number().int().min(30).max(730).default(180),
      active: z.boolean().optional().default(true),
    })
    const parsed = schema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'Datos de pack inválidos.' })
    const { id, ...fields } = parsed.data

    const pack = id
      ? await prisma.servicePack.update({ where: { id }, data: fields })
      : await prisma.servicePack.create({ data: fields })
    return res.json({ pack })
  } catch (err) {
    return next(err)
  }
})

router.post('/clients/:id/packs', requirePermission('clients.edit'), async (req, res, next) => {
  try {
    const packId = String(req.body?.packId || '')
    const pack = await prisma.servicePack.findUnique({ where: { id: packId } })
    if (!pack) return res.status(404).json({ error: 'Pack no encontrado.' })

    const expiresAt = new Date()
    expiresAt.setDate(expiresAt.getDate() + pack.validityDays)

    const clientPack = await prisma.clientPack.create({
      data: {
        clientId: req.params.id,
        packId: pack.id,
        totalSessions: pack.sessionsCount,
        usedSessions: 0,
        expiresAt,
        paymentStatus: 'pagado',
      },
      include: { pack: true },
    })

    return res.status(201).json({ clientPack })
  } catch (err) {
    return next(err)
  }
})

router.patch('/orders/:id/status', requirePermission('orders.manage'), async (req, res, next) => {
  try {
    const status = z.enum(['pendiente_pago', 'pagado', 'entregado', 'cancelado']).parse(req.body?.status)
    const order = await prisma.order.update({
      where: { id: req.params.id },
      data: { status },
      include: { items: true, client: true },
    })
    return res.json({ order })
  } catch (err) {
    return next(err)
  }
})

// Clients update
router.patch('/clients/:id', requirePermission('clients.edit', 'agenda.own'), async (req, res, next) => {
  try {
    if (!hasPermission(req.user, 'clients.edit')) {
      const hasBooking = await prisma.booking.findFirst({
        where: { clientId: req.params.id, staffId: req.user.staffProfileId || '__none__' },
      })
      if (!hasBooking) {
        return res.status(403).json({ error: 'No tenés permiso para editar esta ficha.' })
      }
    }

    const schema = z.object({
      notes: z.string().max(1000).optional(),
      vip: z.boolean().optional(),
      name: z.string().trim().min(2).optional(),
    })
    const parsed = schema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'Datos inválidos.' })

    const client = await prisma.client.update({
      where: { id: req.params.id },
      data: parsed.data,
    })
    return res.json({ client })
  } catch (err) {
    return next(err)
  }
})

// Staff & Blocks
const quarterHourTimeRegex = /^\d{2}:(00|15|30|45)$/

router.post('/staff', requirePermission('team.manage'), async (req, res, next) => {
  try {
    const schema = z.object({
      id: z.string().optional(),
      linkUserId: z.string().optional(),
      name: z.string().trim().min(2, 'Ingresá el nombre.'),
      roleTitle: z.string().trim().min(2, 'Ingresá el rol o especialidad.'),
      bio: z.string().optional().default(''),
      initials: z.string().trim().min(1).max(3),
      colorBadge: z.string().optional().default('bg-blush-200 text-blush-700'),
      categories: z.array(z.string()).min(1, 'Seleccioná al menos un área de trabajo.'),
      workDays: z.array(z.number().int().min(0).max(6)),
      startHour: z.string().regex(quarterHourTimeRegex, 'Horario inicio debe ser en bloques de 15 min.'),
      endHour: z.string().regex(quarterHourTimeRegex, 'Horario fin debe ser en bloques de 15 min.'),
      breakStart: z.string().regex(quarterHourTimeRegex).nullable().optional().or(z.literal('')),
      breakEnd: z.string().regex(quarterHourTimeRegex).nullable().optional().or(z.literal('')),
      active: z.boolean().optional().default(true),
    })
    const parsed = schema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos de especialista inválidos.' })
    }
    const { id, linkUserId, ...rawFields } = parsed.data
    const fields = {
      ...rawFields,
      breakStart: rawFields.breakStart || null,
      breakEnd: rawFields.breakEnd || null,
    }

    const person = await prisma.$transaction(async (tx) => {
      const saved = id
        ? await tx.staffProfile.update({ where: { id }, data: fields })
        : await tx.staffProfile.create({ data: fields })

      if (linkUserId) {
        await tx.user.update({
          where: { id: linkUserId },
          data: { staffProfileId: saved.id },
        })
      }
      return saved
    })

    return res.json({ staff: person })
  } catch (err) {
    return next(err)
  }
})

router.post('/blocks', requirePermission('blocks.manage'), async (req, res, next) => {
  try {
    const schema = z.object({
      staffId: z.string().nullable().optional(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      allDay: z.boolean().default(true),
      startTime: z.string().nullable().optional(),
      endTime: z.string().nullable().optional(),
      reason: z.string().trim().min(2),
    })
    const parsed = schema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'Datos de bloqueo inválidos.' })

    const block = await prisma.staffBlock.create({
      data: {
        staffId: parsed.data.staffId || null,
        date: parsed.data.date,
        allDay: parsed.data.allDay,
        startTime: parsed.data.allDay ? null : parsed.data.startTime,
        endTime: parsed.data.allDay ? null : parsed.data.endTime,
        reason: parsed.data.reason,
      },
    })
    return res.status(201).json({ block })
  } catch (err) {
    return next(err)
  }
})

router.delete('/blocks/:id', requirePermission('blocks.manage'), async (req, res, next) => {
  try {
    await prisma.staffBlock.delete({ where: { id: req.params.id } })
    return res.json({ ok: true })
  } catch (err) {
    return next(err)
  }
})

// Users, Passwords & Granular Permissions Management
router.get('/users', requirePermission('users.manage'), async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        permissions: true,
        active: true,
        staffProfileId: true,
        createdAt: true,
      },
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
    })
    return res.json({
      users: users.map((u) => ({
        ...u,
        permissions: resolveEffectivePermissions(u),
      })),
    })
  } catch (err) {
    return next(err)
  }
})

router.post('/users', requirePermission('users.manage'), async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().trim().min(2, 'Ingresá el nombre.'),
      email: z.string().email('Email inválido.').trim().toLowerCase(),
      password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.'),
      role: z.enum(['OWNER', 'RECEPTION', 'SPECIALIST']),
      permissions: z.array(z.enum(ALL_PERMISSION_IDS)).optional(),
      staffProfileId: z.string().nullable().optional(),
      active: z.boolean().optional().default(true),
    })

    const parsed = schema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message })
    }

    const exists = await prisma.user.findUnique({ where: { email: parsed.data.email } })
    if (exists) {
      return res.status(409).json({ error: 'Ya existe una cuenta con ese email.' })
    }

    const perms =
      parsed.data.permissions && parsed.data.permissions.length > 0
        ? parsed.data.permissions
        : ROLE_DEFAULT_PERMISSIONS[parsed.data.role]

    const passwordHash = await bcrypt.hash(parsed.data.password, 12)
    const created = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash,
        role: parsed.data.role,
        permissions: perms,
        staffProfileId: parsed.data.staffProfileId || null,
        active: parsed.data.active,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        permissions: true,
        active: true,
        staffProfileId: true,
        createdAt: true,
      },
    })

    return res.status(201).json({
      user: { ...created, permissions: resolveEffectivePermissions(created) },
    })
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Esa especialista ya está vinculada a otro usuario.' })
    }
    return next(err)
  }
})

router.patch('/users/:id', requirePermission('users.manage'), async (req, res, next) => {
  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } })
    if (!target) return res.status(404).json({ error: 'Usuario no encontrado.' })

    const schema = z.object({
      name: z.string().trim().min(2).optional(),
      email: z.string().email().trim().toLowerCase().optional(),
      role: z.enum(['OWNER', 'RECEPTION', 'SPECIALIST']).optional(),
      permissions: z.array(z.enum(ALL_PERMISSION_IDS)).optional(),
      staffProfileId: z.string().nullable().optional(),
      active: z.boolean().optional(),
      newPassword: z
        .string()
        .min(8, 'La contraseña nueva debe tener al menos 8 caracteres.')
        .optional()
        .or(z.literal('')),
    })

    const parsed = schema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message })
    }
    const d = parsed.data

    if (target.id === req.user.id && d.active === false) {
      return res.status(400).json({ error: 'No podés desactivar tu propia cuenta.' })
    }
    if (target.id === req.user.id && d.permissions && !d.permissions.includes('users.manage')) {
      return res.status(400).json({ error: 'No podés quitarte el permiso de administrar usuarios.' })
    }

    const updateData = {
      ...(d.name !== undefined ? { name: d.name } : {}),
      ...(d.email !== undefined ? { email: d.email } : {}),
      ...(d.role !== undefined ? { role: d.role } : {}),
      ...(d.permissions !== undefined ? { permissions: d.permissions } : {}),
      ...(d.staffProfileId !== undefined ? { staffProfileId: d.staffProfileId || null } : {}),
      ...(d.active !== undefined ? { active: d.active } : {}),
    }

    if (d.newPassword) {
      updateData.passwordHash = await bcrypt.hash(d.newPassword, 12)
    }

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: updateData,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        permissions: true,
        active: true,
        staffProfileId: true,
        createdAt: true,
      },
    })

    return res.json({
      user: { ...updated, permissions: resolveEffectivePermissions(updated) },
    })
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Email o especialista ya en uso por otra cuenta.' })
    }
    return next(err)
  }
})

// White-label settings
router.put('/settings', requirePermission('brand.edit'), async (req, res, next) => {
  try {
    const schema = z.object({
      studioName: z.string().trim().min(2).max(80),
      tagline: z.string().trim().max(120),
      logoUrl: z.string().trim().max(500).optional().default(''),
      themePreset: z.enum(['blush', 'sage', 'champagne', 'lavender']),
      address: z.string().trim().max(160),
      whatsappPhone: z.string().trim().max(30),
      instagramHandle: z.string().trim().max(60),
      defaultDepositPercent: z.number().int().min(0).max(100),
      cancelHoursLimit: z.number().int().min(0).max(168),
      demoModeEnabled: z.boolean(),
    })

    const parsed = schema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'Configuración inválida.' })

    const settings = await prisma.businessSettings.update({
      where: { id: 1 },
      data: parsed.data,
    })

    return res.json({ settings })
  } catch (err) {
    return next(err)
  }
})

export default router
