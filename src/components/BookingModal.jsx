import { useState, useMemo, useEffect } from 'react'
import { X, AlertTriangle, Clock, Trash2, Banknote } from 'lucide-react'
import { BOOKING_STATUSES } from '../data/themes'
import { apiFetch } from '../api/client'
import { formatPrice, getServicesSummary, getTodayISO } from '../utils/scheduling'

export function BookingModal({
  isOpen,
  initialData,
  services,
  staff,
  userPermissions = [],
  onClose,
  onSaved,
}) {
  const activeServices = useMemo(() => services.filter((s) => s.active), [services])

  const [serviceIds, setServiceIds] = useState([])
  const [staffId, setStaffId] = useState('')
  const [date, setDate] = useState(getTodayISO())
  const [startTime, setStartTime] = useState('10:00')
  const [clientName, setClientName] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState('confirmado')
  const [source, setSource] = useState('recepcion')

  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState('manual_cash')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen) return
    const d = initialData || {}
    const initSrvIds = d.items?.length
      ? d.items.map((i) => i.serviceId)
      : d.serviceIds?.length
      ? d.serviceIds
      : [activeServices[0]?.id].filter(Boolean)

    setServiceIds(initSrvIds)
    setStaffId(d.staffId || staff.find((s) => s.active)?.id || '')
    setDate(d.date || getTodayISO())
    setStartTime(d.startTime || '10:00')
    setClientName(d.client?.name || d.clientName || '')
    setClientPhone(d.client?.rawPhone || d.clientPhone || '')
    setClientEmail(d.client?.email || d.clientEmail || '')
    setNotes(d.notes || '')
    setStatus(d.status || 'confirmado')
    setSource(d.source || 'recepcion')
    setError('')

    if (d.id) {
      const paid = (d.paidOnline || 0) + (d.paidInStudio || 0)
      const pending = Math.max(0, (d.totalAmount || 0) - paid)
      setPayAmount(pending > 0 ? String(pending) : '')
    } else {
      setPayAmount('')
    }
  }, [isOpen, initialData, activeServices, staff])

  const summary = useMemo(
    () => getServicesSummary(serviceIds, services),
    [serviceIds, services]
  )

  if (!isOpen) return null

  const isEditing = Boolean(initialData?.id)
  const canTakeMoney = userPermissions.includes('cashflow.view')
  const canDelete = userPermissions.includes('agenda.all')

  const toggleService = (id) => {
    setServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      if (isEditing) {
        await apiFetch(`/api/admin/bookings/${initialData.id}`, {
          method: 'PATCH',
          body: {
            date,
            startTime,
            staffId,
            status,
            notes,
            serviceIds,
          },
        })
      } else {
        await apiFetch('/api/admin/bookings', {
          method: 'POST',
          body: {
            serviceIds,
            staffId,
            date,
            startTime,
            clientName,
            clientPhone,
            clientEmail,
            notes,
            status,
            source,
          },
        })
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(err.message || 'No se pudo guardar el turno.')
    } finally {
      setSaving(false)
    }
  }

  const handleManualPayment = async () => {
    if (!initialData?.id || !Number(payAmount)) return
    setSaving(true)
    setError('')
    try {
      await apiFetch(`/api/admin/bookings/${initialData.id}/manual-payment`, {
        method: 'POST',
        body: {
          amount: Math.round(Number(payAmount)),
          method: payMethod,
        },
      })
      onSaved()
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!initialData?.id) return
    setSaving(true)
    try {
      await apiFetch(`/api/admin/bookings/${initialData.id}`, { method: 'DELETE' })
      onSaved()
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-plum-900/45 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-blush-200 bg-white shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-blush-100 bg-white/95 px-6 py-4 backdrop-blur">
          <div>
            <h3 className="font-display text-2xl font-semibold text-plum-900">
              {isEditing ? `Turno ${initialData.code}` : 'Nuevo turno en agenda'}
            </h3>
            <p className="text-xs text-plum-500">
              {isEditing
                ? `Clienta: ${clientName} (${clientPhone})`
                : 'Carga rápida para recepción o WhatsApp'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-plum-500 hover:bg-blush-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {!isEditing && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-plum-700">
                  Nombre de la clienta *
                </label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-sm outline-none focus:border-blush-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-plum-700">
                  WhatsApp / Teléfono *
                </label>
                <input
                  type="tel"
                  required
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-sm outline-none focus:border-blush-400"
                />
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">Fecha *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">Hora inicio *</label>
              <input
                type="time"
                required
                step="900"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">Especialista *</label>
              <select
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-sm outline-none"
              >
                {staff.filter((s) => s.active).map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-semibold text-plum-700">Tratamientos *</label>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blush-700">
                <Clock className="h-3.5 w-3.5" />
                {summary.totalDuration} min · {formatPrice(summary.totalPrice)}
              </span>
            </div>
            <div className="grid max-h-40 gap-2 overflow-y-auto rounded-2xl border border-blush-100 bg-ivory/50 p-2.5 sm:grid-cols-2">
              {services.map((srv) => {
                const checked = serviceIds.includes(srv.id)
                return (
                  <label
                    key={srv.id}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      checked
                        ? 'border-blush-400 bg-blush-50 text-plum-900'
                        : 'border-transparent bg-white text-plum-700'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleService(srv.id)}
                      />
                      <span className="truncate font-medium">{srv.name}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-plum-500">{srv.duration}m</span>
                  </label>
                )
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">Estado</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-sm outline-none"
              >
                {Object.values(BOOKING_STATUSES).map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">Canal</label>
              <select
                value={source}
                disabled={isEditing}
                onChange={(e) => setSource(e.target.value)}
                className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-sm outline-none disabled:opacity-60"
              >
                <option value="recepcion">Recepción</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="web">Web</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-plum-700">Notas de cabina</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-sm outline-none"
            />
          </div>

          {/* Manual payment box in studio */}
          {isEditing && canTakeMoney && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-bold text-emerald-900">
                  <Banknote className="h-4 w-4 text-emerald-700" />
                  Registrar cobro en el local
                </span>
                <span className="text-emerald-800">
                  Online: {formatPrice(initialData.paidOnline)} · Local: {formatPrice(initialData.paidInStudio)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="number"
                  min="1"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="Monto $"
                  className="w-32 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold outline-none"
                />
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs outline-none"
                >
                  <option value="manual_cash">Efectivo</option>
                  <option value="manual_transfer">Transferencia</option>
                  <option value="manual_card">Tarjeta / Posnet</option>
                </select>
                <button
                  type="button"
                  disabled={saving || !payAmount}
                  onClick={handleManualPayment}
                  className="rounded-xl bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
                >
                  Acreditar cobro
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-blush-100 pt-4">
            {isEditing && canDelete ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-blush-200 px-4 py-2 text-xs font-semibold text-plum-700 hover:bg-ivory"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-blush-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blush-700 disabled:opacity-50"
              >
                {saving ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Agendar turno'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
