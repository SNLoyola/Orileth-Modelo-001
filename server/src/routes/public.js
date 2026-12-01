import express from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { generateCode, normalizePhone, timeToMinutes } from '../lib/utils.js'
import { computeAvailableSlots, findSlotConflict } from '../services/availability.js'

const router = express.Router()

const createBookingSchema = z.object({
  serviceIds: z.array(z.string().min(1)).min(1, 'Elegí al menos un tratamiento.'),
  staffId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida.'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Horario inválido.'),
  clientName: z.string().trim().min(2, 'Ingresá tu nombre y apellido.'),
  clientPhone: z.string().trim().min(6, 'Ingresá un teléfono o WhatsApp válido.'),
  clientEmail: z.string().trim().email('Email inválido').optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional().default(''),
  paymentChoice: z.enum(['deposit', 'full', 'pack', 'studio']).default('deposit'),
  clientPackId: z.string().optional().nullable(),
})

const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        kind: z.enum(['product', 'pack']),
        id: z.string().min(1),
        quantity: z.number().int().min(1).max(20),
      })
    )
    .min(1, 'El carrito está vacío.'),
  clientName: z.string().trim().min(2, 'Ingresá tu nombre y apellido.'),
  clientPhone: z.string().trim().min(6, 'Ingresá un teléfono o WhatsApp válido.'),
  clientEmail: z.string().trim().email('Email inválido').optional().or(z.literal('')),
  deliveryType: z.enum(['PICKUP', 'DELIVERY']).default('PICKUP'),
  shippingAddress: z.string().trim().max(250).optional().default(''),
  notes: z.string().trim().max(400).optional().default(''),
})

function hoursUntilAppointment(dateISO, startTime) {
  const [y, m, d] = dateISO.split('-').map(Number)
  const [hh, mm] = startTime.split(':').map(Number)
  const target = new Date(y, m - 1, d, hh, mm, 0)
  return (target.getTime() - Date.now()) / (1000 * 60 * 60)
}

router.get('/bootstrap', async (_req, res, next) => {
  try {
    const [settings, services, staff, packs, products, blocks] = await Promise.all([
      prisma.businessSettings.findUnique({ where: { id: 1 } }),
      prisma.service.findMany({
        where: { active: true },
        orderBy: [{ popular: 'desc' }, { name: 'asc' }],
      }),
      prisma.staffProfile.findMany({
        where: { active: true },
        orderBy: { name: 'asc' },
      }),
      prisma.servicePack.findMany({
        where: { active: true },
        include: { service: { select: { id: true, name: true, category: true, duration: true } } },
        orderBy: { price: 'asc' },
      }),
      prisma.product.findMany({
        where: { active: true },
        orderBy: [{ type: 'asc' }, { name: 'asc' }],
      }),
      prisma.staffBlock.findMany({
        select: {
          id: true,
          staffId: true,
          date: true,
          startTime: true,
          endTime: true,
          allDay: true,
        },
      }),
    ])

    return res.json({
      settings,
      services,
      staff,
      packs,
      products,
      blocks,
      mpLiveMode: Boolean(process.env.MP_ACCESS_TOKEN),
      mpDemoMode: process.env.MP_DEMO_MODE === 'true',
    })
  } catch (err) {
    return next(err)
  }
})

router.get('/availability', async (req, res, next) => {
  try {
    const date = String(req.query.date || '')
    const staffId = String(req.query.staffId || 'any')
    const serviceIds = String(req.query.serviceIds || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || serviceIds.length === 0) {
      return res.json({ slots: [] })
    }

    const [services, staffList, bookings, blocks] = await Promise.all([
      prisma.service.findMany({ where: { id: { in: serviceIds }, active: true } }),
      prisma.staffProfile.findMany({ where: { active: true } }),
      prisma.booking.findMany({
        where: { date, status: { notIn: ['cancelado', 'ausente'] } },
      }),
      prisma.staffBlock.findMany({ where: { date } }),
    ])

    if (services.length !== serviceIds.length) {
      return res.status(400).json({ error: 'Algunos tratamientos no están disponibles.' })
    }

    const totalDuration = services.reduce((acc, s) => acc + s.duration, 0)
    const categories = [...new Set(services.map((s) => s.category))]
    const eligibleStaff = staffList.filter((person) =>
      categories.every((cat) => person.categories.includes(cat))
    )

    const slots = computeAvailableSlots({
      date,
      totalDuration,
      staffId,
      eligibleStaff,
      bookings,
      blocks,
      stepMinutes: 30,
    })

    return res.json({ slots })
  } catch (err) {
    return next(err)
  }
})

router.get('/client-packs', async (req, res, next) => {
  try {
    const phone = normalizePhone(req.query.phone)
    const serviceIds = String(req.query.serviceIds || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    if (phone.length < 6) {
      return res.json({ packs: [] })
    }

    const client = await prisma.client.findUnique({ where: { phone } })
    if (!client) return res.json({ packs: [] })

    const now = new Date()
    const clientPacks = await prisma.clientPack.findMany({
      where: {
        clientId: client.id,
        paymentStatus: 'pagado',
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      include: {
        pack: {
          include: { service: { select: { id: true, name: true } } },
        },
      },
    })

    const available = clientPacks.filter((cp) => {
      const remaining = cp.totalSessions - cp.usedSessions
      if (remaining <= 0) return false
      if (serviceIds.length === 0) return true
      return serviceIds.includes(cp.pack.serviceId)
    })

    return res.json({
      packs: available.map((cp) => ({
        id: cp.id,
        packName: cp.pack.name,
        serviceId: cp.pack.serviceId,
        serviceName: cp.pack.service.name,
        remainingSessions: cp.totalSessions - cp.usedSessions,
        totalSessions: cp.totalSessions,
      })),
    })
  } catch (err) {
    return next(err)
  }
})

router.post('/bookings', async (req, res, next) => {
  try {
    const parsed = createBookingSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message })
    }

    const data = parsed.data
    const cleanPhone = normalizePhone(data.clientPhone)
    if (cleanPhone.length < 6) {
      return res.status(400).json({ error: 'Teléfono o WhatsApp inválido.' })
    }

    const created = await prisma.$transaction(async (tx) => {
      const settings = await tx.businessSettings.findUnique({ where: { id: 1 } })
      const services = await tx.service.findMany({
        where: { id: { in: data.serviceIds }, active: true },
      })
      if (services.length !== data.serviceIds.length) {
        throw Object.assign(new Error('Uno o más tratamientos no existen o están pausados.'), { statusCode: 400 })
      }

      const totalDuration = services.reduce((acc, s) => acc + s.duration, 0)
      const totalAmount = services.reduce((acc, s) => acc + s.price, 0)
      const categories = [...new Set(services.map((s) => s.category))]

      const staffList = await tx.staffProfile.findMany({ where: { active: true } })
      const eligibleStaff = staffList.filter((p) =>
        categories.every((cat) => p.categories.includes(cat))
      )

      const [dayBookings, dayBlocks] = await Promise.all([
        tx.booking.findMany({
          where: { date: data.date, status: { notIn: ['cancelado', 'ausente'] } },
        }),
        tx.staffBlock.findMany({ where: { date: data.date } }),
      ])

      let assignedStaffId = data.staffId
      if (assignedStaffId === 'any') {
        const freePerson = eligibleStaff.find(
          (person) =>
            !findSlotConflict({
              date: data.date,
              startTime: data.startTime,
              duration: totalDuration,
              staffId: person.id,
              staffList: eligibleStaff,
              bookings: dayBookings,
              blocks: dayBlocks,
            })
        )
        if (!freePerson) {
          throw Object.assign(new Error('Ese horario acaba de ocuparse. Elegí otro disponible.'), { statusCode: 409 })
        }
        assignedStaffId = freePerson.id
      } else {
        const isEligible = eligibleStaff.some((s) => s.id === assignedStaffId)
        if (!isEligible) {
          throw Object.assign(new Error('La especialista elegida no realiza todos los servicios seleccionados.'), { statusCode: 400 })
        }
        const conflict = findSlotConflict({
          date: data.date,
          startTime: data.startTime,
          duration: totalDuration,
          staffId: assignedStaffId,
          staffList: eligibleStaff,
          bookings: dayBookings,
          blocks: dayBlocks,
        })
        if (conflict) {
          throw Object.assign(new Error(conflict), { statusCode: 409 })
        }
      }

      // Upsert client profile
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
          ...(data.clientEmail ? { email: data.clientEmail } : {}),
        },
      })

      const depositPercent = settings?.defaultDepositPercent ?? 30
      let depositRequired = Math.round((totalAmount * depositPercent) / 100)
      let initialStatus = depositRequired > 0 ? 'pendiente_pago' : 'confirmado'
      let paymentStatus = 'pendiente'
      let usedPackId = null

      if (data.paymentChoice === 'pack') {
        if (!data.clientPackId || services.length !== 1) {
          throw Object.assign(new Error('Seleccioná un pack válido para 1 tratamiento compatible.'), { statusCode: 400 })
        }
        const packRecord = await tx.clientPack.findUnique({
          where: { id: data.clientPackId },
          include: { pack: true },
        })
        if (
          !packRecord ||
          packRecord.clientId !== client.id ||
          packRecord.paymentStatus !== 'pagado' ||
          packRecord.pack.serviceId !== services[0].id ||
          packRecord.usedSessions >= packRecord.totalSessions ||
          (packRecord.expiresAt && packRecord.expiresAt <= new Date())
        ) {
          throw Object.assign(new Error('El pack seleccionado no tiene sesiones disponibles.'), { statusCode: 400 })
        }

        await tx.clientPack.update({
          where: { id: packRecord.id },
          data: { usedSessions: { increment: 1 } },
        })
        usedPackId = packRecord.id
        depositRequired = 0
        initialStatus = 'confirmado'
        paymentStatus = 'cubierto_pack'
      } else if (data.paymentChoice === 'studio' && depositRequired > 0) {
        throw Object.assign(new Error('El estudio requiere seña online para confirmar el turno.'), { statusCode: 400 })
      } else if (data.paymentChoice === 'full') {
        depositRequired = totalAmount
        initialStatus = 'pendiente_pago'
      }

      const booking = await tx.booking.create({
        data: {
          code: generateCode('ORL'),
          date: data.date,
          startTime: data.startTime,
          duration: totalDuration,
          staffId: assignedStaffId,
          clientId: client.id,
          status: initialStatus,
          source: 'web',
          notes: data.notes,
          totalAmount,
          depositRequired,
          paymentStatus,
          clientPackId: usedPackId,
          items: {
            create: services.map((s) => ({
              serviceId: s.id,
              serviceName: s.name,
              unitPrice: s.price,
              duration: s.duration,
            })),
          },
        },
        include: {
          staff: true,
          client: true,
          items: true,
        },
      })

      return booking
    })

    return res.status(201).json({ booking: created })
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message })
    }
    return next(err)
  }
})

router.post('/orders', async (req, res, next) => {
  try {
    const parsed = createOrderSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message })
    }
    const data = parsed.data
    const cleanPhone = normalizePhone(data.clientPhone)
    if (cleanPhone.length < 6) {
      return res.status(400).json({ error: 'Teléfono inválido.' })
    }
    if (data.deliveryType === 'DELIVERY' && data.shippingAddress.length < 5) {
      return res.status(400).json({ error: 'Ingresá la dirección de envío.' })
    }

    const order = await prisma.$transaction(async (tx) => {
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
          ...(data.clientEmail ? { email: data.clientEmail } : {}),
        },
      })

      const orderItemsData = []
      let totalAmount = 0

      for (const item of data.items) {
        if (item.kind === 'product') {
          const product = await tx.product.findUnique({ where: { id: item.id } })
          if (!product || !product.active) {
            throw Object.assign(new Error('Uno de los productos ya no está disponible.'), { statusCode: 400 })
          }
          if (product.stock < item.quantity) {
            throw Object.assign(
              new Error(`Stock insuficiente para "${product.name}" (disponible: ${product.stock}).`),
              { statusCode: 409 }
            )
          }
          totalAmount += product.price * item.quantity
          orderItemsData.push({
            productId: product.id,
            title: product.name,
            quantity: item.quantity,
            unitPrice: product.price,
          })
        } else {
          const pack = await tx.servicePack.findUnique({ where: { id: item.id } })
          if (!pack || !pack.active) {
            throw Object.assign(new Error('Uno de los packs ya no está disponible.'), { statusCode: 400 })
          }
          totalAmount += pack.price * item.quantity
          orderItemsData.push({
            packId: pack.id,
            title: pack.name,
            quantity: item.quantity,
            unitPrice: pack.price,
          })
        }
      }

      return tx.order.create({
        data: {
          code: generateCode('PED'),
          clientId: client.id,
          deliveryType: data.deliveryType,
          shippingAddress: data.shippingAddress,
          notes: data.notes,
          totalAmount,
          status: 'pendiente_pago',
          items: { create: orderItemsData },
        },
        include: { items: true, client: true },
      })
    })

    return res.status(201).json({ order })
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message })
    }
    return next(err)
  }
})

router.get('/bookings/lookup', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim()
    if (!q) return res.json({ bookings: [] })

    const digits = normalizePhone(q)
    const upperCode = q.toUpperCase()

    const whereClause =
      upperCode.startsWith('ORL-') || upperCode.startsWith('LUM-')
        ? { code: upperCode }
        : digits.length >= 6
        ? { client: { phone: digits } }
        : null

    if (!whereClause) {
      return res.status(400).json({
        error: 'Ingresá tu código de reserva (ej. ORL-...) o tu teléfono completo.',
      })
    }

    const bookings = await prisma.booking.findMany({
      where: whereClause,
      include: {
        staff: { select: { id: true, name: true, roleTitle: true } },
        items: true,
        client: { select: { name: true, rawPhone: true } },
      },
      orderBy: [{ date: 'desc' }, { startTime: 'desc' }],
    })

    return res.json({ bookings })
  } catch (err) {
    return next(err)
  }
})

router.patch('/bookings/:code/reschedule', async (req, res, next) => {
  try {
    const code = String(req.params.code || '').toUpperCase()
    const bodySchema = z.object({
      phone: z.string().min(6),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      startTime: z.string().regex(/^\d{2}:\d{2}$/),
    })
    const parsed = bodySchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: 'Datos de reprogramación inválidos.' })
    }

    const updated = await prisma.$transaction(async (tx) => {
      const [settings, booking] = await Promise.all([
        tx.businessSettings.findUnique({ where: { id: 1 } }),
        tx.booking.findUnique({
          where: { code },
          include: { client: true, staff: true },
        }),
      ])

      if (!booking) {
        throw Object.assign(new Error('Turno no encontrado.'), { statusCode: 404 })
      }
      if (booking.client.phone !== normalizePhone(parsed.data.phone)) {
        throw Object.assign(new Error('El teléfono no coincide con la reserva.'), { statusCode: 403 })
      }
      if (['cancelado', 'completado', 'ausente'].includes(booking.status)) {
        throw Object.assign(new Error('Este turno ya no puede reprogramarse.'), { statusCode: 400 })
      }

      const limitHours = settings?.cancelHoursLimit ?? 12
      if (hoursUntilAppointment(booking.date, booking.startTime) < limitHours) {
        throw Object.assign(
          new Error(`Las reprogramaciones online deben hacerse al menos ${limitHours} hs antes.`),
          { statusCode: 400 }
        )
      }

      const [staffList, dayBookings, dayBlocks] = await Promise.all([
        tx.staffProfile.findMany({ where: { id: booking.staffId, active: true } }),
        tx.booking.findMany({
          where: { date: parsed.data.date, status: { notIn: ['cancelado', 'ausente'] } },
        }),
        tx.staffBlock.findMany({ where: { date: parsed.data.date } }),
      ])

      const conflict = findSlotConflict({
        date: parsed.data.date,
        startTime: parsed.data.startTime,
        duration: booking.duration,
        staffId: booking.staffId,
        staffList,
        bookings: dayBookings,
        blocks: dayBlocks,
        excludeBookingId: booking.id,
      })

      if (conflict) {
        throw Object.assign(new Error(conflict), { statusCode: 409 })
      }

      return tx.booking.update({
        where: { id: booking.id },
        data: {
          date: parsed.data.date,
          startTime: parsed.data.startTime,
        },
        include: {
          staff: { select: { id: true, name: true, roleTitle: true } },
          items: true,
          client: { select: { name: true, rawPhone: true } },
        },
      })
    })

    return res.json({ booking: updated })
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message })
    return next(err)
  }
})

router.post('/bookings/:code/cancel', async (req, res, next) => {
  try {
    const code = String(req.params.code || '').toUpperCase()
    const phone = normalizePhone(req.body?.phone)

    const result = await prisma.$transaction(async (tx) => {
      const [settings, booking] = await Promise.all([
        tx.businessSettings.findUnique({ where: { id: 1 } }),
        tx.booking.findUnique({
          where: { code },
          include: { client: true },
        }),
      ])

      if (!booking) throw Object.assign(new Error('Turno no encontrado.'), { statusCode: 404 })
      if (booking.client.phone !== phone) {
        throw Object.assign(new Error('El teléfono no coincide con la reserva.'), { statusCode: 403 })
      }
      if (['cancelado', 'completado'].includes(booking.status)) {
        throw Object.assign(new Error('Este turno no puede cancelarse.'), { statusCode: 400 })
      }

      const limitHours = settings?.cancelHoursLimit ?? 12
      if (hoursUntilAppointment(booking.date, booking.startTime) < limitHours) {
        throw Object.assign(
          new Error(`Cancelaciones online permitidas hasta ${limitHours} hs antes del turno.`),
          { statusCode: 400 }
        )
      }

      if (booking.clientPackId) {
        await tx.clientPack.update({
          where: { id: booking.clientPackId },
          data: { usedSessions: { decrement: 1 } },
        })
      }

      return tx.booking.update({
        where: { id: booking.id },
        data: { status: 'cancelado' },
      })
    })

    return res.json({ booking: result })
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message })
    return next(err)
  }
})

export default router
