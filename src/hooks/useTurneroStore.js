import { useState, useEffect, useCallback } from 'react'
import { apiFetch } from '../api/client'
import { DEFAULT_BRAND_SETTINGS } from '../data/themes'

export function useTurneroStore() {
  const [loading, setLoading] = useState(true)
  const [apiError, setApiError] = useState('')
  const [settings, setSettings] = useState(DEFAULT_BRAND_SETTINGS)
  const [services, setServices] = useState([])
  const [staff, setStaff] = useState([])
  const [packs, setPacks] = useState([])
  const [products, setProducts] = useState([])
  const [blocks, setBlocks] = useState([])
  const [mpFlags, setMpFlags] = useState({ mpLiveMode: false, mpDemoMode: true })

  const loadBootstrap = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true)
    setApiError('')
    try {
      const data = await apiFetch('/api/public/bootstrap')
      if (data.settings) setSettings(data.settings)
      setServices(data.services || [])
      setStaff(data.staff || [])
      setPacks(data.packs || [])
      setProducts(data.products || [])
      setBlocks(data.blocks || [])
      setMpFlags({
        mpLiveMode: Boolean(data.mpLiveMode),
        mpDemoMode: Boolean(data.mpDemoMode),
      })
    } catch (err) {
      setApiError(
        err.message ||
          'No se pudo conectar con el servidor backend. Verificá que la API y PostgreSQL estén activos.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadBootstrap()
  }, [loadBootstrap])

  return {
    loading,
    apiError,
    settings,
    setSettings,
    services,
    staff,
    packs,
    products,
    blocks,
    mpFlags,
    refreshBootstrap: loadBootstrap,
  }
}
