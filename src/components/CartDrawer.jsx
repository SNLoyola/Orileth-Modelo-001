import { useState } from 'react'
import {
  X,
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  ArrowRight,
  CheckCircle2,
  MapPin,
  Truck,
} from 'lucide-react'
import { apiFetch } from '../api/client'
import { formatPrice } from '../utils/scheduling'
import { useBrand } from '../context/BrandContext'

export function CartDrawer({
  isOpen,
  items,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onStartSandboxCheckout,
  onOrderPaid,
}) {
  const { settings } = useBrand()
  const [clientName, setClientName] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [deliveryType, setDeliveryType] = useState('PICKUP')
  const [shippingAddress, setShippingAddress] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [paidOrder, setPaidOrder] = useState(null)

  if (!isOpen) return null

  const total = items.reduce((sum, it) => sum + it.price * it.quantity, 0)

  const handleCheckout = async (e) => {
    e.preventDefault()
    setError('')
    if (items.length === 0) return
    setSubmitting(true)

    try {
      const orderResp = await apiFetch('/api/public/orders', {
        method: 'POST',
        body: {
          items: items.map((it) => ({
            kind: it.kind,
            id: it.id,
            quantity: it.quantity,
          })),
          clientName,
          clientPhone,
          clientEmail,
          deliveryType,
          shippingAddress: deliveryType === 'DELIVERY' ? shippingAddress : '',
        },
      })

      const order = orderResp.order
      const checkout = await apiFetch('/api/payments/checkout', {
        method: 'POST',
        body: {
          targetType: 'order',
          targetId: order.id,
          paymentMode: 'full',
        },
      })

      if (checkout.mode === 'mercadopago' && checkout.checkoutUrl) {
        onClearCart()
        window.location.href = checkout.checkoutUrl
        return
      }

      onStartSandboxCheckout(checkout, () => {
        onClearCart()
        setPaidOrder(order)
        onOrderPaid?.()
      })
    } catch (err) {
      setError(err.message || 'No pudimos iniciar el cobro.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-plum-900/40 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-blush-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-blush-600" />
            <h2 className="font-display text-2xl font-semibold text-plum-900">
              Tu Carrito
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setPaidOrder(null)
              onClose()
            }}
            className="rounded-xl p-1.5 text-plum-500 hover:bg-blush-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {paidOrder ? (
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50/60 p-6 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
              <h3 className="mt-3 font-display text-2xl font-semibold text-plum-900">
                ¡Compra confirmada!
              </h3>
              <p className="mt-1 text-xs text-plum-600">
                Orden <strong>{paidOrder.code}</strong> acreditada correctamente. Si compraste un Pack de sesiones, ya quedó disponible con tu número de WhatsApp.
              </p>
              <button
                type="button"
                onClick={() => {
                  setPaidOrder(null)
                  onClose()
                }}
                className="mt-5 w-full rounded-2xl bg-plum-900 py-2.5 text-xs font-semibold text-white"
              >
                Seguir navegando
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center text-sm text-plum-500">
              Tu carrito está vacío. Agregá productos de skincare, vouchers o packs de sesiones desde la tienda.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="space-y-3">
                {items.map((it) => (
                  <div
                    key={`${it.kind}-${it.id}`}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-blush-100 bg-ivory/70 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-plum-900">
                        {it.title}
                      </div>
                      <div className="mt-0.5 text-xs font-bold text-blush-700">
                        {formatPrice(it.price * it.quantity)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(it.kind, it.id, it.quantity - 1)}
                        className="rounded-lg border border-blush-200 bg-white p-1 text-plum-700"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center text-xs font-bold">
                        {it.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={it.quantity >= it.maxStock}
                        onClick={() => onUpdateQty(it.kind, it.id, it.quantity + 1)}
                        className="rounded-lg border border-blush-200 bg-white p-1 text-plum-700 disabled:opacity-40"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(it.kind, it.id)}
                        className="ml-1 rounded-lg p-1 text-red-500 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <form id="cart-checkout-form" onSubmit={handleCheckout} className="space-y-3 border-t border-blush-100 pt-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryType('PICKUP')}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
                      deliveryType === 'PICKUP'
                        ? 'border-blush-600 bg-blush-50 text-blush-700'
                        : 'border-blush-200 text-plum-600'
                    }`}
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Retiro en estudio
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryType('DELIVERY')}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
                      deliveryType === 'DELIVERY'
                        ? 'border-blush-600 bg-blush-50 text-blush-700'
                        : 'border-blush-200 text-plum-600'
                    }`}
                  >
                    <Truck className="h-3.5 w-3.5" />
                    Envío a domicilio
                  </button>
                </div>

                {deliveryType === 'PICKUP' && (
                  <p className="text-[11px] text-plum-500">
                    Retirás en {settings.address}.
                  </p>
                )}

                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Tu nombre y apellido *"
                  className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-xs outline-none focus:border-blush-400 focus:bg-white"
                />
                <input
                  type="tel"
                  required
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="WhatsApp / Teléfono * (ej. 1154328890)"
                  className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-xs outline-none focus:border-blush-400 focus:bg-white"
                />
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="Email (opcional)"
                  className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-xs outline-none focus:border-blush-400 focus:bg-white"
                />
                {deliveryType === 'DELIVERY' && (
                  <input
                    type="text"
                    required
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="Dirección completa de entrega *"
                    className="w-full rounded-xl border border-blush-200 bg-ivory/60 px-3 py-2 text-xs outline-none focus:border-blush-400 focus:bg-white"
                  />
                )}

                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {error}
                  </div>
                )}
              </form>
            </div>
          )}
        </div>

        {items.length > 0 && !paidOrder && (
          <div className="border-t border-blush-200 bg-ivory/80 p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-plum-600">Total a pagar</span>
              <span className="text-xl font-bold text-plum-900">{formatPrice(total)}</span>
            </div>
            <button
              type="submit"
              form="cart-checkout-form"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blush-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blush-700 disabled:opacity-50"
            >
              {submitting ? 'Generando pago...' : 'Pagar con Mercado Pago'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
