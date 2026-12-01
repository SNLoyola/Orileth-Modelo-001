import { useState, useMemo, useEffect } from 'react'
import {
  Search,
  Calendar,
  Clock,
  User,
  Sparkles,
  CheckCircle2,
  XCircle,
  RefreshCw,
  AlertCircle,
  CreditCard,
} from 'lucide-react'
import { apiFetch } from '../api/client'
import { BOOKING_STATUSES } from '../data/themes'
import {
  addDaysISO,
  formatDisplayDate,
  formatDuration,
  formatPrice,
  getTodayISO,
} from '../utils/scheduling'

export function MyBookingsView({
  onStartSandboxCheckout,
  onGoToBook,
  initialCode = '',
}) {
  const [query, setQuery] = useState(initialCode)
  const [bookings, setBookings] = useState([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [feedback, setFeedback] = useState('')

  const [rescheduleTarget, setRescheduleTarget] = useState(null)
  const [verifyPhone, setVerifyPhone] = useState('')
  const [newDate, setNewDate] = useState(getTodayISO())
  const [slots, setSlots] = useState([])
  const [newTime, setNewTime] = useState('')
  const [actionBusy, setActionBusy] = useState(false)

  const runSearch = async (text) => {
    const q = text.trim()
    if (!q) {
      setBookings([])
      return
    }
    setSearching(true)
    setSearchError('')
    try {
      const data = await apiFetch(
        `/api/public/bookings/lookup?q=${encodeURIComponent(q)}`
      )
      setBookings(data.bookings || [])
    } catch (err) {
      setSearchError(err.message || 'No pudimos consultar turnos.')
      setBookings([])
    } finally {
      setSearching(false)
    }
  }

  useEffect(() => {
    if (initialCode) {
      setQuery(initialCode)
      runSearch(initialCode)
    }
  }, [initialCode])

  useEffect(() => {
    if (!rescheduleTarget) return
    const serviceIds = (rescheduleTarget.items || []).map((i) => i.serviceId).join(',')
    apiFetch(
      `/api/public/availability?date=${encodeURIComponent(
        newDate
      )}&staffId=${encodeURIComponent(rescheduleTarget.staffId)}&serviceIds=${encodeURIComponent(
        serviceIds
      )}`
    )
      .then((res) => setSlots(res.slots || []))
      .catch(() => setSlots([]))
  }, [rescheduleTarget, newDate])

  const dateQuickOptions = useMemo(() => {
    const today = getTodayISO()
    return Array.from({ length: 10 }, (_, idx) => addDaysISO(today, idx))
  }, [])

  const handleConfirmReschedule = async () => {
    if (!rescheduleTarget || !newTime) return
    setActionBusy(true)
    setSearchError('')
    try {
      const resp = await apiFetch(
        `/api/public/bookings/${encodeURIComponent(rescheduleTarget.code)}/reschedule`,
        {
          method: 'PATCH',
          body: {
            phone: verifyPhone || rescheduleTarget.client?.rawPhone || '',
            date: newDate,
            startTime: newTime,
          },
        }
      )
      setBookings((prev) =>
        prev.map((b) => (b.id === resp.booking.id ? resp.booking : b))
      )
      setFeedback(
        `Turno ${resp.booking.code} reprogramado para el ${formatDisplayDate(
          newDate,
          { short: true }
        )} a las ${newTime} hs.`
      )
      setRescheduleTarget(null)
    } catch (err) {
      setSearchError(err.message)
    } finally {
      setActionBusy(false)
    }
  }

  const handleCancel = async (booking) => {
    const phone =
      booking.client?.rawPhone ||
      window.prompt('Ingresá tu teléfono de reserva para confirmar la cancelación:')
    if (!phone) return
    setActionBusy(true)
    setSearchError('')
    try {
      await apiFetch(
        `/api/public/bookings/${encodeURIComponent(booking.code)}/cancel`,
        {
          method: 'POST',
          body: { phone },
        }
      )
      setBookings((prev) =>
        prev.map((b) => (b.id === booking.id ? { ...b, status: 'cancelado' } : b))
      )
      setFeedback(`El turno ${booking.code} fue cancelado.`)
    } catch (err) {
      setSearchError(err.message)
    } finally {
      setActionBusy(false)
    }
  }

  const handlePayPendingDeposit = async (booking) => {
    try {
      const checkout = await apiFetch('/api/payments/checkout', {
        method: 'POST',
        body: { targetType: 'booking', targetId: booking.id, paymentMode: 'deposit' },
      })
      if (checkout.mode === 'mercadopago' && checkout.checkoutUrl) {
        window.location.href = checkout.checkoutUrl
        return
      }
      onStartSandboxCheckout(checkout, () => {
        runSearch(query || booking.code)
        setFeedback(`Pago acreditado para el turno ${booking.code}.`)
      })
    } catch (err) {
      setSearchError(err.message)
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-8 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blush-100 px-3 py-1 text-xs font-semibold text-blush-700">
          <Sparkles className="h-3.5 w-3.5" />
          Autogestión de clientas
        </span>
        <h1 className="mt-3 font-display text-3xl font-semibold text-plum-900 sm:text-4xl">
          Consultá o reprogramá tu turno
        </h1>
        <p className="mt-2 text-sm text-plum-500">
          Buscá por tu código de reserva (ej. <code className="rounded bg-blush-100 px-1.5 py-0.5 text-plum-900">ORL-4821</code>) o tu número de WhatsApp completo.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          runSearch(query)
        }}
        className="rounded-3xl border border-blush-200/80 bg-white p-5 shadow-soft sm:p-6"
      >
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-plum-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Código ORL-... o WhatsApp (ej. 1154328890)..."
              className="w-full rounded-2xl border border-blush-200 bg-ivory/60 py-3 pl-10 pr-4 text-sm text-plum-900 outline-none transition focus:border-blush-400 focus:bg-white"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="rounded-2xl bg-blush-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blush-700 disabled:opacity-50"
          >
            {searching ? 'Buscando...' : 'Buscar'}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-plum-500">
          <span>Ejemplos demo:</span>
          {['1154328890', '1162104431', 'ORL-4821'].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setQuery(sample)
                runSearch(sample)
              }}
              className="rounded-full border border-blush-200 bg-blush-50 px-2.5 py-1 font-medium text-blush-700 transition hover:bg-blush-100"
            >
              {sample}
            </button>
          ))}
        </div>
      </form>

      {searchError && (
        <div className="mt-4 flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {searchError}
        </div>
      )}

      {feedback && (
        <div className="mt-5 flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="mt-6 space-y-4">
        {bookings.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-blush-300 bg-white/70 p-10 text-center">
            <p className="text-base font-medium text-plum-900">
              Ingresá tu código o teléfono para ver tus turnos.
            </p>
            <button
              type="button"
              onClick={onGoToBook}
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-blush-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blush-700"
            >
              Reservar nuevo turno
            </button>
          </div>
        ) : (
          bookings.map((booking) => {
            const statusCfg = BOOKING_STATUSES[booking.status] || BOOKING_STATUSES.confirmado
            const canModify = !['cancelado', 'completado', 'ausente'].includes(booking.status)
            const totalPaid = (booking.paidOnline || 0) + (booking.paidInStudio || 0)

            return (
              <div
                key={booking.id}
                className="rounded-3xl border border-blush-200/80 bg-white p-5 shadow-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-blush-100 px-2.5 py-1 text-xs font-bold tracking-wide text-blush-700">
                        {booking.code}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusCfg.badge}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${statusCfg.dot}`} />
                        {statusCfg.label}
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-lg font-semibold text-plum-900">
                      {booking.client?.name}
                    </h3>
                  </div>

                  <div className="text-right">
                    <div className="text-lg font-bold text-plum-900">
                      {formatPrice(booking.totalAmount)}
                    </div>
                    <div className="text-xs text-plum-500">
                      {booking.paymentStatus === 'cubierto_pack'
                        ? 'Cubierto con Pack'
                        : `Abonado: ${formatPrice(totalPaid)}`}
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 rounded-2xl bg-ivory/80 p-3.5 text-sm sm:grid-cols-3">
                  <div className="flex items-center gap-2 text-plum-700">
                    <Calendar className="h-4 w-4 text-blush-500" />
                    <span className="capitalize">
                      {formatDisplayDate(booking.date, { short: true })}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-plum-700">
                    <Clock className="h-4 w-4 text-blush-500" />
                    <span>
                      {booking.startTime} hs · {formatDuration(booking.duration)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-plum-700">
                    <User className="h-4 w-4 text-blush-500" />
                    <span>{booking.staff?.name || 'Por asignar'}</span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {(booking.items || []).map((it) => (
                    <span
                      key={it.id}
                      className="rounded-xl border border-blush-200 bg-blush-50/70 px-3 py-1 text-xs font-medium text-plum-700"
                    >
                      {it.serviceName}
                    </span>
                  ))}
                </div>

                {canModify && (
                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-blush-100 pt-3.5">
                    {booking.status === 'pendiente_pago' && (
                      <button
                        type="button"
                        onClick={() => handlePayPendingDeposit(booking)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blush-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blush-700"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        Abonar seña ahora
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduleTarget(booking)
                        setVerifyPhone(booking.client?.rawPhone || '')
                        setNewDate(booking.date >= getTodayISO() ? booking.date : getTodayISO())
                        setNewTime('')
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-blush-200 bg-white px-3.5 py-2 text-xs font-semibold text-plum-700 transition hover:bg-blush-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Reprogramar
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleCancel(booking)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50/60 px-3.5 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancelar turno
                    </button>
                  </div>
                )}

                {rescheduleTarget?.id === booking.id && (
                  <div className="mt-4 rounded-2xl border border-blush-300 bg-blush-50/50 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-plum-900">
                        Elegí nuevo día y horario
                      </h4>
                      <button
                        type="button"
                        onClick={() => setRescheduleTarget(null)}
                        className="text-xs font-medium text-plum-500 hover:text-plum-900"
                      >
                        Cerrar
                      </button>
                    </div>

                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {dateQuickOptions.map((iso) => (
                        <button
                          key={iso}
                          type="button"
                          onClick={() => {
                            setNewDate(iso)
                            setNewTime('')
                          }}
                          className={`shrink-0 rounded-xl border px-3 py-2 text-xs font-medium capitalize transition ${
                            newDate === iso
                              ? 'border-blush-500 bg-blush-600 text-white'
                              : 'border-blush-200 bg-white text-plum-700'
                          }`}
                        >
                          {formatDisplayDate(iso, { short: true })}
                        </button>
                      ))}
                    </div>

                    {slots.length === 0 ? (
                      <div className="rounded-xl bg-white p-3 text-xs text-plum-500">
                        Sin horarios disponibles ese día con tu especialista.
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {slots.map((slot) => (
                          <button
                            key={slot.time}
                            type="button"
                            onClick={() => setNewTime(slot.time)}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                              newTime === slot.time
                                ? 'border-blush-600 bg-blush-600 text-white'
                                : 'border-blush-200 bg-white text-plum-900'
                            }`}
                          >
                            {slot.time} hs
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={!newTime || actionBusy}
                        onClick={handleConfirmReschedule}
                        className="rounded-xl bg-blush-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blush-700 disabled:opacity-40"
                      >
                        Confirmar cambio
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
