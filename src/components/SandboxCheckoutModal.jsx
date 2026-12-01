import { useState } from 'react'
import { ShieldCheck, CreditCard, CheckCircle2, XCircle, Loader2, X } from 'lucide-react'
import { apiFetch } from '../api/client'
import { formatPrice } from '../utils/scheduling'

export function SandboxCheckoutModal({ checkout, onClose, onSuccess, onFailure }) {
  const [processing, setProcessing] = useState(false)
  const [method, setMethod] = useState('card')
  const [error, setError] = useState('')

  if (!checkout) return null

  const handleAction = async (outcome) => {
    setProcessing(true)
    setError('')
    try {
      const result = await apiFetch('/api/payments/demo-confirm', {
        method: 'POST',
        body: {
          paymentId: checkout.paymentId,
          demoToken: checkout.demoToken,
          outcome,
        },
      })
      if (result.status === 'approved') {
        onSuccess(checkout)
      } else {
        onFailure?.(checkout)
        setError('Pago simulado rechazado. Podés reintentar con otro medio.')
      }
    } catch (err) {
      setError(err.message || 'Error al procesar pago sandbox.')
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-plum-900/55 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-blush-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-[#009EE3] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5" />
            <div>
              <div className="text-sm font-bold leading-tight">
                Checkout Sandbox · Mercado Pago
              </div>
              <div className="text-[11px] opacity-90">
                Simulador seguro firmado en servidor
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 hover:bg-white/15"
            aria-label="Cerrar checkout"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="rounded-2xl bg-ivory p-4">
            <div className="text-xs font-medium text-plum-500">Concepto</div>
            <div className="mt-0.5 text-sm font-semibold text-plum-900">
              {checkout.title}
            </div>
            <div className="mt-2 flex items-baseline justify-between border-t border-blush-200 pt-2">
              <span className="text-xs text-plum-500">Total a abonar</span>
              <span className="text-2xl font-bold text-plum-900">
                {formatPrice(checkout.amount)}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-plum-700">
              Medio de pago de prueba
            </div>
            {[
              { id: 'card', label: 'Tarjeta Crédito / Débito (Visa terminada en 4242)' },
              { id: 'mp', label: 'Dinero en cuenta Mercado Pago' },
            ].map((opt) => (
              <label
                key={opt.id}
                className={`flex cursor-pointer items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs font-medium transition ${
                  method === opt.id
                    ? 'border-[#009EE3] bg-sky-50/70 text-plum-900'
                    : 'border-blush-200 bg-white text-plum-700'
                }`}
              >
                <input
                  type="radio"
                  name="mp-sandbox-method"
                  checked={method === opt.id}
                  onChange={() => setMethod(opt.id)}
                />
                <CreditCard className="h-4 w-4 text-[#009EE3]" />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={processing}
              onClick={() => handleAction('approved')}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#009EE3] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#0089c7] disabled:opacity-50"
            >
              {processing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Aprobar pago simulado
            </button>

            <button
              type="button"
              disabled={processing}
              onClick={() => handleAction('rejected')}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50/60 px-4 py-2.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
            >
              <XCircle className="h-4 w-4" />
              Simular pago rechazado
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
