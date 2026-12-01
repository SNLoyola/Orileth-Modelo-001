import { useState, useMemo } from 'react'
import { ShoppingBag, Sparkles, Gift, Layers, Plus, Check, Package } from 'lucide-react'
import { formatPrice } from '../utils/scheduling'
import { useBrand } from '../context/BrandContext'

export function StoreView({ products, packs, onAddToCart, cartItems }) {
  const { settings } = useBrand()
  const [filter, setFilter] = useState('all') // all | PHYSICAL | VOUCHER | PACK
  const [addedId, setAddedId] = useState(null)

  const handleAdd = (entry) => {
    onAddToCart(entry)
    setAddedId(`${entry.kind}-${entry.id}`)
    setTimeout(() => setAddedId(null), 1200)
  }

  const physicalProducts = useMemo(
    () => products.filter((p) => p.type === 'PHYSICAL'),
    [products]
  )
  const vouchers = useMemo(
    () => products.filter((p) => p.type === 'VOUCHER'),
    [products]
  )

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <section className="rounded-3xl border border-blush-200/80 bg-gradient-to-br from-blush-100/80 via-white to-blush-50 p-6 shadow-soft sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blush-200 bg-white px-3 py-1 text-xs font-semibold text-blush-700">
          <ShoppingBag className="h-3.5 w-3.5" />
          Boutique & Cuponeras · {settings.studioName}
        </span>
        <h1 className="mt-3 font-display text-3xl font-semibold text-plum-900 sm:text-5xl">
          Skincare, Gift Cards & Packs de Sesiones
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-plum-700 sm:text-base">
          Llevá tu rutina profesional a casa, regalá momentos de spa o adquirí packs de sesiones con descuento para usar en tus próximos turnos.
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          {[
            { id: 'all', label: 'Todo el catálogo' },
            { id: 'PACK', label: 'Packs de Sesiones' },
            { id: 'PHYSICAL', label: 'Productos Skincare' },
            { id: 'VOUCHER', label: 'Gift Cards' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                filter === tab.id
                  ? 'border-plum-900 bg-plum-900 text-white'
                  : 'border-blush-200 bg-white text-plum-700 hover:border-blush-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* PACKS SECTION */}
      {(filter === 'all' || filter === 'PACK') && packs.length > 0 && (
        <section className="mt-8">
          <div className="mb-4 flex items-center gap-2">
            <Layers className="h-5 w-5 text-blush-600" />
            <h2 className="font-display text-2xl font-semibold text-plum-900 sm:text-3xl">
              Packs de Sesiones (Cuponeras)
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {packs.map((pk) => {
              const key = `pack-${pk.id}`
              const justAdded = addedId === key
              return (
                <div
                  key={pk.id}
                  className="flex flex-col justify-between rounded-3xl border border-blush-200/80 bg-white p-5 shadow-card"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-blush-100 px-2.5 py-0.5 text-[11px] font-bold text-blush-700">
                        {pk.sessionsCount} sesiones
                      </span>
                      <span className="text-[11px] font-medium text-plum-500">
                        Vigencia {pk.validityDays} días
                      </span>
                    </div>
                    <h3 className="mt-3 text-base font-semibold text-plum-900">
                      {pk.name}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-plum-500">
                      {pk.description}
                    </p>
                    {pk.service && (
                      <div className="mt-2.5 rounded-xl bg-ivory px-3 py-1.5 text-[11px] font-medium text-plum-700">
                        Aplica a: <strong>{pk.service.name}</strong>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-blush-100 pt-3.5">
                    <div>
                      <div className="text-lg font-bold text-plum-900">
                        {formatPrice(pk.price)}
                      </div>
                      <div className="text-[11px] text-emerald-700 font-medium">
                        {formatPrice(Math.round(pk.price / pk.sessionsCount))} por sesión
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleAdd({
                          kind: 'pack',
                          id: pk.id,
                          title: pk.name,
                          price: pk.price,
                          maxStock: 10,
                        })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition ${
                        justAdded ? 'bg-emerald-600' : 'bg-blush-600 hover:bg-blush-700'
                      }`}
                    >
                      {justAdded ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      {justAdded ? 'Agregado' : 'Agregar'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* PHYSICAL PRODUCTS */}
      {(filter === 'all' || filter === 'PHYSICAL') && physicalProducts.length > 0 && (
        <section className="mt-10">
          <div className="mb-4 flex items-center gap-2">
            <Package className="h-5 w-5 text-blush-600" />
            <h2 className="font-display text-2xl font-semibold text-plum-900 sm:text-3xl">
              Productos de Gabinete & Skincare
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {physicalProducts.map((prd) => {
              const outOfStock = prd.stock <= 0
              const inCart =
                cartItems.find((c) => c.kind === 'product' && c.id === prd.id)?.quantity || 0
              const key = `product-${prd.id}`
              const justAdded = addedId === key

              return (
                <div
                  key={prd.id}
                  className="flex flex-col justify-between rounded-3xl border border-blush-200/80 bg-white p-5 shadow-card"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-ivory px-2.5 py-0.5 text-[11px] font-semibold text-plum-700 border border-blush-200">
                        {prd.category}
                      </span>
                      {outOfStock ? (
                        <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                          Agotado
                        </span>
                      ) : prd.stock <= 5 ? (
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          Últimas {prd.stock} u.
                        </span>
                      ) : (
                        <span className="text-[11px] text-plum-500">
                          Stock: {prd.stock} u.
                        </span>
                      )}
                    </div>
                    <h3 className="mt-3 text-base font-semibold text-plum-900">
                      {prd.name}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-plum-500">
                      {prd.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-blush-100 pt-3.5">
                    <div className="text-lg font-bold text-plum-900">
                      {formatPrice(prd.price)}
                    </div>
                    <button
                      type="button"
                      disabled={outOfStock || inCart >= prd.stock}
                      onClick={() =>
                        handleAdd({
                          kind: 'product',
                          id: prd.id,
                          title: prd.name,
                          price: prd.price,
                          maxStock: prd.stock,
                        })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        justAdded ? 'bg-emerald-600' : 'bg-plum-900 hover:bg-plum-700'
                      }`}
                    >
                      {justAdded ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      {outOfStock
                        ? 'Sin stock'
                        : justAdded
                        ? 'Agregado'
                        : 'Agregar'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* VOUCHERS */}
      {(filter === 'all' || filter === 'VOUCHER') && vouchers.length > 0 && (
        <section className="mt-10">
          <div className="mb-4 flex items-center gap-2">
            <Gift className="h-5 w-5 text-blush-600" />
            <h2 className="font-display text-2xl font-semibold text-plum-900 sm:text-3xl">
              Gift Cards & Vouchers para Regalar
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {vouchers.map((v) => {
              const key = `product-${v.id}`
              const justAdded = addedId === key
              return (
                <div
                  key={v.id}
                  className="flex flex-col justify-between rounded-3xl border border-blush-300 bg-gradient-to-br from-blush-50 to-white p-6 shadow-card"
                >
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-blush-100 px-3 py-1 text-[11px] font-bold text-blush-700">
                      <Sparkles className="h-3 w-3" />
                      Voucher Digital
                    </div>
                    <h3 className="mt-3 font-display text-2xl font-semibold text-plum-900">
                      {v.name}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-plum-600">
                      {v.description}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-blush-200/60 pt-4">
                    <div className="text-xl font-bold text-plum-900">
                      {formatPrice(v.price)}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleAdd({
                          kind: 'product',
                          id: v.id,
                          title: v.name,
                          price: v.price,
                          maxStock: v.stock,
                        })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition ${
                        justAdded ? 'bg-emerald-600' : 'bg-blush-600 hover:bg-blush-700'
                      }`}
                    >
                      {justAdded ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      {justAdded ? 'Agregado' : 'Regalar / Comprar'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
