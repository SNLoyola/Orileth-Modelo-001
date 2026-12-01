import { AlertCircle, ExternalLink, RefreshCw, Shield, Sparkles } from 'lucide-react'
import { BrandProvider, useBrand } from './context/BrandContext'
import { AuthProvider, useAuth } from './context/AuthContext'
import { useTurneroStore } from './hooks/useTurneroStore'
import { AdminLoginView } from './components/AdminLoginModal'
import { AdminPanelView } from './components/AdminPanelView'

function AdminShell() {
  const { loading, apiError, settings, refreshBootstrap } = useTurneroStore()
  const { user, authLoading } = useAuth()
  const { settings: brand } = useBrand()

  return (
    <BrandProvider settings={settings}>
      <div className="min-h-screen flex flex-col overflow-x-hidden bg-ivory text-plum-900">
        <header className="sticky top-0 z-30 border-b border-blush-200/80 bg-white/95 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-plum-900 text-white shadow-sm">
                <Shield className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="truncate font-display text-xl sm:text-2xl font-semibold leading-none text-plum-900">
                  {brand.studioName}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-blush-600">
                  <Sparkles className="h-3 w-3" />
                  Portal Privado de Gestión
                </div>
              </div>
            </div>

            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-2xl border border-blush-200 bg-ivory px-3.5 py-2 text-xs font-semibold text-plum-800 transition hover:bg-blush-50"
            >
              <span>Ver sitio de clientas</span>
              <ExternalLink className="h-3.5 w-3.5 text-blush-600" />
            </a>
          </div>
        </header>

        {apiError && (
          <div className="mx-auto mt-6 w-full max-w-3xl px-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div>
                  <div className="font-bold">Backend / PostgreSQL desconectado</div>
                  <p className="mt-0.5 text-xs">{apiError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={refreshBootstrap}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-800 px-3.5 py-2 text-xs font-semibold text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reintentar
              </button>
            </div>
          </div>
        )}

        <main className="flex-1">
          {authLoading || (loading && !settings) ? (
            <div className="py-20 text-center text-sm text-plum-500">
              Cargando portal de gestión...
            </div>
          ) : user ? (
            <AdminPanelView onBootstrapRefresh={() => refreshBootstrap({ silent: true })} />
          ) : (
            <AdminLoginView />
          )}
        </main>

        <footer className="mt-8 border-t-2 border-blush-200 bg-white py-5 text-center text-xs text-plum-500">
          <div className="mx-auto max-w-7xl px-4">
            {brand.studioName} · Acceso privado para equipo y administración
          </div>
        </footer>
      </div>
    </BrandProvider>
  )
}

export default function AdminApp() {
  return (
    <AuthProvider>
      <AdminShell />
    </AuthProvider>
  )
}
