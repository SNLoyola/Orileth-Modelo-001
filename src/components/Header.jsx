import {
  Sparkles,
  CalendarHeart,
  SearchCheck,
  ShoppingBag,
  ShoppingCart,
} from 'lucide-react'
import { useBrand } from '../context/BrandContext'

export function Header({
  activeTab,
  onChangeTab,
  cartCount,
  onOpenCart,
}) {
  const { settings } = useBrand()

  const navItems = [
    { id: 'reservar', label: 'Reservar', fullLabel: 'Reservar Turno', icon: CalendarHeart },
    { id: 'tienda', label: 'Tienda', fullLabel: 'Tienda & Packs', icon: ShoppingBag },
    { id: 'mis-turnos', label: 'Mis Turnos', fullLabel: 'Mis Turnos', icon: SearchCheck },
  ]

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-blush-200/80 bg-ivory/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => onChangeTab('reservar')}
            className="flex items-center gap-3 text-left group min-w-0"
          >
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.studioName}
                className="h-10 w-10 rounded-2xl object-cover border border-blush-200"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blush-400 to-blush-600 text-white shadow-sm transition-transform group-hover:scale-105">
                <Sparkles className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate font-display text-xl sm:text-2xl font-semibold leading-none tracking-tight text-plum-900">
                {settings.studioName}
              </div>
              <div className="mt-0.5 truncate text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.14em] text-plum-500">
                {settings.tagline}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2">
            {/* Desktop & Tablet navigation (public client tabs only) */}
            <nav
              aria-label="Navegación principal"
              className="hidden md:flex items-center gap-1 rounded-2xl bg-blush-100/80 p-1 border border-blush-200/70"
            >
              {navItems.map((item) => {
                const Icon = item.icon
                const active = activeTab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeTab(item.id)}
                    className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs lg:text-sm font-medium transition-all ${
                      active
                        ? 'bg-white text-plum-900 shadow-sm'
                        : 'text-plum-700 hover:bg-white/60 hover:text-plum-900'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-blush-600' : 'text-plum-500'}`} />
                    <span>{item.fullLabel}</span>
                  </button>
                )
              })}
            </nav>

            <button
              type="button"
              onClick={onOpenCart}
              aria-label="Abrir carrito"
              className="relative flex items-center gap-2 rounded-2xl border border-blush-200 bg-white px-3.5 py-2 text-xs font-semibold text-plum-900 shadow-sm transition hover:bg-blush-50"
            >
              <ShoppingCart className="h-4 w-4 text-blush-600" />
              <span className="hidden sm:inline">Carrito</span>
              {cartCount > 0 && (
                <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-blush-600 px-1.5 text-[11px] font-bold text-white">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation (3 clean client tabs) */}
      <nav
        aria-label="Navegación móvil"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-blush-200 bg-white/95 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-3 px-2 py-1.5">
          {navItems.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                  active ? 'text-blush-600 bg-blush-50' : 'text-plum-500'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </>
  )
}
