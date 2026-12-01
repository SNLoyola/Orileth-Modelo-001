import crypto from 'node:crypto'
import { prisma } from '../lib/prisma.js'
import { safeEqualHex } from '../lib/utils.js'

function getSigningSecret() {
  return (
    process.env.JWT_SECRET ||
    'dev-only-fallback-secret-change-in-env-123456'
  )
}

export function signDemoCheckoutToken(payload) {
  const data = `${payload.paymentId}:${payload.targetType}:${payload.targetId}:${payload.amount}`
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(data)
    .digest('hex')
}

export function verifyDemoCheckoutToken(payload, token) {
  const expected = signDemoCheckoutToken(payload)
  return safeEqualHex(expected, String(token || ''))
}

export function verifyMercadoPagoSignature({ signatureHeader, requestId, dataId }) {
  const secret = process.env.MP_WEBHOOK_SECRET
  if (!secret) return true // Optional in local dev; enforced whenever MP_WEBHOOK_SECRET is set
  if (!signatureHeader || !requestId || !dataId) return false

  const parts = Object.fromEntries(
    String(signatureHeader)
      .split(',')
      .map((chunk) => chunk.trim().split('='))
      .filter((pair) => pair.length === 2)
  )

  if (!parts.ts || !parts.v1) return false

  const manifest = `id:${dataId};request-id:${requestId};ts:${parts.ts};`
  const computed = crypto
    .createHmac('sha256', secret)
    .update(manifest)
    .digest('hex')

  return safeEqualHex(computed, parts.v1)
}

export async function applyApprovedPayment({
  externalId,
  idempotencyKey,
  provider,
  targetType,
  targetId,
  amount,
  rawMetadata,
}) {
  return prisma.$transaction(async (tx) => {
    if (externalId) {
      const existing = await tx.payment.findUnique({
        where: { externalId: String(externalId) },
      })
      if (existing && existing.status === 'approved') {
        return { alreadyProcessed: true, payment: existing }
      }
    }

    if (targetType === 'booking') {
      const booking = await tx.booking.findUnique({
        where: { id: targetId },
      })
      if (!booking) throw new Error('Reserva no encontrada para acreditar pago')

      const nextPaidOnline = booking.paidOnline + amount
      const totalPaid = nextPaidOnline + booking.paidInStudio
      const nextPaymentStatus =
        totalPaid >= booking.totalAmount
          ? 'pagado'
          : totalPaid >= booking.depositRequired && booking.depositRequired > 0
          ? 'sena_abonada'
          : 'pendiente'

      const nextBookingStatus =
        booking.status === 'pendiente_pago' ? 'confirmado' : booking.status

      await tx.booking.update({
        where: { id: booking.id },
        data: {
          paidOnline: nextPaidOnline,
          paymentStatus: nextPaymentStatus,
          status: nextBookingStatus,
        },
      })

      const payment = await tx.payment.upsert({
        where: idempotencyKey
          ? { idempotencyKey }
          : { externalId: String(externalId) },
        create: {
          provider,
          externalId: externalId ? String(externalId) : null,
          idempotencyKey: idempotencyKey || null,
          bookingId: booking.id,
          amount,
          currency: 'ARS',
          status: 'approved',
          rawMetadata: rawMetadata || {},
        },
        update: {
          externalId: externalId ? String(externalId) : undefined,
          status: 'approved',
          rawMetadata: rawMetadata || {},
        },
      })

      return { alreadyProcessed: false, payment, targetType, targetId }
    }

    if (targetType === 'order') {
      const order = await tx.order.findUnique({
        where: { id: targetId },
        include: { items: true },
      })
      if (!order) throw new Error('Orden no encontrada para acreditar pago')
      if (order.status === 'pagado' || order.status === 'entregado') {
        return { alreadyProcessed: true, order }
      }

      // Atomic stock decrement & pack provisioning
      for (const item of order.items) {
        if (item.productId) {
          const updated = await tx.product.updateMany({
            where: {
              id: item.productId,
              stock: { gte: item.quantity },
            },
            data: {
              stock: { decrement: item.quantity },
            },
          })
          if (updated.count === 0) {
            throw new Error(`Stock insuficiente para "${item.title}"`)
          }
        }

        if (item.packId) {
          const pack = await tx.servicePack.findUnique({
            where: { id: item.packId },
          })
          if (pack) {
            for (let i = 0; i < item.quantity; i++) {
              const expiresAt = new Date()
              expiresAt.setDate(expiresAt.getDate() + pack.validityDays)
              await tx.clientPack.create({
                data: {
                  clientId: order.clientId,
                  packId: pack.id,
                  totalSessions: pack.sessionsCount,
                  usedSessions: 0,
                  expiresAt,
                  paymentStatus: 'pagado',
                  orderId: order.id,
                },
              })
            }
          }
        }
      }

      await tx.order.update({
        where: { id: order.id },
        data: { status: 'pagado' },
      })

      const payment = await tx.payment.upsert({
        where: idempotencyKey
          ? { idempotencyKey }
          : { externalId: String(externalId) },
        create: {
          provider,
          externalId: externalId ? String(externalId) : null,
          idempotencyKey: idempotencyKey || null,
          orderId: order.id,
          amount,
          currency: 'ARS',
          status: 'approved',
          rawMetadata: rawMetadata || {},
        },
        update: {
          externalId: externalId ? String(externalId) : undefined,
          status: 'approved',
          rawMetadata: rawMetadata || {},
        },
      })

      return { alreadyProcessed: false, payment, targetType, targetId }
    }

    throw new Error('Tipo de referencia de pago inválido')
  })
}

export async function createCheckoutPreference({
  targetType,
  targetId,
  amount,
  title,
  payerEmail,
  code,
}) {
  const mpToken = process.env.MP_ACCESS_TOKEN
  const publicBase = (process.env.PUBLIC_BASE_URL || 'http://localhost:5173').replace(/\/$/, '')
  const idempotencyKey = `chk-${targetType}-${targetId}-${Date.now()}`

  // Live Mercado Pago Checkout Pro when token is provided
  if (mpToken) {
    const externalReference = `${targetType}:${targetId}`
    const body = {
      items: [
        {
          id: targetId,
          title,
          quantity: 1,
          currency_id: 'ARS',
          unit_price: Number(amount),
        },
      ],
      payer: payerEmail ? { email: payerEmail } : undefined,
      external_reference: externalReference,
      back_urls: {
        success: `${publicBase}/?payment=success&type=${targetType}&code=${encodeURIComponent(code)}`,
        pending: `${publicBase}/?payment=pending&type=${targetType}&code=${encodeURIComponent(code)}`,
        failure: `${publicBase}/?payment=failure&type=${targetType}&code=${encodeURIComponent(code)}`,
      },
      auto_return: 'approved',
      statement_descriptor: 'ORILETH ESTETICA',
    }

    const resp = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${mpToken}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(body),
    })

    if (!resp.ok) {
      const errText = await resp.text()
      throw new Error(`Error Mercado Pago (${resp.status}): ${errText}`)
    }

    const pref = await resp.json()
    await prisma.payment.create({
      data: {
        provider: 'mercadopago',
        idempotencyKey,
        bookingId: targetType === 'booking' ? targetId : null,
        orderId: targetType === 'order' ? targetId : null,
        amount,
        currency: 'ARS',
        status: 'pending',
        rawMetadata: { preferenceId: pref.id },
      },
    })

    return {
      mode: 'mercadopago',
      checkoutUrl: pref.init_point || pref.sandbox_init_point,
      preferenceId: pref.id,
    }
  }

  // Controlled Sandbox Mode (only when MP_DEMO_MODE=true)
  if (process.env.MP_DEMO_MODE !== 'true') {
    throw new Error('Pasarela de pago no configurada en el servidor.')
  }

  const payment = await prisma.payment.create({
    data: {
      provider: 'sandbox',
      idempotencyKey,
      bookingId: targetType === 'booking' ? targetId : null,
      orderId: targetType === 'order' ? targetId : null,
      amount,
      currency: 'ARS',
      status: 'pending',
      rawMetadata: { title, code },
    },
  })

  const demoToken = signDemoCheckoutToken({
    paymentId: payment.id,
    targetType,
    targetId,
    amount,
  })

  return {
    mode: 'sandbox',
    paymentId: payment.id,
    demoToken,
    amount,
    title,
    code,
    targetType,
    targetId,
  }
}
