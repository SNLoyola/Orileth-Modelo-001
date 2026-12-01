import express from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import {
  applyApprovedPayment,
  createCheckoutPreference,
  verifyDemoCheckoutToken,
  verifyMercadoPagoSignature,
} from '../services/mercadopago.js'

const router = express.Router()

const createCheckoutSchema = z.object({
  targetType: z.enum(['booking', 'order']),
  targetId: z.string().min(1),
  paymentMode: z.enum(['deposit', 'full']).optional().default('deposit'),
})

const demoConfirmSchema = z.object({
  paymentId: z.string().min(1),
  demoToken: z.string().min(1),
  outcome: z.enum(['approved', 'rejected']).default('approved'),
})

// Creates a payment checkout purely from DB prices (never trusting client amounts)
router.post('/checkout', async (req, res, next) => {
  try {
    const parsed = createCheckoutSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: 'Solicitud de cobro inválida.' })
    }

    const { targetType, targetId, paymentMode } = parsed.data
    const settings = await prisma.businessSettings.findUnique({ where: { id: 1 } })
    const studioName = settings?.studioName || 'Orileth - Modelo 01'

    if (targetType === 'booking') {
      const booking = await prisma.booking.findUnique({
        where: { id: targetId },
        include: { client: true, items: true },
      })
      if (!booking) return res.status(404).json({ error: 'Turno no encontrado.' })
      if (booking.status === 'cancelado') {
        return res.status(400).json({ error: 'No se puede abonar un turno cancelado.' })
      }

      const alreadyPaid = booking.paidOnline + booking.paidInStudio
      const remainingTotal = Math.max(0, booking.totalAmount - alreadyPaid)
      const remainingDeposit = Math.max(0, booking.depositRequired - alreadyPaid)

      const payableAmount =
        paymentMode === 'full'
          ? remainingTotal
          : remainingDeposit > 0
          ? remainingDeposit
          : remainingTotal

      if (payableAmount <= 0) {
        return res.status(400).json({ error: 'Este turno no tiene saldo pendiente.' })
      }

      const title =
        payableAmount < booking.totalAmount
          ? `${studioName} · Seña turno ${booking.code}`
          : `${studioName} · Turno ${booking.code}`

      const checkout = await createCheckoutPreference({
        targetType: 'booking',
        targetId: booking.id,
        amount: payableAmount,
        title,
        payerEmail: booking.client?.email || undefined,
        code: booking.code,
      })

      return res.json(checkout)
    }

    const order = await prisma.order.findUnique({
      where: { id: targetId },
      include: { client: true, items: true },
    })
    if (!order) return res.status(404).json({ error: 'Orden no encontrada.' })
    if (order.status !== 'pendiente_pago') {
      return res.status(400).json({ error: 'Esta orden ya fue procesada.' })
    }

    const checkout = await createCheckoutPreference({
      targetType: 'order',
      targetId: order.id,
      amount: order.totalAmount,
      title: `${studioName} · Compra ${order.code}`,
      payerEmail: order.client?.email || undefined,
      code: order.code,
    })

    return res.json(checkout)
  } catch (err) {
    return next(err)
  }
})

// Controlled sandbox confirmation (strictly blocked in live MP mode or when MP_DEMO_MODE !== 'true')
router.post('/demo-confirm', async (req, res, next) => {
  try {
    if (process.env.MP_ACCESS_TOKEN || process.env.MP_DEMO_MODE !== 'true') {
      return res.status(403).json({
        error: 'La confirmación sandbox no está habilitada con pasarela real activa.',
      })
    }

    const parsed = demoConfirmSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: 'Datos de confirmación inválidos.' })
    }

    const payment = await prisma.payment.findUnique({
      where: { id: parsed.data.paymentId },
    })
    if (!payment || payment.provider !== 'sandbox') {
      return res.status(404).json({ error: 'Pago sandbox no encontrado.' })
    }

    const targetType = payment.bookingId ? 'booking' : 'order'
    const targetId = payment.bookingId || payment.orderId

    const validToken = verifyDemoCheckoutToken(
      {
        paymentId: payment.id,
        targetType,
        targetId,
        amount: payment.amount,
      },
      parsed.data.demoToken
    )
    if (!validToken) {
      return res.status(403).json({ error: 'Firma de pago sandbox inválida.' })
    }

    if (parsed.data.outcome === 'rejected') {
      await prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'rejected' },
      })
      return res.json({ status: 'rejected', targetType, targetId })
    }

    const result = await applyApprovedPayment({
      externalId: `sandbox-${payment.id}`,
      idempotencyKey: payment.idempotencyKey,
      provider: 'sandbox',
      targetType,
      targetId,
      amount: payment.amount,
      rawMetadata: { mode: 'sandbox', confirmedAt: new Date().toISOString() },
    })

    return res.json({
      status: 'approved',
      alreadyProcessed: result.alreadyProcessed,
      targetType,
      targetId,
    })
  } catch (err) {
    return next(err)
  }
})

// Official Mercado Pago webhook with signature & API verification + idempotency
router.post('/webhook', async (req, res) => {
  try {
    const mpToken = process.env.MP_ACCESS_TOKEN
    if (!mpToken) {
      return res.status(200).json({ ignored: true })
    }

    const dataId = req.body?.data?.id || req.query['data.id']
    const topic = req.body?.type || req.query.topic

    if (topic !== 'payment' || !dataId) {
      return res.status(200).json({ received: true })
    }

    const sigOk = verifyMercadoPagoSignature({
      signatureHeader: req.headers['x-signature'],
      requestId: req.headers['x-request-id'],
      dataId: String(dataId),
    })

    if (!sigOk) {
      return res.status(401).json({ error: 'Firma webhook inválida.' })
    }

    const mpResp = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`, {
      headers: { Authorization: `Bearer ${mpToken}` },
    })
    if (!mpResp.ok) {
      return res.status(502).json({ error: 'No se pudo verificar el pago con Mercado Pago.' })
    }

    const mpPayment = await mpResp.json()
    if (mpPayment.status !== 'approved') {
      return res.status(200).json({ status: mpPayment.status })
    }

    if (mpPayment.currency_id !== 'ARS') {
      return res.status(400).json({ error: 'Moneda inesperada.' })
    }

    const [targetType, targetId] = String(mpPayment.external_reference || '').split(':')
    if (!targetType || !targetId || !['booking', 'order'].includes(targetType)) {
      return res.status(400).json({ error: 'Referencia externa inválida.' })
    }

    const paidAmount = Math.round(Number(mpPayment.transaction_amount))
    if (!Number.isFinite(paidAmount) || paidAmount <= 0) {
      return res.status(400).json({ error: 'Monto inválido.' })
    }

    // Verify paid amount covers expected obligation before crediting
    if (targetType === 'booking') {
      const booking = await prisma.booking.findUnique({ where: { id: targetId } })
      if (!booking) return res.status(404).json({ error: 'Turno no encontrado.' })
      const minRequired = booking.depositRequired > 0 ? booking.depositRequired : booking.totalAmount
      if (paidAmount < minRequired) {
        return res.status(400).json({ error: 'Monto insuficiente para confirmar reserva.' })
      }
    } else {
      const order = await prisma.order.findUnique({ where: { id: targetId } })
      if (!order) return res.status(404).json({ error: 'Orden no encontrada.' })
      if (paidAmount < order.totalAmount) {
        return res.status(400).json({ error: 'Monto insuficiente para la orden.' })
      }
    }

    await applyApprovedPayment({
      externalId: String(mpPayment.id),
      provider: 'mercadopago',
      targetType,
      targetId,
      amount: paidAmount,
      rawMetadata: {
        mpStatus: mpPayment.status,
        paymentMethodId: mpPayment.payment_method_id,
        dateApproved: mpPayment.date_approved,
      },
    })

    return res.status(200).json({ ok: true })
  } catch (err) {
    console.error('Webhook error:', err)
    return res.status(500).json({ error: 'Error procesando webhook.' })
  }
})

export default router
