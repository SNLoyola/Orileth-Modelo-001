import { test } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { computeAvailableSlots, findSlotConflict } from '../src/services/availability.js'
import {
  signDemoCheckoutToken,
  verifyDemoCheckoutToken,
  verifyMercadoPagoSignature,
} from '../src/services/mercadopago.js'
import {
  ROLE_DEFAULT_PERMISSIONS,
  hasPermission,
  resolveEffectivePermissions,
} from '../src/lib/permissions.js'

const sampleStaff = [
  {
    id: 'stf-1',
    name: 'Valentina Rossi',
    active: true,
    workDays: [0, 1, 2, 3, 4, 5, 6],
    startHour: '09:00',
    endHour: '18:00',
    breakStart: '13:00',
    breakEnd: '14:00',
  },
]

test('findSlotConflict detecta bloqueos puntuales y feriados generales', () => {
  const blocks = [
    { staffId: null, date: '2099-05-10', allDay: true, reason: 'Feriado nacional' },
    { staffId: 'stf-1', date: '2099-05-11', allDay: false, startTime: '10:00', endTime: '12:00', reason: 'Capacitación' },
  ]

  const holidayErr = findSlotConflict({
    date: '2099-05-10',
    startTime: '10:00',
    duration: 60,
    staffId: 'stf-1',
    staffList: sampleStaff,
    bookings: [],
    blocks,
  })
  assert.match(holidayErr, /Feriado nacional/)

  const partialErr = findSlotConflict({
    date: '2099-05-11',
    startTime: '11:30',
    duration: 45,
    staffId: 'stf-1',
    staffList: sampleStaff,
    bookings: [],
    blocks,
  })
  assert.match(partialErr, /Capacitación/)

  const freeOk = findSlotConflict({
    date: '2099-05-11',
    startTime: '14:00',
    duration: 60,
    staffId: 'stf-1',
    staffList: sampleStaff,
    bookings: [],
    blocks,
  })
  assert.equal(freeOk, null)
})

test('computeAvailableSlots excluye horarios superpuestos y descansos', () => {
  const bookings = [
    { id: 'b1', date: '2099-05-12', startTime: '10:00', duration: 60, staffId: 'stf-1', status: 'confirmado' },
  ]
  const slots = computeAvailableSlots({
    date: '2099-05-12',
    totalDuration: 60,
    staffId: 'stf-1',
    eligibleStaff: sampleStaff,
    bookings,
    blocks: [],
    stepMinutes: 60,
  })
  const times = slots.map((s) => s.time)
  assert.ok(times.includes('09:00'))
  assert.ok(!times.includes('10:00'))
  assert.ok(times.includes('11:00'))
  assert.ok(!times.includes('13:00')) // descanso
  assert.ok(times.includes('14:00'))
})

test('computeAvailableSlots usa bloques de 30 min respetando inicio en intervalos de 15 min', () => {
  const quarterStartStaff = [
    {
      ...sampleStaff[0],
      startHour: '09:15',
      endHour: '12:15',
      breakStart: null,
      breakEnd: null,
    },
  ]
  const slots = computeAvailableSlots({
    date: '2099-05-12',
    totalDuration: 30,
    staffId: 'stf-1',
    eligibleStaff: quarterStartStaff,
    bookings: [],
    blocks: [],
  })
  assert.deepEqual(
    slots.map((s) => s.time),
    ['09:15', '09:45', '10:15', '10:45', '11:15', '11:45']
  )
})

test('signDemoCheckoutToken y verifyDemoCheckoutToken detectan alteración de monto', () => {
  const payload = {
    paymentId: 'pay-123',
    targetType: 'booking',
    targetId: 'bk-999',
    amount: 11400,
  }
  const token = signDemoCheckoutToken(payload)
  assert.equal(verifyDemoCheckoutToken(payload, token), true)
  assert.equal(verifyDemoCheckoutToken({ ...payload, amount: 1 }, token), false)
  assert.equal(verifyDemoCheckoutToken(payload, 'invalid-token'), false)
})

test('verifyMercadoPagoSignature valida firma HMAC x-signature correctamente', () => {
  process.env.MP_WEBHOOK_SECRET = 'super-secret-mp-key'
  const ts = '1700000000'
  const requestId = 'req-abc-123'
  const dataId = '99887766'
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`
  const v1 = crypto.createHmac('sha256', process.env.MP_WEBHOOK_SECRET).update(manifest).digest('hex')

  assert.equal(
    verifyMercadoPagoSignature({
      signatureHeader: `ts=${ts},v1=${v1}`,
      requestId,
      dataId,
    }),
    true
  )

  assert.equal(
    verifyMercadoPagoSignature({
      signatureHeader: `ts=${ts},v1=${v1}`,
      requestId,
      dataId: '11111111',
    }),
    false
  )
})

test('resolveEffectivePermissions y hasPermission soportan roles base y permisos personalizados', () => {
  const specialistDefault = { role: 'SPECIALIST', permissions: [] }
  assert.deepEqual(
    resolveEffectivePermissions(specialistDefault),
    ROLE_DEFAULT_PERMISSIONS.SPECIALIST
  )
  assert.equal(hasPermission(specialistDefault, 'agenda.own'), true)
  assert.equal(hasPermission(specialistDefault, 'cashflow.view'), false)

  const specialistWithCash = {
    role: 'SPECIALIST',
    permissions: ['agenda.own', 'cashflow.view'],
  }
  assert.equal(hasPermission(specialistWithCash, 'cashflow.view'), true)
  assert.equal(hasPermission(specialistWithCash, 'users.manage'), false)

  const owner = { role: 'OWNER', permissions: ['brand.edit'] }
  assert.equal(hasPermission(owner, 'users.manage'), true)
  assert.equal(hasPermission(owner, 'brand.edit'), true)
})
