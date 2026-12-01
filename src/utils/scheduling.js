export function getTodayISO() {
  const now = new Date()
  return toISODate(now)
}

export function toISODate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseISODate(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDaysISO(iso, days) {
  const dt = parseISODate(iso)
  dt.setDate(dt.getDate() + days)
  return toISODate(dt)
}

export function formatDisplayDate(iso, options = {}) {
  const dt = parseISODate(iso)
  return dt.toLocaleDateString('es-AR', {
    weekday: options.short ? 'short' : 'long',
    day: 'numeric',
    month: options.short ? 'short' : 'long',
    ...options.extra,
  })
}

export function getMonthDaysGrid(year, monthIndex) {
  const firstDay = new Date(year, monthIndex, 1)
  const lastDay = new Date(year, monthIndex + 1, 0)
  // Monday-first grid (0 = Lun ... 6 = Dom)
  const startOffset = (firstDay.getDay() + 6) % 7
  const cells = []
  for (let i = 0; i < startOffset; i++) {
    cells.push(null)
  }
  for (let day = 1; day <= lastDay.getDate(); day++) {
    cells.push(toISODate(new Date(year, monthIndex, day)))
  }
  return cells
}

export function timeToMinutes(timeStr) {
  if (!timeStr) return 0
  const [h, m] = timeStr.split(':').map(Number)
  return h * 60 + m
}

export function minutesToTime(totalMinutes) {
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function formatPrice(amount) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(amount || 0)
}

export function formatDuration(minutes) {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

export function getServicesSummary(serviceIds, allServices) {
  const selected = serviceIds
    .map((id) => allServices.find((s) => s.id === id))
    .filter(Boolean)
  const totalDuration = selected.reduce((acc, s) => acc + s.duration, 0)
  const totalPrice = selected.reduce((acc, s) => acc + s.price, 0)
  const categories = [...new Set(selected.map((s) => s.category))]
  return { selected, totalDuration, totalPrice, categories }
}

export function getEligibleStaff(staffList, categories) {
  return staffList.filter(
    (person) =>
      person.active &&
      categories.every((cat) => person.categories.includes(cat))
  )
}

export function isStaffWorkingOnDate(staff, isoDate) {
  if (!staff || !staff.active) return false
  const dayOfWeek = parseISODate(isoDate).getDay()
  return staff.workDays.includes(dayOfWeek)
}

export function hasIntervalOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd
}

export function findSlotConflict({
  date,
  startTime,
  duration,
  staffId,
  staffList,
  bookings,
  excludeBookingId = null,
}) {
  const staff = staffList.find((s) => s.id === staffId)
  if (!staff) return 'Especialista no encontrada.'
  if (!isStaffWorkingOnDate(staff, date)) {
    return `${staff.name} no atiende este día de la semana.`
  }

  const startMin = timeToMinutes(startTime)
  const endMin = startMin + duration
  const workStart = timeToMinutes(staff.startHour)
  const workEnd = timeToMinutes(staff.endHour)

  if (startMin < workStart || endMin > workEnd) {
    return `Fuera del horario laboral de ${staff.name} (${staff.startHour} a ${staff.endHour}).`
  }

  if (staff.breakStart && staff.breakEnd) {
    const brStart = timeToMinutes(staff.breakStart)
    const brEnd = timeToMinutes(staff.breakEnd)
    if (hasIntervalOverlap(startMin, endMin, brStart, brEnd)) {
      return `Coincide con el descanso de ${staff.name} (${staff.breakStart} - ${staff.breakEnd}).`
    }
  }

  const overlapping = bookings.find((b) => {
    if (b.id === excludeBookingId) return false
    if (b.status === 'cancelado') return false
    if (b.date !== date || b.staffId !== staffId) return false
    const bStart = timeToMinutes(b.startTime)
    const bEnd = bStart + b.duration
    return hasIntervalOverlap(startMin, endMin, bStart, bEnd)
  })

  if (overlapping) {
    return `Superposición con el turno de ${overlapping.clientName} (${overlapping.startTime}).`
  }

  return null
}

export function computeAvailableSlots({
  date,
  totalDuration,
  staffId,
  eligibleStaff,
  bookings,
  stepMinutes = 15,
  excludeBookingId = null,
}) {
  if (!date || totalDuration <= 0 || eligibleStaff.length === 0) return []

  const candidates =
    staffId === 'any'
      ? eligibleStaff
      : eligibleStaff.filter((s) => s.id === staffId)

  const todayISO = getTodayISO()
  const now = new Date()
  const nowMinutes = now.getHours() * 60 + now.getMinutes() + 15

  const slotMap = new Map()

  for (const person of candidates) {
    if (!isStaffWorkingOnDate(person, date)) continue
    const workStart = timeToMinutes(person.startHour)
    const workEnd = timeToMinutes(person.endHour)

    for (let t = workStart; t + totalDuration <= workEnd; t += stepMinutes) {
      if (date === todayISO && t < nowMinutes) continue

      const timeStr = minutesToTime(t)
      const conflict = findSlotConflict({
        date,
        startTime: timeStr,
        duration: totalDuration,
        staffId: person.id,
        staffList: candidates,
        bookings,
        excludeBookingId,
      })

      if (!conflict) {
        if (!slotMap.has(timeStr)) {
          slotMap.set(timeStr, [])
        }
        slotMap.get(timeStr).push(person.id)
      }
    }
  }

  return Array.from(slotMap.entries())
    .sort(([a], [b]) => timeToMinutes(a) - timeToMinutes(b))
    .map(([time, availableStaffIds]) => ({
      time,
      availableStaffIds,
    }))
}

export function generateBookingCode() {
  const num = Math.floor(1000 + Math.random() * 9000)
  return `LUM-${num}`
}

export function normalizePhone(phone) {
  return (phone || '').replace(/\D/g, '')
}

export function buildClientDirectory(bookings, clientNotesMap) {
  const map = new Map()

  Object.entries(clientNotesMap || {}).forEach(([key, profile]) => {
    map.set(key, {
      phone: profile.phone || key,
      name: profile.name || 'Clienta',
      email: profile.email || '',
      notes: profile.notes || '',
      vip: Boolean(profile.vip),
      totalVisits: 0,
      completedOrConfirmed: 0,
      totalSpent: 0,
      lastDate: null,
      bookings: [],
    })
  })

  for (const bk of bookings) {
    const key = normalizePhone(bk.clientPhone) || bk.clientName.toLowerCase()
    if (!map.has(key)) {
      map.set(key, {
        phone: bk.clientPhone,
        name: bk.clientName,
        email: bk.clientEmail || '',
        notes: '',
        vip: false,
        totalVisits: 0,
        completedOrConfirmed: 0,
        totalSpent: 0,
        lastDate: null,
        bookings: [],
      })
    }
    const entry = map.get(key)
    entry.name = bk.clientName || entry.name
    if (bk.clientEmail) entry.email = bk.clientEmail
    entry.bookings.push(bk)
    if (bk.status !== 'cancelado') {
      entry.totalVisits += 1
      entry.totalSpent += bk.totalPrice || 0
      if (bk.status === 'completado' || bk.status === 'confirmado' || bk.status === 'en_sala') {
        entry.completedOrConfirmed += 1
      }
      if (!entry.lastDate || bk.date > entry.lastDate) {
        entry.lastDate = bk.date
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.totalSpent !== a.totalSpent) return b.totalSpent - a.totalSpent
    return a.name.localeCompare(b.name)
  })
}
