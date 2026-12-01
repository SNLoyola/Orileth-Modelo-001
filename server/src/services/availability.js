import {
  hasIntervalOverlap,
  minutesToTime,
  parseISODateLocal,
  timeToMinutes,
  toISODateLocal,
} from '../lib/utils.js'

export function isStaffWorkingOnDate(staff, isoDate) {
  if (!staff || !staff.active) return false
  const day = parseISODateLocal(isoDate).getDay()
  return staff.workDays.includes(day)
}

export function findSlotConflict({
  date,
  startTime,
  duration,
  staffId,
  staffList,
  bookings,
  blocks = [],
  excludeBookingId = null,
}) {
  const staff = staffList.find((s) => s.id === staffId)
  if (!staff) return 'Especialista no encontrada.'
  if (!isStaffWorkingOnDate(staff, date)) {
    return `${staff.name} no atiende este día.`
  }

  const startMin = timeToMinutes(startTime)
  const endMin = startMin + duration
  const workStart = timeToMinutes(staff.startHour)
  const workEnd = timeToMinutes(staff.endHour)

  if (startMin < workStart || endMin > workEnd) {
    return `Fuera del horario de ${staff.name} (${staff.startHour} a ${staff.endHour}).`
  }

  if (staff.breakStart && staff.breakEnd) {
    const brStart = timeToMinutes(staff.breakStart)
    const brEnd = timeToMinutes(staff.breakEnd)
    if (hasIntervalOverlap(startMin, endMin, brStart, brEnd)) {
      return `Coincide con el descanso de ${staff.name} (${staff.breakStart} - ${staff.breakEnd}).`
    }
  }

  // Check studio-wide or specialist-specific blocks
  const blockingEntry = blocks.find((blk) => {
    if (blk.date !== date) return false
    if (blk.staffId !== null && blk.staffId !== staffId) return false
    if (blk.allDay) return true
    if (!blk.startTime || !blk.endTime) return false
    return hasIntervalOverlap(
      startMin,
      endMin,
      timeToMinutes(blk.startTime),
      timeToMinutes(blk.endTime)
    )
  })

  if (blockingEntry) {
    return `Horario bloqueado: ${blockingEntry.reason}.`
  }

  const overlapping = bookings.find((b) => {
    if (b.id === excludeBookingId) return false
    if (b.status === 'cancelado' || b.status === 'ausente') return false
    if (b.date !== date || b.staffId !== staffId) return false
    const bStart = timeToMinutes(b.startTime)
    const bEnd = bStart + b.duration
    return hasIntervalOverlap(startMin, endMin, bStart, bEnd)
  })

  if (overlapping) {
    return `Superposición con otro turno (${overlapping.startTime} hs).`
  }

  return null
}

export function computeAvailableSlots({
  date,
  totalDuration,
  staffId,
  eligibleStaff,
  bookings,
  blocks = [],
  stepMinutes = 30,
  excludeBookingId = null,
}) {
  if (!date || totalDuration <= 0 || eligibleStaff.length === 0) return []

  const candidates =
    staffId === 'any'
      ? eligibleStaff
      : eligibleStaff.filter((s) => s.id === staffId)

  const todayISO = toISODateLocal()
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
        blocks,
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
