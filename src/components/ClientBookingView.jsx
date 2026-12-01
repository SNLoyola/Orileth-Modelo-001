import { useState, useMemo, useEffect } from 'react'
import {
  Sparkles,
  Clock,
  Check,
  Search,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  UserCheck,
  MapPin,
  Copy,
  CheckCircle2,
  Info,
  X,
  ArrowRight,
  Sun,
  Sunset,
  Layers,
  CreditCard,
} from 'lucide-react'
import { apiFetch } from '../api/client'
import { CATEGORIES } from '../data/themes'
import { useBrand } from '../context/BrandContext'
import {
  formatDisplayDate,
  formatDuration,
  formatPrice,
  getEligibleStaff,
  getMonthDaysGrid,
  getServicesSummary,
  getTodayISO,
  isStaffWorkingOnDate,
  normalizePhone,
  parseISODate,
  timeToMinutes,
} from '../utils/scheduling'

const WEEKDAYS_HEADER = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

export function ClientBookingView({
  services,
  staff,
  blocks,
  onBookingCreated,
  onStartSandboxCheckout,
  onGoToMyBookings,
}) {
  const { settings } = useBrand()
  const activeServices = useMemo(() => services.filter((s) => s.active), [services])
  const todayISO = getTodayISO()

  const [categoryFilter, setCategoryFilter] = useState('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedServiceIds, setSelectedServiceIds] = useState([])
  const [comboWarning, setComboWarning] = useState('')

  const [selectedStaffId, setSelectedStaffId] = useState('any')
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const [selectedDate, setSelectedDate] = useState(todayISO)
  const [availableSlots, setAvailableSlots] = useState([])
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [selectedSlot, setSelectedSlot] = useState(null)

  const [clientName, setClientName] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [clientNotes, setClientNotes] = useState('')
  const [paymentChoice, setPaymentChoice] = useState('deposit') // deposit | full | pack | studio
  const [availablePacks, setAvailablePacks] = useState([])
  const [selectedPackId, setSelectedPackId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  const [confirmedBooking, setConfirmedBooking] = useState(null)
  const [copiedMsg, setCopiedMsg] = useState(false)

  const summary = useMemo(
    () => getServicesSummary(selectedServiceIds, activeServices),
    [selectedServiceIds, activeServices]
  )

  const eligibleStaff = useMemo(
    () => getEligibleStaff(staff, summary.categories),
    [staff, summary.categories]
  )

  const effectiveStaffId = useMemo(() => {
    if (selectedStaffId === 'any') return 'any'
    return eligibleStaff.some((s) => s.id === selectedStaffId)
      ? selectedStaffId
      : 'any'
  }, [selectedStaffId, eligibleStaff])

  // Fetch live availability from backend
  useEffect(() => {
    let ignore = false
    async function loadSlots() {
      if (selectedServiceIds.length === 0 || !selectedDate) {
        setAvailableSlots([])
        return
      }
      setLoadingSlots(true)
      try {
        const qs = new URLSearchParams({
          date: selectedDate,
          staffId: effectiveStaffId,
          serviceIds: selectedServiceIds.join(','),
        })
        const data = await apiFetch(`/api/public/availability?${qs.toString()}`)
        if (!ignore) setAvailableSlots(data.slots || [])
      } catch {
        if (!ignore) setAvailableSlots([])
      } finally {
        if (!ignore) setLoadingSlots(false)
      }
    }
    loadSlots()
    return () => {
      ignore = true
    }
  }, [selectedDate, effectiveStaffId, selectedServiceIds])

  // Lookup active packs when client enters phone
  useEffect(() => {
    const digits = normalizePhone(clientPhone)
    if (digits.length < 6 || selectedServiceIds.length !== 1) {
      setAvailablePacks([])
      setSelectedPackId('')
      if (paymentChoice === 'pack') setPaymentChoice('deposit')
      return
    }
    let ignore = false
    apiFetch(
      `/api/public/client-packs?phone=${encodeURIComponent(digits)}&serviceIds=${encodeURIComponent(
        selectedServiceIds.join(',')
      )}`
    )
      .then((res) => {
        if (ignore) return
        const list = res.packs || []
        setAvailablePacks(list)
        if (list.length > 0) {
          setSelectedPackId(list[0].id)
        } else if (paymentChoice === 'pack') {
          setPaymentChoice('deposit')
        }
      })
      .catch(() => {
        if (!ignore) setAvailablePacks([])
      })
    return () => {
      ignore = true
    }
  }, [clientPhone, selectedServiceIds, paymentChoice])

  const filteredServices = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return activeServices.filter((s) => {
      const catOk = categoryFilter === 'all' || s.category === categoryFilter
      const qOk =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      return catOk && qOk
    })
  }, [activeServices, categoryFilter, searchTerm])

  const toggleService = (serviceId) => {
    setComboWarning('')
    setSelectedSlot(null)

    if (selectedServiceIds.includes(serviceId)) {
      setSelectedServiceIds((prev) => prev.filter((id) => id !== serviceId))
      return
    }

    const nextIds = [...selectedServiceIds, serviceId]
    const nextSummary = getServicesSummary(nextIds, activeServices)
    const nextEligible = getEligibleStaff(staff, nextSummary.categories)
    if (nextEligible.length === 0) {
      setComboWarning(
        'Estos tratamientos los realizan especialistas distintas. Te sugerimos reservarlos en turnos separados.'
      )
      return
    }
    setSelectedServiceIds(nextIds)
  }

  const monthCells = useMemo(
    () => getMonthDaysGrid(calendarMonth.year, calendarMonth.month),
    [calendarMonth]
  )

  const monthTitle = useMemo(() => {
    return new Date(calendarMonth.year, calendarMonth.month, 1).toLocaleDateString(
      'es-AR',
      { month: 'long', year: 'numeric' }
    )
  }, [calendarMonth])

  const dayHasWorkingStaff = (iso) => {
    if (!iso || iso < todayISO) return false
    const studioClosedAllDay = blocks.some(
      (b) => b.date === iso && b.staffId === null && b.allDay
    )
    if (studioClosedAllDay) return false
    const pool =
      effectiveStaffId === 'any'
        ? eligibleStaff
        : eligibleStaff.filter((s) => s.id === effectiveStaffId)
    return pool.some((person) => {
      if (!isStaffWorkingOnDate(person, iso)) return false
      const staffBlockedAllDay = blocks.some(
        (b) => b.date === iso && b.staffId === person.id && b.allDay
      )
      return !staffBlockedAllDay
    })
  }

  const morningSlots = useMemo(
    () => availableSlots.filter((s) => timeToMinutes(s.time) < 13 * 60),
    [availableSlots]
  )
  const afternoonSlots = useMemo(
    () => availableSlots.filter((s) => timeToMinutes(s.time) >= 13 * 60),
    [availableSlots]
  )

  const resolvedStaffForSlot = useMemo(() => {
    if (!selectedSlot) return null
    const id =
      effectiveStaffId !== 'any'
        ? effectiveStaffId
        : selectedSlot.availableStaffIds[0]
    return staff.find((s) => s.id === id) || null
  }, [selectedSlot, effectiveStaffId, staff])

  const depositPercent = settings.defaultDepositPercent ?? 30
  const depositAmount = Math.round((summary.totalPrice * depositPercent) / 100)
  const payableNow =
    paymentChoice === 'pack'
      ? 0
      : paymentChoice === 'full'
      ? summary.totalPrice
      : depositPercent > 0
      ? depositAmount
      : 0

  const handleConfirmBooking = async (e) => {
    e.preventDefault()
    setFormError('')

    if (selectedServiceIds.length === 0) {
      setFormError('Elegí al menos un tratamiento para continuar.')
      return
    }
    if (!selectedSlot) {
      setFormError('Seleccioná un día y un horario disponible.')
      return
    }
    if (!clientName.trim() || clientName.trim().length < 2) {
      setFormError('Ingresá tu nombre y apellido.')
      return
    }
    if (normalizePhone(clientPhone).length < 6) {
      setFormError('Ingresá un teléfono o WhatsApp válido.')
      return
    }

    setSubmitting(true)
    try {
      const effectiveChoice =
        paymentChoice === 'deposit' && depositPercent === 0 ? 'studio' : paymentChoice

      const resp = await apiFetch('/api/public/bookings', {
        method: 'POST',
        body: {
          serviceIds: selectedServiceIds,
          staffId: effectiveStaffId,
          date: selectedDate,
          startTime: selectedSlot.time,
          clientName,
          clientPhone,
          clientEmail,
          notes: clientNotes,
          paymentChoice: effectiveChoice,
          clientPackId: effectiveChoice === 'pack' ? selectedPackId : null,
        },
      })

      const booking = resp.booking
      onBookingCreated?.(booking)

      if (booking.status === 'pendiente_pago' && booking.depositRequired > 0) {
        const checkout = await apiFetch('/api/payments/checkout', {
          method: 'POST',
          body: {
            targetType: 'booking',
            targetId: booking.id,
            paymentMode: effectiveChoice === 'full' ? 'full' : 'deposit',
          },
        })

        if (checkout.mode === 'mercadopago' && checkout.checkoutUrl) {
          window.location.href = checkout.checkoutUrl
          return
        }

        onStartSandboxCheckout(checkout, () => {
          setConfirmedBooking({
            ...booking,
            status: 'confirmado',
            paidOnline: checkout.amount,
            paymentStatus:
              checkout.amount >= booking.totalAmount ? 'pagado' : 'sena_abonada',
          })
          window.scrollTo({ top: 0, behavior: 'smooth' })
        })
        return
      }

      setConfirmedBooking(booking)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setFormError(err.message || 'No pudimos completar la reserva.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCopySummary = () => {
    if (!confirmedBooking) return
    const text = [
      `Hola! Confirmé mi turno en ${settings.studioName} ✨`,
      `Código: ${confirmedBooking.code}`,
      `Día: ${formatDisplayDate(confirmedBooking.date)} a las ${confirmedBooking.startTime} hs`,
      `Tratamiento: ${confirmedBooking.items?.map((i) => i.serviceName).join(' + ')}`,
      `Especialista: ${confirmedBooking.staff?.name || 'A asignar'}`,
      `Total: ${formatPrice(confirmedBooking.totalAmount)}`,
    ].join('\n')

    navigator.clipboard?.writeText(text)
    setCopiedMsg(true)
    setTimeout(() => setCopiedMsg(false), 2500)
  }

  if (confirmedBooking) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <div className="overflow-hidden rounded-3xl border border-blush-200 bg-white shadow-soft">
          <div className="bg-gradient-to-r from-blush-500 to-blush-600 px-6 py-8 text-center text-white">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/20 backdrop-blur">
              <CheckCircle2 className="h-8 w-8 text-white" />
            </div>
            <p className="mt-3 text-xs font-semibold uppercase tracking-[0.2em] text-blush-100">
              Reserva Confirmada
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold sm:text-4xl">
              ¡Te esperamos, {confirmedBooking.client?.name?.split(' ')[0]}!
            </h1>
            <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-1 text-sm font-bold tracking-wider">
              Código: {confirmedBooking.code}
            </div>
          </div>

          <div className="space-y-6 p-6 sm:p-8">
            <div className="grid gap-4 rounded-2xl bg-ivory p-4 sm:grid-cols-2">
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-plum-500">
                  Fecha y horario
                </div>
                <div className="mt-1 text-base font-semibold capitalize text-plum-900">
                  {formatDisplayDate(confirmedBooking.date)}
                </div>
                <div className="text-sm font-semibold text-blush-600">
                  {confirmedBooking.startTime} hs · {formatDuration(confirmedBooking.duration)}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-plum-500">
                  Especialista asignada
                </div>
                <div className="mt-1 text-base font-semibold text-plum-900">
                  {confirmedBooking.staff?.name}
                </div>
                <div className="text-xs text-plum-500">{confirmedBooking.staff?.roleTitle}</div>
              </div>
            </div>

            <div className="divide-y divide-blush-100 rounded-2xl border border-blush-100 bg-blush-50/40 px-4 text-sm">
              {confirmedBooking.items?.map((it) => (
                <div key={it.id} className="flex items-center justify-between py-3">
                  <span className="font-semibold text-plum-900">{it.serviceName}</span>
                  <span className="font-semibold text-plum-900">{formatPrice(it.unitPrice)}</span>
                </div>
              ))}
              <div className="flex items-center justify-between py-3 text-xs text-plum-600">
                <span>Abonado online</span>
                <span className="font-bold text-emerald-700">
                  {confirmedBooking.paymentStatus === 'cubierto_pack'
                    ? 'Cubierto con Pack'
                    : formatPrice(confirmedBooking.paidOnline)}
                </span>
              </div>
              <div className="flex items-center justify-between py-3 text-base font-bold text-plum-900">
                <span>Saldo en el estudio</span>
                <span>
                  {confirmedBooking.paymentStatus === 'cubierto_pack'
                    ? '$ 0'
                    : formatPrice(Math.max(0, confirmedBooking.totalAmount - confirmedBooking.paidOnline))}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={handleCopySummary}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-blush-300 bg-blush-50 px-4 py-3 text-sm font-semibold text-blush-700 transition hover:bg-blush-100"
              >
                {copiedMsg ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    ¡Copiado!
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copiar para WhatsApp
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onGoToMyBookings}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-blush-200 bg-white px-4 py-3 text-sm font-semibold text-plum-700 transition hover:bg-ivory"
              >
                Ver en Mis Turnos
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmedBooking(null)
                  setSelectedSlot(null)
                  setClientNotes('')
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-plum-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-plum-700"
              >
                Nuevo turno
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Studio Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-blush-200/80 bg-gradient-to-br from-blush-100/90 via-white to-blush-50 p-5 shadow-soft sm:p-8">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-blush-200 bg-white/90 px-3 py-1 text-xs font-semibold text-blush-700">
              <Sparkles className="h-3.5 w-3.5" />
              {depositPercent > 0
                ? `Reservá online con ${depositPercent}% de seña o usá tu Pack`
                : 'Reserva online instantánea'}
            </div>
            <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-plum-900 sm:text-5xl">
              Tu momento de cuidado en {settings.studioName}.
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-plum-700 sm:text-base">
              Elegí tus tratamientos, seleccioná a tu especialista y reservá tu horario al instante desde el celular, tablet o computadora.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2 rounded-2xl border border-blush-200/80 bg-white/85 p-4 text-xs text-plum-700 backdrop-blur sm:min-w-[255px]">
            <div className="flex items-center gap-2 font-semibold text-plum-900">
              <MapPin className="h-4 w-4 text-blush-600" />
              {settings.address}
            </div>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-blush-500" />
              Lunes a Sábados · 09:00 a 19:00 hs
            </div>
            <div className="mt-1 border-t border-blush-100 pt-2 text-[11px] text-plum-500">
              Reprogramación sin cargo hasta {settings.cancelHoursLimit} hs antes.
            </div>
          </div>
        </div>
      </section>

      <div className="mt-7 grid gap-8 lg:grid-cols-12">
        <div className="min-w-0 space-y-7 lg:col-span-8">
          {/* Step 1: Services */}
          <section className="min-w-0 rounded-3xl border border-blush-200/80 bg-white p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-blush-600">
                  Paso 1 de 4
                </span>
                <h2 className="font-display text-2xl font-semibold text-plum-900">
                  Elegí tus tratamientos
                </h2>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-plum-500" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar tratamiento..."
                  className="w-full rounded-xl border border-blush-200 bg-ivory/70 py-2 pl-9 pr-3 text-xs text-plum-900 outline-none transition focus:border-blush-400 focus:bg-white"
                />
              </div>
            </div>

            <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  categoryFilter === 'all'
                    ? 'border-plum-900 bg-plum-900 text-white'
                    : 'border-blush-200 bg-ivory text-plum-700 hover:border-blush-400'
                }`}
              >
                Todos
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    categoryFilter === cat.id
                      ? 'border-blush-600 bg-blush-600 text-white'
                      : 'border-blush-200 bg-ivory text-plum-700 hover:border-blush-400'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {comboWarning && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                <div className="flex items-center gap-2">
                  <Info className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>{comboWarning}</span>
                </div>
                <button type="button" onClick={() => setComboWarning('')}>
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {filteredServices.map((srv) => {
                const isSelected = selectedServiceIds.includes(srv.id)
                const catObj = CATEGORIES.find((c) => c.id === srv.category)
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => toggleService(srv.id)}
                    className={`min-w-0 flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                      isSelected
                        ? 'border-blush-500 bg-blush-50/70 ring-2 ring-blush-300/60'
                        : 'border-blush-100 bg-ivory/40 hover:border-blush-300 hover:bg-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            catObj?.accent || 'bg-blush-100 text-blush-700'
                          }`}
                        >
                          {catObj?.label}
                        </span>
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition ${
                            isSelected
                              ? 'border-blush-600 bg-blush-600 text-white'
                              : 'border-blush-200 bg-white text-transparent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      </div>

                      <h3 className="mt-2.5 text-sm font-semibold text-plum-900">
                        {srv.name}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-plum-500">
                        {srv.description}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-blush-100 pt-2.5 text-xs">
                      <span className="inline-flex items-center gap-1 font-medium text-plum-700">
                        <Clock className="h-3.5 w-3.5 text-blush-500" />
                        {srv.duration} min
                      </span>
                      <span className="text-sm font-bold text-plum-900">
                        {formatPrice(srv.price)}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Step 2: Specialist */}
          <section className="rounded-3xl border border-blush-200/80 bg-white p-5 shadow-card sm:p-6">
            <span className="text-xs font-bold uppercase tracking-wider text-blush-600">
              Paso 2 de 4
            </span>
            <h2 className="font-display text-2xl font-semibold text-plum-900">
              Elegí tu especialista
            </h2>

            {selectedServiceIds.length === 0 ? (
              <p className="mt-3 text-sm text-plum-500">
                Seleccioná primero al menos un tratamiento.
              </p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStaffId('any')
                    setSelectedSlot(null)
                  }}
                  className={`flex items-center gap-3.5 rounded-2xl border p-4 text-left transition ${
                    effectiveStaffId === 'any'
                      ? 'border-blush-500 bg-blush-50/70 ring-2 ring-blush-300/60'
                      : 'border-blush-100 bg-ivory/40 hover:border-blush-300 hover:bg-white'
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-plum-900 text-white">
                    <UserCheck className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-plum-900">
                      Cualquier disponible
                    </div>
                    <div className="text-xs text-plum-500">
                      Todos los horarios libres del equipo.
                    </div>
                  </div>
                </button>

                {eligibleStaff.map((person) => {
                  const active = effectiveStaffId === person.id
                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => {
                        setSelectedStaffId(person.id)
                        setSelectedSlot(null)
                      }}
                      className={`flex items-center gap-3.5 rounded-2xl border p-4 text-left transition ${
                        active
                          ? 'border-blush-500 bg-blush-50/70 ring-2 ring-blush-300/60'
                          : 'border-blush-100 bg-ivory/40 hover:border-blush-300 hover:bg-white'
                      }`}
                    >
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold ${person.colorBadge}`}
                      >
                        {person.initials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-plum-900">
                          {person.name}
                        </div>
                        <div className="truncate text-xs font-medium text-blush-600">
                          {person.roleTitle}
                        </div>
                        <div className="mt-0.5 text-[11px] text-plum-500">
                          {person.startHour} a {person.endHour} hs
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          {/* Step 3: Date & Time */}
          <section className="rounded-3xl border border-blush-200/80 bg-white p-5 shadow-card sm:p-6">
            <span className="text-xs font-bold uppercase tracking-wider text-blush-600">
              Paso 3 de 4
            </span>
            <h2 className="font-display text-2xl font-semibold text-plum-900">
              Fecha y horario disponible
            </h2>

            <div className="mt-4 grid gap-6 md:grid-cols-2">
              <div className="min-w-0 rounded-2xl border border-blush-100 bg-ivory/50 p-4">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarMonth((prev) => {
                        const d = new Date(prev.year, prev.month - 1, 1)
                        return { year: d.getFullYear(), month: d.getMonth() }
                      })
                    }
                    className="rounded-xl p-1.5 text-plum-700 hover:bg-white"
                    aria-label="Mes anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <div className="text-sm font-semibold capitalize text-plum-900">
                    {monthTitle}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarMonth((prev) => {
                        const d = new Date(prev.year, prev.month + 1, 1)
                        return { year: d.getFullYear(), month: d.getMonth() }
                      })
                    }
                    className="rounded-xl p-1.5 text-plum-700 hover:bg-white"
                    aria-label="Mes siguiente"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-plum-500">
                  {WEEKDAYS_HEADER.map((d) => (
                    <div key={d} className="py-1">
                      {d}
                    </div>
                  ))}
                </div>

                <div className="mt-1 grid grid-cols-7 gap-1">
                  {monthCells.map((iso, idx) => {
                    if (!iso) return <div key={`empty-${idx}`} />
                    const enabled = dayHasWorkingStaff(iso)
                    const isSelected = selectedDate === iso
                    const isToday = iso === todayISO
                    const dayNum = parseISODate(iso).getDate()

                    return (
                      <button
                        key={iso}
                        type="button"
                        disabled={!enabled}
                        onClick={() => {
                          setSelectedDate(iso)
                          setSelectedSlot(null)
                        }}
                        className={`relative flex h-9 items-center justify-center rounded-xl text-xs font-semibold transition ${
                          isSelected
                            ? 'bg-blush-600 text-white shadow-sm'
                            : enabled
                            ? 'bg-white text-plum-900 hover:bg-blush-100'
                            : 'cursor-not-allowed text-plum-300'
                        }`}
                      >
                        {dayNum}
                        {isToday && !isSelected && (
                          <span className="absolute bottom-1 h-1 w-1 rounded-full bg-blush-500" />
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold capitalize text-plum-700">
                  <CalendarIcon className="h-4 w-4 text-blush-500" />
                  {formatDisplayDate(selectedDate)}
                </div>

                {selectedServiceIds.length === 0 ? (
                  <div className="mt-4 rounded-2xl border border-dashed border-blush-200 bg-ivory/60 p-5 text-center">
                    <p className="text-sm font-medium text-plum-900">
                      Elegí primero un tratamiento
                    </p>
                    <p className="mt-1 text-xs text-plum-500">
                      Marcá uno o más servicios en el Paso 1 para ver los días y horarios disponibles.
                    </p>
                  </div>
                ) : loadingSlots ? (
                  <p className="mt-4 text-xs text-plum-500">Calculando horarios libres...</p>
                ) : availableSlots.length === 0 ? (
                  <div className="mt-4 rounded-2xl border border-dashed border-blush-200 bg-ivory/60 p-5 text-center">
                    <p className="text-sm font-medium text-plum-900">
                      Sin turnos disponibles este día
                    </p>
                    <p className="mt-1 text-xs text-plum-500">
                      Probá seleccionando otra fecha del calendario.
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 space-y-4 max-h-[290px] overflow-y-auto pr-1">
                    {morningSlots.length > 0 && (
                      <div>
                        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-plum-500">
                          <Sun className="h-3.5 w-3.5 text-amber-500" />
                          Mañana
                        </div>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                          {morningSlots.map((slot) => {
                            const active = selectedSlot?.time === slot.time
                            return (
                              <button
                                key={slot.time}
                                type="button"
                                onClick={() => setSelectedSlot(slot)}
                                className={`rounded-xl border py-2 text-xs font-semibold transition ${
                                  active
                                    ? 'border-blush-600 bg-blush-600 text-white shadow-sm'
                                    : 'border-blush-200 bg-ivory/50 text-plum-900 hover:border-blush-400 hover:bg-white'
                                }`}
                              >
                                {slot.time}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {afternoonSlots.length > 0 && (
                      <div>
                        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-plum-500">
                          <Sunset className="h-3.5 w-3.5 text-blush-500" />
                          Tarde
                        </div>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                          {afternoonSlots.map((slot) => {
                            const active = selectedSlot?.time === slot.time
                            return (
                              <button
                                key={slot.time}
                                type="button"
                                onClick={() => setSelectedSlot(slot)}
                                className={`rounded-xl border py-2 text-xs font-semibold transition ${
                                  active
                                    ? 'border-blush-600 bg-blush-600 text-white shadow-sm'
                                    : 'border-blush-200 bg-ivory/50 text-plum-900 hover:border-blush-400 hover:bg-white'
                                }`}
                              >
                                {slot.time}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Step 4: Client Info & Payment Preference */}
          <section className="rounded-3xl border border-blush-200/80 bg-white p-5 shadow-card sm:p-6">
            <span className="text-xs font-bold uppercase tracking-wider text-blush-600">
              Paso 4 de 4
            </span>
            <h2 className="font-display text-2xl font-semibold text-plum-900">
              Tus datos y modalidad de pago
            </h2>

            <form id="booking-form" onSubmit={handleConfirmBooking} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-plum-700">
                    Nombre y Apellido *
                  </label>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ej. Camila Fernández"
                    className="w-full rounded-2xl border border-blush-200 bg-ivory/60 px-3.5 py-2.5 text-sm text-plum-900 outline-none transition focus:border-blush-400 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-plum-700">
                    WhatsApp / Teléfono *
                  </label>
                  <input
                    type="tel"
                    required
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="Ej. 1154328890"
                    className="w-full rounded-2xl border border-blush-200 bg-ivory/60 px-3.5 py-2.5 text-sm text-plum-900 outline-none transition focus:border-blush-400 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-plum-700">
                  Email (para comprobante de pago)
                </label>
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="tu@email.com"
                  className="w-full rounded-2xl border border-blush-200 bg-ivory/60 px-3.5 py-2.5 text-sm text-plum-900 outline-none transition focus:border-blush-400 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-plum-700">
                  Notas, alergias o preferencias
                </label>
                <textarea
                  rows={2}
                  value={clientNotes}
                  onChange={(e) => setClientNotes(e.target.value)}
                  placeholder="Contanos si tenés piel sensible, embarazo, o algún pedido especial..."
                  className="w-full rounded-2xl border border-blush-200 bg-ivory/60 px-3.5 py-2.5 text-sm text-plum-900 outline-none transition focus:border-blush-400 focus:bg-white"
                />
              </div>

              {/* Payment options */}
              <div className="space-y-2 rounded-2xl border border-blush-200 bg-ivory/60 p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-plum-900">
                  <CreditCard className="h-4 w-4 text-blush-600" />
                  ¿Cómo querés abonar?
                </div>

                {depositPercent > 0 ? (
                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-blush-200 bg-white px-3.5 py-2.5 text-xs">
                    <span className="flex items-center gap-2 font-medium text-plum-900">
                      <input
                        type="radio"
                        name="pay-choice"
                        checked={paymentChoice === 'deposit'}
                        onChange={() => setPaymentChoice('deposit')}
                      />
                      Seña online ({depositPercent}%) con Mercado Pago y saldo en local
                    </span>
                    <span className="font-bold text-blush-700">{formatPrice(depositAmount)}</span>
                  </label>
                ) : (
                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-blush-200 bg-white px-3.5 py-2.5 text-xs">
                    <span className="flex items-center gap-2 font-medium text-plum-900">
                      <input
                        type="radio"
                        name="pay-choice"
                        checked={paymentChoice === 'deposit' || paymentChoice === 'studio'}
                        onChange={() => setPaymentChoice('studio')}
                      />
                      Abonar al asistir en el estudio
                    </span>
                    <span className="font-bold text-plum-700">$ 0 ahora</span>
                  </label>
                )}

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-blush-200 bg-white px-3.5 py-2.5 text-xs">
                  <span className="flex items-center gap-2 font-medium text-plum-900">
                    <input
                      type="radio"
                      name="pay-choice"
                      checked={paymentChoice === 'full'}
                      onChange={() => setPaymentChoice('full')}
                    />
                    Pagar el 100% online ahora con Mercado Pago
                  </span>
                  <span className="font-bold text-plum-900">{formatPrice(summary.totalPrice)}</span>
                </label>

                {availablePacks.length > 0 && (
                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
                    <span className="flex items-center gap-2 font-semibold text-emerald-900">
                      <input
                        type="radio"
                        name="pay-choice"
                        checked={paymentChoice === 'pack'}
                        onChange={() => setPaymentChoice('pack')}
                      />
                      <Layers className="h-3.5 w-3.5 text-emerald-700" />
                      Usar 1 sesión de {availablePacks[0].packName} ({availablePacks[0].remainingSessions} disp.)
                    </span>
                    <span className="font-bold text-emerald-700">Cubierto</span>
                  </label>
                )}
              </div>

              {formError && (
                <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}
            </form>
          </section>
        </div>

        {/* Desktop Sticky Summary */}
        <aside className="hidden lg:block lg:col-span-4">
          <div className="sticky top-24 rounded-3xl border border-blush-200 bg-white p-6 shadow-soft">
            <h3 className="font-display text-2xl font-semibold text-plum-900">
              Resumen de tu turno
            </h3>

            <div className="mt-4 space-y-3">
              {summary.selected.length === 0 ? (
                <p className="rounded-2xl bg-ivory p-4 text-xs text-plum-500">
                  Todavía no elegiste tratamientos.
                </p>
              ) : (
                <div className="space-y-2">
                  {summary.selected.map((srv) => (
                    <div
                      key={srv.id}
                      className="flex items-start justify-between gap-2 rounded-2xl bg-ivory/80 p-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-plum-900">{srv.name}</div>
                        <div className="mt-0.5 text-plum-500">{srv.duration} min</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-plum-900">
                          {formatPrice(srv.price)}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleService(srv.id)}
                          className="rounded-lg p-1 text-plum-400 hover:bg-blush-100 hover:text-blush-700"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2 border-t border-blush-100 pt-3 text-xs text-plum-700">
                <div className="flex items-center justify-between">
                  <span className="text-plum-500">Especialista</span>
                  <span className="font-semibold text-plum-900">
                    {resolvedStaffForSlot
                      ? resolvedStaffForSlot.name
                      : effectiveStaffId === 'any'
                      ? 'Cualquier disponible'
                      : staff.find((s) => s.id === effectiveStaffId)?.name}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-plum-500">Fecha</span>
                  <span className="font-semibold capitalize text-plum-900">
                    {formatDisplayDate(selectedDate, { short: true })}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-plum-500">Horario</span>
                  <span className="font-semibold text-blush-600">
                    {selectedSlot ? `${selectedSlot.time} hs` : 'Por seleccionar'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-plum-500">Duración total</span>
                  <span className="font-semibold text-plum-900">
                    {formatDuration(summary.totalDuration)}
                  </span>
                </div>
              </div>

              <div className="space-y-1 border-t border-blush-200 pt-4">
                <div className="flex items-center justify-between text-xs text-plum-500">
                  <span>Valor total</span>
                  <span>{formatPrice(summary.totalPrice)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-plum-900">A pagar ahora</span>
                  <span className="text-2xl font-bold text-blush-700">
                    {formatPrice(payableNow)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                form="booking-form"
                disabled={submitting}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-blush-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blush-700 disabled:opacity-50"
              >
                {submitting
                  ? 'Procesando...'
                  : payableNow > 0
                  ? 'Reservar y pagar seña'
                  : 'Confirmar turno'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile & Tablet Sticky Bottom CTA Bar */}
      <div className="fixed inset-x-0 bottom-[53px] z-20 border-t border-blush-200 bg-white/95 px-4 py-2.5 shadow-[0_-4px_20px_-6px_rgba(42,31,35,0.12)] backdrop-blur-md md:bottom-0 lg:hidden">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-medium text-plum-500">
              {selectedSlot ? `${selectedSlot.time} hs` : 'Elegí horario'} ·{' '}
              {formatDuration(summary.totalDuration)}
            </div>
            <div className="text-sm font-bold text-plum-900">
              {payableNow > 0 ? `Abonás ${formatPrice(payableNow)}` : formatPrice(summary.totalPrice)}
            </div>
          </div>
          <button
            type="submit"
            form="booking-form"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-blush-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blush-700 disabled:opacity-50"
          >
            {submitting
              ? 'Procesando...'
              : payableNow > 0
              ? 'Pagar y confirmar'
              : 'Confirmar turno'}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
