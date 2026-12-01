export const THEME_PRESETS = {
  blush: {
    id: 'blush',
    label: 'Rosa Empolvado',
    swatch: '#9E504D',
    vars: {
      '--brand-50': '253 249 248',
      '--brand-100': '247 236 234',
      '--brand-200': '238 214 210',
      '--brand-300': '223 182 176',
      '--brand-400': '204 139 134',
      '--brand-500': '185 106 102',
      '--brand-600': '158 80 77',
      '--brand-700': '130 62 60',
    },
  },
  sage: {
    id: 'sage',
    label: 'Salvia Botánico',
    swatch: '#46735D',
    vars: {
      '--brand-50': '246 250 248',
      '--brand-100': '232 243 237',
      '--brand-200': '205 227 215',
      '--brand-300': '164 202 182',
      '--brand-400': '114 166 140',
      '--brand-500': '84 138 112',
      '--brand-600': '70 115 93',
      '--brand-700': '53 91 73',
    },
  },
  champagne: {
    id: 'champagne',
    label: 'Champagne Dorado',
    swatch: '#9A6F3B',
    vars: {
      '--brand-50': '253 250 245',
      '--brand-100': '248 240 227',
      '--brand-200': '237 220 194',
      '--brand-300': '220 191 148',
      '--brand-400': '196 156 102',
      '--brand-500': '172 128 73',
      '--brand-600': '154 111 59',
      '--brand-700': '125 88 45',
    },
  },
  lavender: {
    id: 'lavender',
    label: 'Lavanda Spa',
    swatch: '#6E5A8A',
    vars: {
      '--brand-50': '250 248 253',
      '--brand-100': '241 236 249',
      '--brand-200': '223 213 239',
      '--brand-300': '196 179 224',
      '--brand-400': '162 140 198',
      '--brand-500': '130 107 166',
      '--brand-600': '110 90 138',
      '--brand-700': '88 71 112',
    },
  },
}

export const DEFAULT_BRAND_SETTINGS = {
  studioName: 'Orileth - Modelo 01',
  tagline: 'Estética Femenina & Bienestar',
  logoUrl: '',
  themePreset: 'blush',
  address: 'Palermo Soho · Honduras 4820',
  whatsappPhone: '5491154328890',
  instagramHandle: '@orileth.estetica',
  defaultDepositPercent: 30,
  cancelHoursLimit: 12,
  demoModeEnabled: true,
}

export const CATEGORIES = [
  { id: 'facial', label: 'Facial & Skincare', accent: 'bg-blush-100 text-blush-700 border-blush-200' },
  { id: 'laser', label: 'Depilación Láser', accent: 'bg-amber-50 text-amber-800 border-amber-200' },
  { id: 'unas', label: 'Manicuría & Uñas', accent: 'bg-rose-50 text-rose-800 border-rose-200' },
  { id: 'cejas', label: 'Cejas & Pestañas', accent: 'bg-purple-50 text-purple-800 border-purple-200' },
  { id: 'corporal', label: 'Corporal & Masajes', accent: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
]

export const BOOKING_STATUSES = {
  pendiente_pago: {
    id: 'pendiente_pago',
    label: 'Pendiente de pago',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    block: 'bg-amber-50/90 border-l-4 border-l-amber-500 border-amber-200 text-amber-950',
  },
  confirmado: {
    id: 'confirmado',
    label: 'Confirmado',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500',
    block: 'bg-emerald-50/90 border-l-4 border-l-emerald-600 border-emerald-200 text-emerald-950',
  },
  en_sala: {
    id: 'en_sala',
    label: 'En sala',
    badge: 'bg-blush-100 text-blush-700 border-blush-300',
    dot: 'bg-blush-500',
    block: 'bg-blush-100/95 border-l-4 border-l-blush-500 border-blush-300 text-plum-900',
  },
  completado: {
    id: 'completado',
    label: 'Completado',
    badge: 'bg-stone-100 text-stone-700 border-stone-200',
    dot: 'bg-stone-500',
    block: 'bg-stone-100/90 border-l-4 border-l-stone-500 border-stone-200 text-stone-800',
  },
  ausente: {
    id: 'ausente',
    label: 'Ausente',
    badge: 'bg-orange-50 text-orange-800 border-orange-200',
    dot: 'bg-orange-500',
    block: 'bg-orange-50/90 border-l-4 border-l-orange-500 border-orange-200 text-orange-950',
  },
  cancelado: {
    id: 'cancelado',
    label: 'Cancelado',
    badge: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-500',
    block: 'bg-red-50/80 border-l-4 border-l-red-400 border-red-200 text-red-900 opacity-70',
  },
}
