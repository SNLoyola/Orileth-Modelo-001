import { useState, useEffect, useCallback } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  MapPin,
  Clock,
  Instagram,
  Phone,
} from 'lucide-react'
import { BrandProvider, useBrand } from './context/BrandContext'
import { useTurneroStore } from './hooks/useTurneroStore'
import { Header } from './components/Header'
import { ClientBookingView } from './components/ClientBookingView'
import { StoreView } from './components/StoreView'
import { MyBookingsView } from './components/MyBookingsView'
import { CartDrawer } from './components/CartDrawer'
import { SandboxCheckoutModal } from './components/SandboxCheckoutModal'

function PublicAppContent() {
  const {
    loading,
    apiError,
    settings,
    services,
    staff,
    packs,
    products,
    blocks,
    refreshBootstrap,
  } = useTurneroStore()

  const { settings: brand } = useBrand()

  const [activeTab, setActiveTab] = useState('reservar')
  const [lookupCode, setLookupCode] = useState('')
  const [cartOpen, setCartOpen] = useState(false)
  const [cartItems, setCartItems] = useState([])
  const [sandboxState, setSandboxState] = useState(null)
  const [paymentReturnBanner, setPaymentReturnBanner] = useState(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const payStatus = params.get('payment')
    const code = params.get('code')
    if (payStatus) {
      setPaymentReturnBanner({ status: payStatus, code })
      if (code) setLookupCode(code)
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [])

  const handleAddToCart = useCallback((entry) => {
    setCartItems((prev) => {
      const idx = prev.findIndex((i) => i.kind === entry.kind && i.id === entry.id)
      if (idx >= 0) {
        const next = [...prev]
        const cur = next[idx]
        if (cur.quantity < cur.maxStock) {
          next[idx] = { ...cur, quantity: cur.quantity + 1 }
        }
        return next
      }
      return [...prev, { ...entry, quantity: 1 }]
    })
  }, [])

  const handleUpdateCartQty = useCallback((kind, id, qty) => {
    if (qty <= 0) {
      setCartItems((prev) => prev.filter((i) => !(i.kind === kind && i.id === id)))
      return
    }
    setCartItems((prev) =>
      prev.map((i) =>
        i.kind === kind && i.id === id
          ? { ...i, quantity: Math.min(qty, i.maxStock) }
          : i
      )
    )
  }, [])

  const handleRemoveCartItem = useCallback((kind, id) => {
    setCartItems((prev) => prev.filter((i) => !(i.kind === kind && i.id === id)))
  }, [])

  const startSandboxCheckout = useCallback((checkout, onSuccess) => {
    setSandboxState({ checkout, onSuccess })
  }, [])

  const cartCount = cartItems.reduce((sum, i) => sum + i.quantity, 0)
  const hasStickyBookingBar = activeTab === 'reservar'

  return (
    <BrandProvider settings={settings}>
      <div className="min-h-screen flex flex-col overflow-x-hidden bg-ivory text-plum-900">
        <Header
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          cartCount={cartCount}
          onOpenCart={() => setCartOpen(true)}
        />

        {paymentReturnBanner && (
          <div className="mx-auto mt-4 w-full max-w-4xl px-4">
            <div
              className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium ${
                paymentReturnBanner.status === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  {paymentReturnBanner.status === 'success'
                    ? `¡Pago aprobado! Tu código es ${paymentReturnBanner.code || ''}.`
                    : `Estado del pago: ${paymentReturnBanner.status}.`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPaymentReturnBanner(null)}
                className="font-bold underline"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}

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
          {loading && services.length === 0 && !apiError ? (
            <div className="py-20 text-center text-sm text-plum-500">
              Cargando {brand.studioName}...
            </div>
          ) : (
            <>
              {activeTab === 'reservar' && (
                <ClientBookingView
                  services={services}
                  staff={staff}
                  blocks={blocks}
                  onBookingCreated={(bk) => setLookupCode(bk.code)}
                  onStartSandboxCheckout={startSandboxCheckout}
                  onGoToMyBookings={() => setActiveTab('mis-turnos')}
                />
              )}

              {activeTab === 'tienda' && (
                <StoreView
                  products={products}
                  packs={packs}
                  cartItems={cartItems}
                  onAddToCart={handleAddToCart}
                />
              )}

              {activeTab === 'mis-turnos' && (
                <MyBookingsView
                  initialCode={lookupCode}
                  onStartSandboxCheckout={startSandboxCheckout}
                  onGoToBook={() => setActiveTab('reservar')}
                />
              )}
            </>
          )}
        </main>

        {/* Well-delimited public footer across mobile, tablet and desktop */}
        <footer
          className={`mt-10 border-t-2 border-blush-200 bg-white pt-8 ${
            hasStickyBookingBar
              ? 'pb-36 md:pb-24 lg:pb-10'
              : 'pb-24 md:pb-10'
          }`}
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-6 rounded-3xl border border-blush-100 bg-ivory/70 p-6 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <div className="font-display text-2xl font-semibold text-plum-900">
                  {brand.studioName}
                </div>
                <p className="mt-1 text-xs text-plum-600">{brand.tagline}</p>
              </div>

              <div className="space-y-2 text-xs text-plum-700">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-blush-600" />
                  <span>{brand.address}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 shrink-0 text-blush-600" />
                  <span>Lunes a Sábados · 09:00 a 19:00 hs</span>
                </div>
              </div>

              <div className="space-y-2 text-xs text-plum-700">
                {brand.whatsappPhone && (
                  <a
                    href={`https://wa.me/${brand.whatsappPhone.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 font-medium text-plum-900 hover:text-blush-700"
                  >
                    <Phone className="h-4 w-4 shrink-0 text-blush-600" />
                    <span>WhatsApp: {brand.whatsappPhone}</span>
                  </a>
                )}
                {brand.instagramHandle && (
                  <div className="flex items-center gap-2">
                    <Instagram className="h-4 w-4 shrink-0 text-blush-600" />
                    <span>{brand.instagramHandle}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 text-center text-[11px] text-plum-500">
              © {new Date().getFullYear()} {brand.studioName} · Turnos y Boutique Online
            </div>
          </div>
        </footer>

        <CartDrawer
          isOpen={cartOpen}
          items={cartItems}
          onClose={() => setCartOpen(false)}
          onUpdateQty={handleUpdateCartQty}
          onRemoveItem={handleRemoveCartItem}
          onClearCart={() => setCartItems([])}
          onStartSandboxCheckout={startSandboxCheckout}
          onOrderPaid={refreshBootstrap}
        />

        <SandboxCheckoutModal
          checkout={sandboxState?.checkout}
          onClose={() => setSandboxState(null)}
          onSuccess={() => {
            const cb = sandboxState?.onSuccess
            setSandboxState(null)
            refreshBootstrap()
            cb?.()
          }}
        />
      </div>
    </BrandProvider>
  )
}

export default function App() {
  return <PublicAppContent />
}
