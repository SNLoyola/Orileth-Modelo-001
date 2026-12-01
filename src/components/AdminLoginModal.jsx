import { useState } from 'react'
import { Lock, Sparkles, ShieldCheck, ArrowRight, UserCog, Users, Scissors } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useBrand } from '../context/BrandContext'

export function AdminLoginView() {
  const { login, demoLogin } = useAuth()
  const { settings } = useBrand()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email, password)
    } catch (err) {
      setError(err.message || 'No pudimos iniciar sesión.')
    } finally {
      setLoading(false)
    }
  }

  const handleDemo = async (role) => {
    setError('')
    setLoading(true)
    try {
      await demoLogin(role)
    } catch (err) {
      setError(err.message || 'No se pudo iniciar la sesión demo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10 pb-24 sm:px-6">
      <div className="rounded-3xl border border-blush-200 bg-white p-6 shadow-soft sm:p-8">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blush-100 text-blush-700">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-3 font-display text-3xl font-semibold text-plum-900">
            Acceso del Equipo
          </h1>
          <p className="mt-1 text-xs text-plum-500">
            Ingresá al panel privado de <strong>{settings.studioName}</strong>
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-plum-700">
              Email corporativo
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="duena@orileth.com"
              className="w-full rounded-2xl border border-blush-200 bg-ivory/60 px-3.5 py-2.5 text-sm outline-none focus:border-blush-400 focus:bg-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-plum-700">
              Contraseña
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-2xl border border-blush-200 bg-ivory/60 px-3.5 py-2.5 text-sm outline-none focus:border-blush-400 focus:bg-white"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-plum-900 py-3 text-sm font-semibold text-white transition hover:bg-plum-700 disabled:opacity-50"
          >
            {loading ? 'Ingresando...' : 'Iniciar sesión'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        {settings.demoModeEnabled && (
          <div className="mt-6 border-t border-blush-100 pt-5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-blush-700">
              <Sparkles className="h-3.5 w-3.5" />
              Acceso rápido para demostración (Modo Demo activo)
            </div>
            <p className="mt-1 text-[11px] text-plum-500">
              Probá los distintos niveles de permisos (desactivable desde Configuración):
            </p>
            <div className="mt-3 grid gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemo('OWNER')}
                className="flex items-center justify-between rounded-2xl border border-blush-200 bg-blush-50/70 px-3.5 py-2.5 text-left text-xs transition hover:bg-blush-100"
              >
                <span className="flex items-center gap-2 font-semibold text-plum-900">
                  <UserCog className="h-4 w-4 text-blush-600" />
                  Dueña (Acceso total + Marca + Caja)
                </span>
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemo('RECEPTION')}
                className="flex items-center justify-between rounded-2xl border border-blush-200 bg-ivory px-3.5 py-2.5 text-left text-xs transition hover:bg-blush-50"
              >
                <span className="flex items-center gap-2 font-semibold text-plum-900">
                  <Users className="h-4 w-4 text-plum-600" />
                  Recepción (Agenda, Caja, Stock)
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-plum-400" />
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemo('SPECIALIST')}
                className="flex items-center justify-between rounded-2xl border border-blush-200 bg-ivory px-3.5 py-2.5 text-left text-xs transition hover:bg-blush-50"
              >
                <span className="flex items-center gap-2 font-semibold text-plum-900">
                  <Scissors className="h-4 w-4 text-plum-600" />
                  Especialista (Solo su propia agenda)
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-plum-400" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
