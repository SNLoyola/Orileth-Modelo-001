import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'
import { normalizePhone, toISODateLocal } from '../src/lib/utils.js'
import { ROLE_DEFAULT_PERMISSIONS } from '../src/lib/permissions.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootEnvPath = path.resolve(__dirname, '../../.env')
if (fs.existsSync(rootEnvPath)) dotenv.config({ path: rootEnvPath })

const prisma = new PrismaClient()

async function main() {
  console.log('Inicializando datos base de Orileth - Modelo 01...')

  await prisma.businessSettings.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      studioName: 'Orileth - Modelo 01',
      tagline: 'Estética Femenina & Bienestar',
      logoUrl: '',
      themePreset: 'blush',
      address: 'Palermo Soho · Honduras 4820',
      whatsappPhone: '5491154328890',
      instagramHandle: '@orileth.estetica',
      defaultDepositPercent: 30,
      cancelHoursLimit: 12,
      demoModeEnabled: true,
    },
    update: {},
  })

  await prisma.businessSettings.updateMany({
    where: { id: 1, studioName: 'Orliteh - Modelo 01' },
    data: {
      studioName: 'Orileth - Modelo 01',
      instagramHandle: '@orileth.estetica',
    },
  })

  await prisma.user.deleteMany({
    where: { email: { endsWith: '@orliteh.com' } },
  })

  // Specialists
  const staffDefs = [
    {
      id: 'stf-valentina',
      name: 'Valentina Rossi',
      roleTitle: 'Cosmiatra & Especialista Facial',
      bio: 'Más de 8 años en cosmiatría clínica, dermaplaning y diseño de mirada.',
      initials: 'VR',
      colorBadge: 'bg-blush-200 text-blush-700',
      categories: ['facial', 'cejas'],
      workDays: [2, 3, 4, 5, 6],
      startHour: '09:00',
      endHour: '18:00',
      breakStart: '13:00',
      breakEnd: '14:00',
    },
    {
      id: 'stf-camila',
      name: 'Camila Méndez',
      roleTitle: 'Especialista Láser & Corporal',
      bio: 'Certificada en tecnología Soprano Ice y estética corporal no invasiva.',
      initials: 'CM',
      colorBadge: 'bg-amber-100 text-amber-800',
      categories: ['laser', 'corporal'],
      workDays: [1, 2, 3, 4, 5],
      startHour: '10:00',
      endHour: '19:00',
      breakStart: '13:30',
      breakEnd: '14:30',
    },
    {
      id: 'stf-sofia',
      name: 'Sofía Herrera',
      roleTitle: 'Nail Artist & Lashista',
      bio: 'Manicuría rusa, kapping gel, soft gel y lifting de pestañas con acabado natural.',
      initials: 'SH',
      colorBadge: 'bg-purple-100 text-purple-800',
      categories: ['unas', 'cejas'],
      workDays: [2, 3, 4, 5, 6],
      startHour: '09:30',
      endHour: '18:30',
      breakStart: '13:00',
      breakEnd: '13:45',
    },
    {
      id: 'stf-lucia',
      name: 'Lucía Peralta',
      roleTitle: 'Esteticista Integral',
      bio: 'Atención integral en tratamientos faciales, drenaje linfático y depilación láser.',
      initials: 'LP',
      colorBadge: 'bg-emerald-100 text-emerald-800',
      categories: ['facial', 'corporal', 'laser'],
      workDays: [0, 1, 2, 3, 4, 5, 6],
      startHour: '09:00',
      endHour: '18:00',
      breakStart: '13:00',
      breakEnd: '14:00',
    },
  ]

  for (const s of staffDefs) {
    await prisma.staffProfile.upsert({
      where: { id: s.id },
      create: s,
      update: {},
    })
  }

  // Users (hashed passwords with bcrypt salt rounds 12)
  const demoPassHash = await bcrypt.hash('Orileth2026!', 12)
  const users = [
    {
      email: 'duena@orileth.com',
      name: 'Carolina (Dueña)',
      passwordHash: demoPassHash,
      role: 'OWNER',
      permissions: ROLE_DEFAULT_PERMISSIONS.OWNER,
      staffProfileId: null,
    },
    {
      email: 'recepcion@orileth.com',
      name: 'Micaela (Recepción)',
      passwordHash: demoPassHash,
      role: 'RECEPTION',
      permissions: ROLE_DEFAULT_PERMISSIONS.RECEPTION,
      staffProfileId: null,
    },
    {
      email: 'valentina@orileth.com',
      name: 'Valentina Rossi',
      passwordHash: demoPassHash,
      role: 'SPECIALIST',
      permissions: ROLE_DEFAULT_PERMISSIONS.SPECIALIST,
      staffProfileId: 'stf-valentina',
    },
  ]

  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      create: u,
      update: {
        permissions: u.permissions,
      },
    })
  }

  // Services
  const servicesDefs = [
    {
      id: 'srv-facial-limpieza',
      name: 'Limpieza Facial Profunda + Hidratación',
      category: 'facial',
      duration: 60,
      price: 38000,
      description: 'Higiene profunda con punta de diamante, extracción suave, alta frecuencia y máscara de ácido hialurónico.',
      prepNote: 'Asistir sin maquillaje en lo posible.',
      popular: true,
    },
    {
      id: 'srv-facial-dermaplaning',
      name: 'Dermaplaning + Velo de Colágeno',
      category: 'facial',
      duration: 45,
      price: 42000,
      description: 'Exfoliación física controlada para retirar células muertas y vello facial, logrando efecto piel de porcelana.',
      prepNote: 'Suspender retinoides 72 hs antes.',
      popular: true,
    },
    {
      id: 'srv-facial-peeling',
      name: 'Peeling Enzimático Renovador',
      category: 'facial',
      duration: 45,
      price: 36000,
      description: 'Renovación celular luminosa apta todo el año, ideal para emparejar tono y textura.',
      prepNote: 'Usar protector solar FPS 50+ posterior al turno.',
      popular: false,
    },
    {
      id: 'srv-laser-pierna',
      name: 'Depilación Láser · Pierna Entera + Cavado',
      category: 'laser',
      duration: 45,
      price: 48000,
      description: 'Tecnología Soprano Ice indolora con cabezal frío para una reducción progresiva y segura.',
      prepNote: 'Rasurar la zona 24 hs antes (no usar cera ni pinza).',
      popular: true,
    },
    {
      id: 'srv-laser-axilas',
      name: 'Depilación Láser · Axilas + Bozo',
      category: 'laser',
      duration: 30,
      price: 22000,
      description: 'Sesión rápida de alta efectividad con gel neutro refrigerante.',
      prepNote: 'Asistir con piel limpia, sin desodorante ni cremas.',
      popular: false,
    },
    {
      id: 'srv-unas-semi',
      name: 'Manicuría Semipermanente + Kapping',
      category: 'unas',
      duration: 60,
      price: 26000,
      description: 'Limpieza de cutículas estilo ruso, nivelación protectora en kapping y esmaltado semipermanente.',
      prepNote: 'Si traés retirado de otro salón, agregá nota en la reserva.',
      popular: true,
    },
    {
      id: 'srv-unas-softgel',
      name: 'Esculpidas en Soft Gel + Nail Art Minimal',
      category: 'unas',
      duration: 90,
      price: 39000,
      description: 'Extensión liviana y natural en tips Soft Gel con diseño minimalista a elección.',
      prepNote: 'Consultá por tonos perlados y french en recepción.',
      popular: false,
    },
    {
      id: 'srv-cejas-lifting',
      name: 'Lifting de Pestañas + Tinte & Keratina',
      category: 'cejas',
      duration: 60,
      price: 28000,
      description: 'Curvatura natural desde la raíz, nutrición con keratina y tinte negro intenso.',
      prepNote: 'Venir sin máscara de pestañas ni lentes de contacto.',
      popular: true,
    },
    {
      id: 'srv-cejas-laminado',
      name: 'Laminado & Perfilado de Cejas',
      category: 'cejas',
      duration: 45,
      price: 24000,
      description: 'Diseño personalizado según visagismo, laminado nutritivo y definición con pinza.',
      prepNote: 'No depilar las cejas los 15 días previos.',
      popular: false,
    },
    {
      id: 'srv-corp-drenaje',
      name: 'Drenaje Linfático Manual',
      category: 'corporal',
      duration: 60,
      price: 35000,
      description: 'Masaje rítmico suave orientado a desinflamar, mejorar la circulación y aliviar piernas cansadas.',
      prepNote: 'Hidratarse bien antes y después de la sesión.',
      popular: false,
    },
    {
      id: 'srv-corp-masaje',
      name: 'Masaje Descontracturante & Piedras Calientes',
      category: 'corporal',
      duration: 60,
      price: 36000,
      description: 'Terapia corporal relajante con aceites esenciales de lavanda y piedras basálticas tibias.',
      prepNote: 'Avisar si estás embarazada o tenés zonas sensibles.',
      popular: false,
    },
    {
      id: 'srv-corp-radio',
      name: 'Radiofrecuencia Corporal Reafirmante',
      category: 'corporal',
      duration: 45,
      price: 40000,
      description: 'Estimulación térmica profunda de colágeno y elastina en abdomen, glúteos o brazos.',
      prepNote: 'Traer ropa cómoda para cambiarse en gabinete.',
      popular: false,
    },
  ]

  for (const srv of servicesDefs) {
    await prisma.service.upsert({
      where: { id: srv.id },
      create: srv,
      update: {},
    })
  }

  // Service Packs
  const packsDefs = [
    {
      id: 'pack-laser-6',
      name: 'Pack 6 Sesiones Láser · Axilas + Bozo',
      description: 'Ahorrá 20% comprando el tratamiento completo de 6 sesiones.',
      serviceId: 'srv-laser-axilas',
      sessionsCount: 6,
      price: 105000,
      validityDays: 240,
    },
    {
      id: 'pack-facial-4',
      name: 'Pack Glow · 4 Limpiezas Faciales',
      description: 'Rutina trimestral de renovación e hidratación profunda.',
      serviceId: 'srv-facial-limpieza',
      sessionsCount: 4,
      price: 129000,
      validityDays: 180,
    },
    {
      id: 'pack-drenaje-5',
      name: 'Pack 5 Sesiones Drenaje Linfático',
      description: 'Plan intensivo semanal de bienestar y modelado corporal.',
      serviceId: 'srv-corp-drenaje',
      sessionsCount: 5,
      price: 148000,
      validityDays: 120,
    },
  ]

  for (const pk of packsDefs) {
    await prisma.servicePack.upsert({
      where: { id: pk.id },
      create: pk,
      update: {},
    })
  }

  // Products & Vouchers
  const productsDefs = [
    {
      id: 'prd-serum-ha',
      name: 'Sérum Ácido Hialurónico + B5 (30ml)',
      category: 'Skincare Facial',
      description: 'Hidratación intensiva efecto relleno para uso diario post limpieza facial.',
      price: 29500,
      stock: 14,
      type: 'PHYSICAL',
    },
    {
      id: 'prd-protector-50',
      name: 'Protector Solar Toque Seco FPS 50+',
      category: 'Protección Solar',
      description: 'Textura ultraliviana sin residuo blanco, indispensable post peeling y láser.',
      price: 24800,
      stock: 18,
      type: 'PHYSICAL',
    },
    {
      id: 'prd-vitc',
      name: 'Sérum Vitamina C Pura 15% Antioxidante',
      category: 'Skincare Facial',
      description: 'Ilumina, unifica el tono y potencia la producción de colágeno.',
      price: 33000,
      stock: 9,
      type: 'PHYSICAL',
    },
    {
      id: 'prd-aceite-cuticulas',
      name: 'Aceite Nutritivo de Cutículas · Almendras',
      category: 'Manicuría',
      description: 'Roll-on portátil para prolongar el esmaltado semipermanente y kapping.',
      price: 9800,
      stock: 25,
      type: 'PHYSICAL',
    },
    {
      id: 'prd-voucher-50k',
      name: 'Gift Card Digital · Experiencia $50.000',
      category: 'Gift Cards',
      description: 'Voucher digital canjeable por cualquier tratamiento o producto del estudio.',
      price: 50000,
      stock: 999,
      type: 'VOUCHER',
    },
    {
      id: 'prd-voucher-spa',
      name: 'Gift Card · Día de Spa (Facial + Masaje)',
      category: 'Gift Cards',
      description: 'Regalá 2 horas de desconexión total con ritual facial y masaje relajante.',
      price: 68000,
      stock: 999,
      type: 'VOUCHER',
    },
  ]

  for (const p of productsDefs) {
    await prisma.product.upsert({
      where: { id: p.id },
      create: p,
      update: {},
    })
  }

  // Sample clients & bookings if empty
  const existingBookings = await prisma.booking.count()
  if (existingBookings === 0) {
    const today = new Date()
    const tomorrow = new Date(today)
    tomorrow.setDate(today.getDate() + 1)
    const todayISO = toISODateLocal(today)
    const tomorrowISO = toISODateLocal(tomorrow)

    const martina = await prisma.client.upsert({
      where: { phone: normalizePhone('1154328890') },
      create: {
        phone: normalizePhone('1154328890'),
        rawPhone: '1154328890',
        name: 'Martina Gómez',
        email: 'martina.gomez@email.com',
        notes: 'Piel mixta sensible. Evitar ácidos fuertes.',
        vip: true,
      },
      update: {},
    })

    const florencia = await prisma.client.upsert({
      where: { phone: normalizePhone('1162104431') },
      create: {
        phone: normalizePhone('1162104431'),
        rawPhone: '1162104431',
        name: 'Florencia Díaz',
        email: 'flor.diaz@email.com',
        notes: 'Pack láser activo.',
        vip: true,
      },
      update: {},
    })

    // Give Florencia a sample active Pack
    await prisma.clientPack.create({
      data: {
        clientId: florencia.id,
        packId: 'pack-laser-6',
        totalSessions: 6,
        usedSessions: 2,
        paymentStatus: 'pagado',
      },
    })

    await prisma.booking.create({
      data: {
        code: 'ORL-4821',
        date: todayISO,
        startTime: '10:00',
        duration: 60,
        staffId: 'stf-lucia',
        clientId: martina.id,
        status: 'confirmado',
        source: 'web',
        notes: 'Piel sensible.',
        totalAmount: 38000,
        depositRequired: 11400,
        paidOnline: 11400,
        paymentStatus: 'sena_abonada',
        items: {
          create: [
            {
              serviceId: 'srv-facial-limpieza',
              serviceName: 'Limpieza Facial Profunda + Hidratación',
              unitPrice: 38000,
              duration: 60,
            },
          ],
        },
        payments: {
          create: [
            {
              provider: 'mercadopago',
              externalId: 'seed-mp-4821',
              amount: 11400,
              currency: 'ARS',
              status: 'approved',
            },
          ],
        },
      },
    })

    await prisma.booking.create({
      data: {
        code: 'ORL-5190',
        date: tomorrowISO,
        startTime: '11:30',
        duration: 30,
        staffId: 'stf-lucia',
        clientId: florencia.id,
        status: 'confirmado',
        source: 'whatsapp',
        notes: 'Sesión 3 de pack.',
        totalAmount: 22000,
        depositRequired: 0,
        paymentStatus: 'cubierto_pack',
        items: {
          create: [
            {
              serviceId: 'srv-laser-axilas',
              serviceName: 'Depilación Láser · Axilas + Bozo',
              unitPrice: 22000,
              duration: 30,
            },
          ],
        },
      },
    })
  }

  console.log('Seed completado con éxito.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
