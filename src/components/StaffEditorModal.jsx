import { useState, useEffect } from 'react'
import { X, Clock, CalendarDays, Check } from 'lucide-react'
import { CATEGORIES } from '../data/themes'
import { apiFetch } from '../api/client'

const WEEKDAYS = [
  { id: 1, label: 'Lun' },
  { id: 2, label: 'Mar' },
  { id: 3, label: 'Mié' },
  { id: 4, label: 'Jue' },
  { id: 5, label: 'Vie' },
  { id: 6, label: 'Sáb' },
  { id: 0, label: 'Dom' },
]

const COLOR_BADGES = [
  { label: 'Rosa', value: 'bg-blush-200 text-blush-700' },
  { label: 'Ámbar', value: 'bg-amber-100 text-amber-800' },
  { label: 'Lavanda', value: 'bg-purple-100 text-purple-800' },
  { label: 'Salvia', value: 'bg-emerald-100 text-emerald-800' },
  { label: 'Ciruela', value: 'bg-plum-900 text-white' },
]

export const QUARTER_HOUR_OPTIONS = (() => {
  const opts = []
  for (let h = 7; h <= 22; h++) {
    for (const m of [0, 15, 30, 45]) {
      if (h === 22 && m > 0) continue
      opts.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)
    }
  }
  return opts
})()

export function StaffEditorModal({ isOpen, initialStaff, onClose, onSaved }) {
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setError('')
    const s = initialStaff || {}
    setForm({
      id: s.id || undefined,
      linkUserId: s.linkUserId || undefined,
      name: s.name || '',
      roleTitle: s.roleTitle || '',
      bio: s.bio || '',
      initials: s.initials || '',
      colorBadge: s.colorBadge || COLOR_BADGES[0].value,
      categories: s.categories?.length ? s.categories : ['facial'],
      workDays: Array.isArray(s.workDays) ? s.workDays : [1, 2, 3, 4, 5],
      startHour: s.startHour || '09:00',
      endHour: s.endHour || '18:00',
      breakStart: s.breakStart || '',
      breakEnd: s.breakEnd || '',
      active: s.active ?? true,
    })
  }, [isOpen, initialStaff])

  if (!isOpen || !form) return null

  const toggleDay = (dayId) => {
    setForm((prev) => {
      const exists = prev.workDays.includes(dayId)
      const next = exists
        ? prev.workDays.filter((d) => d !== dayId)
        : [...prev.workDays, dayId].sort()
      return { ...prev, workDays: next }
    })
  }

  const toggleCategory = (catId) => {
    setForm((prev) => {
      const exists = prev.categories.includes(catId)
      const next = exists
        ? prev.categories.filter((c) => c !== catId)
        : [...prev.categories, catId]
      return { ...prev, categories: next }
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (form.categories.length === 0) {
      setError('Seleccioná al menos un área de tratamiento.')
      return
    }
    if (form.startHour >= form.endHour) {
      setError('La hora de salida debe ser posterior a la hora de entrada.')
      return
    }
    if ((form.breakStart && !form.breakEnd) || (!form.breakStart && form.breakEnd)) {
      setError('Completá inicio y fin de descanso, o dejá ambos en "Sin descanso".')
      return
    }
    if (form.breakStart && form.breakEnd && form.breakStart >= form.breakEnd) {
      setError('El fin del descanso debe ser posterior al inicio.')
      return
    }

    const computedInitials =
      form.initials.trim() ||
      form.name
        .trim()
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()

    setSaving(true)
    try {
      await apiFetch('/api/admin/staff', {
        method: 'POST',
        body: {
          ...form,
          initials: computedInitials,
          breakStart: form.breakStart || null,
          breakEnd: form.breakEnd || null,
        },
      })
      onSaved()
      onClose()
    } catch (err) {
      setError(err.message || 'No se pudo guardar el perfil.')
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
              {form.id ? `Configurar · ${form.name}` : 'Nueva Especialista / Agenda'}
            </h3>
            <p className="text-xs text-plum-500">
              Días laborales, horarios en intervalos de 15 min y especialidades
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

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">
                Nombre y apellido *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-sm outline-none focus:border-blush-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">
                Rol / Título *
              </label>
              <input
                type="text"
                required
                placeholder="Ej. Cosmiatra & Especialista Facial"
                value={form.roleTitle}
                onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
                className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-sm outline-none focus:border-blush-400"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-plum-700">
              Reseña / Bio breve
            </label>
            <input
              type="text"
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              placeholder="Visible para las clientas al elegir especialista"
              className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-sm outline-none focus:border-blush-400"
            />
          </div>

          {/* Workdays */}
          <div className="rounded-2xl border border-blush-100 bg-ivory/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-plum-900">
                <CalendarDays className="h-4 w-4 text-blush-600" />
                Días laborales
              </span>
              <div className="flex gap-1.5">
                {[
                  { label: 'Lun–Vie', days: [1, 2, 3, 4, 5] },
                  { label: 'Mar–Sáb', days: [2, 3, 4, 5, 6] },
                  { label: 'Lun–Sáb', days: [1, 2, 3, 4, 5, 6] },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setForm({ ...form, workDays: preset.days })}
                    className="rounded-lg border border-blush-200 bg-white px-2 py-0.5 text-[11px] font-medium text-plum-700 hover:bg-blush-50"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((d) => {
                const active = form.workDays.includes(d.id)
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => toggleDay(d.id)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                      active
                        ? 'border-blush-600 bg-blush-600 text-white shadow-sm'
                        : 'border-blush-200 bg-white text-plum-600 hover:border-blush-400'
                    }`}
                  >
                    {d.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Hours in 15-min intervals */}
          <div className="rounded-2xl border border-blush-100 bg-ivory/60 p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-plum-900">
              <Clock className="h-4 w-4 text-blush-600" />
              Horarios de trabajo y descanso (intervalos de 15 min)
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-plum-700">
                  Entrada
                </label>
                <select
                  value={form.startHour}
                  onChange={(e) => setForm({ ...form, startHour: e.target.value })}
                  className="w-full rounded-xl border border-blush-200 bg-white px-3 py-2 text-xs font-semibold"
                >
                  {QUARTER_HOUR_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t} hs
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-plum-700">
                  Salida
                </label>
                <select
                  value={form.endHour}
                  onChange={(e) => setForm({ ...form, endHour: e.target.value })}
                  className="w-full rounded-xl border border-blush-200 bg-white px-3 py-2 text-xs font-semibold"
                >
                  {QUARTER_HOUR_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t} hs
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-plum-700">
                  Inicio descanso
                </label>
                <select
                  value={form.breakStart}
                  onChange={(e) => setForm({ ...form, breakStart: e.target.value })}
                  className="w-full rounded-xl border border-blush-200 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="">Sin descanso</option>
                  {QUARTER_HOUR_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t} hs
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-plum-700">
                  Fin descanso
                </label>
                <select
                  value={form.breakEnd}
                  onChange={(e) => setForm({ ...form, breakEnd: e.target.value })}
                  className="w-full rounded-xl border border-blush-200 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="">Sin descanso</option>
                  {QUARTER_HOUR_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t} hs
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Categories */}
          <div>
            <div className="mb-2 text-xs font-semibold text-plum-700">
              Áreas / servicios que realiza *
            </div>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => {
                const active = form.categories.includes(cat.id)
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-plum-900 bg-plum-900 text-white'
                        : 'border-blush-200 bg-white text-plum-700 hover:border-blush-400'
                    }`}
                  >
                    {cat.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-blush-100 pt-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-plum-700">Color:</span>
              {COLOR_BADGES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setForm({ ...form, colorBadge: c.value })}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${c.value} ${
                    form.colorBadge === c.value ? 'ring-2 ring-plum-900' : 'opacity-70'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-plum-800">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
              />
              Especialista activa en agenda
            </label>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-blush-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-blush-200 px-4 py-2 text-xs font-semibold text-plum-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blush-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blush-700 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {saving ? 'Guardando...' : 'Guardar configuración'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
