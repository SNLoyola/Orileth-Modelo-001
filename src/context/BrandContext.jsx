import { createContext, useContext, useEffect } from 'react'
import { DEFAULT_BRAND_SETTINGS, THEME_PRESETS } from '../data/themes'

const BrandContext = createContext({
  settings: DEFAULT_BRAND_SETTINGS,
  applyTheme: () => {},
})

export function BrandProvider({ settings, children }) {
  const activeSettings = settings || DEFAULT_BRAND_SETTINGS

  useEffect(() => {
    const preset = THEME_PRESETS[activeSettings.themePreset] || THEME_PRESETS.blush
    const root = document.documentElement
    Object.entries(preset.vars).forEach(([key, val]) => {
      root.style.setProperty(key, val)
    })
    document.title = `${activeSettings.studioName} · Turnero, Tienda & Agenda`
  }, [activeSettings])

  return (
    <BrandContext.Provider value={{ settings: activeSettings }}>
      {children}
    </BrandContext.Provider>
  )
}

export function useBrand() {
  return useContext(BrandContext)
}
