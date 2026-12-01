import { useState } from 'react'
import { KeyRound, X, CheckCircle2 } from 'lucide-react'
import { apiFetch } from '../api/client'

export function ChangePasswordModal({ isOpen, onClose, onChanged }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  if (!isOpen) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (newPassword.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Las contraseñas nuevas no coinciden.')
      return
    }

    setSaving(true)
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      onChanged?.()
      onClose()
    } catch (err) {
      setError(err.message || 'No se pudo cambiar la contraseña.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-plum-900/45 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-blush-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-display text-2xl font-semibold text-plum-900">
            <KeyRound className="h-5 w-5 text-blush-600" />
            Cambiar mi contraseña
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-plum-500 hover:bg-blush-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-plum-700">
              Contraseña actual
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-sm outline-none focus:border-blush-400"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-plum-700">
              Nueva contraseña (mín. 8 caracteres)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-sm outline-none focus:border-blush-400"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-plum-700">
              Repetir nueva contraseña
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-sm outline-none focus:border-blush-400"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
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
              <CheckCircle2 className="h-3.5 w-3.5" />
              {saving ? 'Guardando...' : 'Actualizar clave'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
