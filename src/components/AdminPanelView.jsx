import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  LayoutGrid,
  List,
  Sparkles,
  Users,
  Scissors,
  Clock,
  DollarSign,
  LogOut,
  Star,
  Edit3,
  Power,
  CalendarPlus,
  ShoppingBag,
  Palette,
  CalendarOff,
  Trash2,
  CheckCircle2,
  Layers,
  KeyRound,
  ShieldCheck,
} from 'lucide-react'
import { apiFetch } from '../api/client'
import { BOOKING_STATUSES, CATEGORIES, THEME_PRESETS } from '../data/themes'
import { useAuth } from '../context/AuthContext'
import {
  addDaysISO,
  formatDisplayDate,
  formatPrice,
  getTodayISO,
  hasIntervalOverlap,
  isStaffWorkingOnDate,
  minutesToTime,
  timeToMinutes,
} from '../utils/scheduling'
import { BookingModal } from './BookingModal'
import { UsersAccessTab } from './UsersAccessTab'
import { ChangePasswordModal } from './ChangePasswordModal'
import { StaffEditorModal, QUARTER_HOUR_OPTIONS } from './StaffEditorModal'

const TIMELINE_START_MIN = 9 * 60
const TIMELINE_END_MIN = 19 * 60 + 30
const SLOT_HEIGHT_PX = 30
const WEEKDAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

export function AdminPanelView({ onBootstrapRefresh }) {
  const { user, logout } = useAuth()
  const [section, setSection] = useState('agenda')
  const [selectedDate, setSelectedDate] = useState(getTodayISO())
  const [agendaMode, setAgendaMode] = useState('grid')
  const [mobileStaffId, setMobileStaffId] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')

  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [modalInitialData, setModalInitialData] = useState(null)

  const [editingService, setEditingService] = useState(null)
  const [editingProduct, setEditingProduct] = useState(null)
  const [editingPack, setEditingPack] = useState(null)
  const [staffModalOpen, setStaffModalOpen] = useState(false)
  const [staffModalInitial, setStaffModalInitial] = useState(null)
  const [newBlock, setNewBlock] = useState({
    staffId: '',
    date: getTodayISO(),
    allDay: true,
    startTime: '14:00',
    endTime: '17:00',
    reason: '',
  })
  const [settingsDraft, setSettingsDraft] = useState(null)
  const [editingClientId, setEditingClientId] = useState(null)
  const [clientNoteDraft, setClientNoteDraft] = useState('')
  const [passwordModalOpen, setPasswordModalOpen] = useState(false)

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    try {
      const data = await apiFetch('/api/admin/dashboard')
      setDashboard(data)
      if (data.settings) setSettingsDraft(data.settings)
      if (!mobileStaffId && data.staff?.length) {
        setMobileStaffId(data.staff[0].id)
      }
    } catch (err) {
      showToast(err.message)
    } finally {
      setLoading(false)
    }
  }, [mobileStaffId])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const bookings = dashboard?.bookings || []
  const services = dashboard?.services || []
  const staff = dashboard?.staff || []
  const blocks = dashboard?.blocks || []
  const products = dashboard?.products || []
  const packs = dashboard?.packs || []
  const clients = dashboard?.clients || []
  const orders = dashboard?.orders || []
  const payments = dashboard?.payments || []
  const users = dashboard?.users || []
  const teamEmployees = dashboard?.teamEmployees || []
  const permissionCatalog = dashboard?.permissionCatalog || []
  const roleDefaultPermissions = dashboard?.roleDefaultPermissions || {}

  const activeStaff = useMemo(() => staff.filter((s) => s.active), [staff])

  const dayBookings = useMemo(() => {
    return bookings
      .filter((b) => b.date === selectedDate)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime))
  }, [bookings, selectedDate])

  const filteredDayBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return dayBookings.filter((b) => {
      const stOk = statusFilter === 'all' || b.status === statusFilter
      const qOk =
        !q ||
        b.client?.name?.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.client?.rawPhone?.includes(q)
      return stOk && qOk
    })
  }, [dayBookings, statusFilter, searchQuery])

  const dayMetrics = useMemo(() => {
    const active = dayBookings.filter((b) => b.status !== 'cancelado' && b.status !== 'ausente')
    const revenue = active.reduce((sum, b) => sum + (b.totalAmount || 0), 0)
    const collected = active.reduce(
      (sum, b) => sum + (b.paidOnline || 0) + (b.paidInStudio || 0),
      0
    )
    const inRoom = active.filter((b) => b.status === 'en_sala').length
    const completed = active.filter((b) => b.status === 'completado').length
    return {
      totalActive: active.length,
      revenue,
      collected,
      inRoom,
      completed,
    }
  }, [dayBookings])

  const cashflowTotals = useMemo(() => {
    const online = payments
      .filter((p) => p.provider === 'mercadopago' || p.provider === 'sandbox')
      .reduce((sum, p) => sum + p.amount, 0)
    const studio = payments
      .filter((p) => p.provider.startsWith('manual_'))
      .reduce((sum, p) => sum + p.amount, 0)
    return { online, studio, total: online + studio }
  }, [payments])

  const timelineHours = useMemo(() => {
    const slots = []
    for (let m = TIMELINE_START_MIN; m < TIMELINE_END_MIN; m += 30) slots.push(m)
    return slots
  }, [])

  const userPerms = useMemo(() => user?.permissions || [], [user])
  const hasPerm = useCallback((p) => userPerms.includes(p), [userPerms])

  const availableTabs = useMemo(() => {
    const tabs = []
    if (hasPerm('agenda.own') || hasPerm('agenda.all')) {
      tabs.push({
        id: 'agenda',
        label: hasPerm('agenda.all') ? 'Agenda Diaria' : 'Mi Agenda',
        icon: Calendar,
      })
    }
    if (hasPerm('cashflow.view') || hasPerm('orders.manage')) {
      tabs.push({ id: 'caja', label: 'Caja & Órdenes', icon: DollarSign })
    }
    if (hasPerm('services.edit')) {
      tabs.push({ id: 'servicios', label: 'Servicios', icon: Scissors })
    }
    if (hasPerm('store.edit')) {
      tabs.push({ id: 'tienda', label: 'Tienda & Packs', icon: ShoppingBag })
    }
    if (hasPerm('blocks.manage') || hasPerm('team.manage')) {
      tabs.push({ id: 'equipo', label: 'Equipo & Bloqueos', icon: Sparkles })
    }
    if (hasPerm('clients.edit') || hasPerm('agenda.own')) {
      tabs.push({
        id: 'clientas',
        label: hasPerm('clients.edit') ? 'Clientas' : 'Mis Clientas',
        icon: Users,
      })
    }
    if (hasPerm('users.manage')) {
      tabs.push({ id: 'usuarios', label: 'Usuarios y Accesos', icon: ShieldCheck })
    }
    if (hasPerm('brand.edit')) {
      tabs.push({ id: 'marca', label: 'Mi Estudio (Marca)', icon: Palette })
    }
    return tabs
  }, [hasPerm])

  const openNewModal = (preset = {}) => {
    setModalInitialData({ date: selectedDate, ...preset })
    setModalOpen(true)
  }

  const handleSaveSettings = async (e) => {
    e.preventDefault()
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: {
          ...settingsDraft,
          defaultDepositPercent: Number(settingsDraft.defaultDepositPercent),
          cancelHoursLimit: Number(settingsDraft.cancelHoursLimit),
        },
      })
      showToast('Configuración de marca actualizada en vivo.')
      await loadDashboard()
      await onBootstrapRefresh?.()
    } catch (err) {
      showToast(err.message)
    }
  }

  const renderSpecialistColumn = (person) => {
    const worksToday = isStaffWorkingOnDate(person, selectedDate)
    const personBookings = filteredDayBookings.filter((b) => b.staffId === person.id)
    const workStartMin = timeToMinutes(person.startHour)
    const workEndMin = timeToMinutes(person.endHour)
    const breakStartMin = person.breakStart ? timeToMinutes(person.breakStart) : null
    const breakEndMin = person.breakEnd ? timeToMinutes(person.breakEnd) : null
    const dayBlocks = blocks.filter(
      (blk) => blk.date === selectedDate && (blk.staffId === null || blk.staffId === person.id)
    )

    return (
      <div key={person.id} className="relative border-l border-blush-100">
        {timelineHours.map((m) => {
          const inHours = worksToday && m >= workStartMin && m < workEndMin
          const inBreak =
            worksToday && breakStartMin !== null && m >= breakStartMin && m < breakEndMin
          const inBlock = dayBlocks.some((blk) =>
            blk.allDay
              ? true
              : blk.startTime &&
                blk.endTime &&
                hasIntervalOverlap(m, m + 30, timeToMinutes(blk.startTime), timeToMinutes(blk.endTime))
          )
          const disabled = !inHours || inBreak || inBlock

          return (
            <button
              key={m}
              type="button"
              disabled={disabled}
              onClick={() =>
                openNewModal({ staffId: person.id, startTime: minutesToTime(m) })
              }
              style={{ height: `${SLOT_HEIGHT_PX}px` }}
              className={`block w-full border-b border-blush-100/70 text-left transition ${
                inBlock
                  ? 'bg-red-50/70 cursor-not-allowed'
                  : inBreak
                  ? 'bg-stone-100/85 cursor-not-allowed'
                  : inHours
                  ? 'hover:bg-blush-50/70 cursor-pointer'
                  : 'bg-stone-50/70 cursor-not-allowed'
              }`}
            />
          )
        })}

        {personBookings.map((bk) => {
          const startMin = timeToMinutes(bk.startTime)
          const topPx = ((startMin - TIMELINE_START_MIN) / 30) * SLOT_HEIGHT_PX
          const heightPx = Math.max((bk.duration / 30) * SLOT_HEIGHT_PX - 2, 30)
          const st = BOOKING_STATUSES[bk.status] || BOOKING_STATUSES.confirmado

          return (
            <button
              key={bk.id}
              type="button"
              onClick={() => {
                setModalInitialData(bk)
                setModalOpen(true)
              }}
              style={{ top: `${topPx}px`, height: `${heightPx}px` }}
              className={`absolute left-1 right-1 z-10 overflow-hidden rounded-xl border px-2.5 py-1 text-left shadow-sm transition hover:brightness-95 ${st.block}`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                <span className="truncate">{bk.client?.name}</span>
                <span className="shrink-0 opacity-80">{bk.startTime}</span>
              </div>
              <div className="truncate text-[10px] opacity-85">
                {(bk.items || []).map((i) => i.serviceName).join(' + ')}
              </div>
            </button>
          )
        })}
      </div>
    )
  }

  if (loading && !dashboard) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-plum-500">
        Cargando panel del estudio...
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-12">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.14em] text-blush-600">
            {user?.role === 'OWNER'
              ? 'Modo Dueña'
              : user?.role === 'RECEPTION'
              ? 'Modo Recepción'
              : 'Modo Especialista'}{' '}
            · {user?.name}
          </span>
          <h1 className="font-display text-3xl font-semibold text-plum-900 sm:text-4xl">
            Panel de Gestión
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openNewModal()}
            className="inline-flex items-center gap-2 rounded-2xl bg-blush-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-blush-700"
          >
            <Plus className="h-4 w-4" />
            Nuevo Turno
          </button>
          <button
            type="button"
            onClick={() => setPasswordModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-blush-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-plum-700 hover:bg-blush-50"
          >
            <KeyRound className="h-3.5 w-3.5 text-blush-600" />
            Mi clave
          </button>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-blush-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-plum-700 hover:bg-blush-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Salir
          </button>
        </div>
      </div>

      {toast && (
        <div className="mt-4 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {toast}
        </div>
      )}

      {/* KPI Strip */}
      <div className="mt-6 grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-blush-200/80 bg-white p-4 shadow-card">
          <div className="text-xs font-medium text-plum-500">Turnos del día</div>
          <div className="mt-1 text-2xl font-bold text-plum-900">{dayMetrics.totalActive}</div>
          <div className="text-[11px] text-plum-500">
            {dayMetrics.inRoom} en sala · {dayMetrics.completed} listos
          </div>
        </div>
        <div className="rounded-2xl border border-blush-200/80 bg-white p-4 shadow-card">
          <div className="text-xs font-medium text-plum-500">Facturación del día</div>
          <div className="mt-1 text-2xl font-bold text-plum-900">
            {formatPrice(dayMetrics.revenue)}
          </div>
          <div className="text-[11px] text-emerald-700 font-medium">
            Cobrado: {formatPrice(dayMetrics.collected)}
          </div>
        </div>
        <div className="rounded-2xl border border-blush-200/80 bg-white p-4 shadow-card">
          <div className="text-xs font-medium text-plum-500">Clientas registradas</div>
          <div className="mt-1 text-2xl font-bold text-plum-900">{clients.length}</div>
          <div className="text-[11px] text-plum-500">{services.filter((s) => s.active).length} servicios</div>
        </div>
        <div className="rounded-2xl border border-blush-200/80 bg-white p-4 shadow-card">
          <div className="text-xs font-medium text-plum-500">Órdenes de tienda</div>
          <div className="mt-1 text-2xl font-bold text-plum-900">{orders.length}</div>
          <div className="text-[11px] text-plum-500">
            {products.filter((p) => p.type === 'PHYSICAL').length} productos · {packs.length} packs
          </div>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="mt-6 flex gap-2 overflow-x-auto border-b border-blush-200 pb-3">
        {availableTabs.map((tab) => {
          const Icon = tab.icon
          const active = section === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition ${
                active
                  ? 'bg-plum-900 text-white shadow-sm'
                  : 'bg-white text-plum-700 border border-blush-200/80 hover:bg-blush-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* AGENDA */}
      {section === 'agenda' && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-blush-200/80 bg-white p-4 shadow-card lg:flex-row lg:items-center">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDate((d) => addDaysISO(d, -1))}
                className="rounded-xl border border-blush-200 p-2 text-plum-700 hover:bg-blush-50"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="rounded-xl border border-blush-200 bg-ivory px-3 py-1.5 text-xs sm:text-sm font-semibold"
              />
              <button
                type="button"
                onClick={() => setSelectedDate((d) => addDaysISO(d, 1))}
                className="rounded-xl border border-blush-200 p-2 text-plum-700 hover:bg-blush-50"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(getTodayISO())}
                className="rounded-xl border border-blush-200 bg-blush-50 px-3 py-1.5 text-xs font-semibold text-blush-700"
              >
                Hoy
              </button>
              <span className="text-xs sm:text-sm font-semibold capitalize text-plum-900">
                {formatDisplayDate(selectedDate, { short: true })}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-plum-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar..."
                  className="w-full sm:w-44 rounded-xl border border-blush-200 bg-ivory/70 py-1.5 pl-8 pr-3 text-xs outline-none"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-blush-200 bg-ivory/70 px-2.5 py-1.5 text-xs font-medium"
              >
                <option value="all">Todos</option>
                {Object.values(BOOKING_STATUSES).map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>
              <div className="flex rounded-xl border border-blush-200 bg-ivory p-0.5">
                <button
                  type="button"
                  onClick={() => setAgendaMode('grid')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    agendaMode === 'grid' ? 'bg-white text-plum-900 shadow-sm' : 'text-plum-500'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Grilla
                </button>
                <button
                  type="button"
                  onClick={() => setAgendaMode('list')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    agendaMode === 'list' ? 'bg-white text-plum-900 shadow-sm' : 'text-plum-500'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  Lista
                </button>
              </div>
            </div>
          </div>

          {agendaMode === 'grid' ? (
            <>
              {/* Mobile single-specialist selector */}
              <div className="flex gap-2 overflow-x-auto pb-1 md:hidden">
                {activeStaff.map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => setMobileStaffId(person.id)}
                    className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      mobileStaffId === person.id
                        ? 'border-blush-600 bg-blush-600 text-white'
                        : 'border-blush-200 bg-white text-plum-700'
                    }`}
                  >
                    {person.name}
                  </button>
                ))}
              </div>

              {/* Mobile 1-column timeline */}
              <div className="rounded-3xl border border-blush-200/80 bg-white shadow-soft md:hidden">
                {activeStaff
                  .filter((p) => p.id === mobileStaffId)
                  .map((person) => (
                    <div key={person.id}>
                      <div className="border-b border-blush-200 bg-ivory/80 px-4 py-3 text-xs font-bold text-plum-900">
                        {person.name} · {person.startHour} - {person.endHour}
                      </div>
                      <div className="grid grid-cols-[58px_1fr]">
                        <div>
                          {timelineHours.map((m) => (
                            <div
                              key={m}
                              style={{ height: `${SLOT_HEIGHT_PX}px` }}
                              className="border-b border-blush-100/70 pr-2 text-right text-[11px] text-plum-500"
                            >
                              {m % 60 === 0 ? minutesToTime(m) : ''}
                            </div>
                          ))}
                        </div>
                        {renderSpecialistColumn(person)}
                      </div>
                    </div>
                  ))}
              </div>

              {/* Tablet & Desktop multi-column timeline */}
              <div className="hidden md:block overflow-x-auto rounded-3xl border border-blush-200/80 bg-white shadow-soft">
                <div className="min-w-[680px]">
                  <div
                    style={{
                      gridTemplateColumns: `68px repeat(${Math.max(activeStaff.length, 1)}, minmax(145px, 1fr))`,
                    }}
                    className="grid border-b border-blush-200 bg-ivory/80"
                  >
                    <div className="p-3 text-center text-[11px] font-bold uppercase text-plum-500">
                      Hora
                    </div>
                    {activeStaff.map((person) => (
                      <div
                        key={person.id}
                        className="flex items-center gap-2 border-l border-blush-100 px-3 py-3"
                      >
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${person.colorBadge}`}
                        >
                          {person.initials}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-plum-900">
                            {person.name}
                          </div>
                          <div className="text-[11px] text-plum-500">
                            {isStaffWorkingOnDate(person, selectedDate)
                              ? `${person.startHour} - ${person.endHour}`
                              : 'No atiende'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div
                    style={{
                      gridTemplateColumns: `68px repeat(${Math.max(activeStaff.length, 1)}, minmax(145px, 1fr))`,
                    }}
                    className="relative grid"
                  >
                    <div>
                      {timelineHours.map((m) => (
                        <div
                          key={m}
                          style={{ height: `${SLOT_HEIGHT_PX}px` }}
                          className="border-b border-blush-100/70 pr-2 text-right text-[11px] font-medium text-plum-500"
                        >
                          {m % 60 === 0 ? (
                            <span className="-top-2 relative">{minutesToTime(m)}</span>
                          ) : (
                            ''
                          )}
                        </div>
                      ))}
                    </div>
                    {activeStaff.map(renderSpecialistColumn)}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              {filteredDayBookings.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-blush-300 bg-white p-10 text-center text-sm text-plum-500">
                  No hay turnos para esta fecha.
                </div>
              ) : (
                filteredDayBookings.map((bk) => {
                  const st = BOOKING_STATUSES[bk.status] || BOOKING_STATUSES.confirmado
                  return (
                    <div
                      key={bk.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-blush-200 bg-white p-4 shadow-card sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-plum-900">{bk.startTime} hs</span>
                          <span className="font-semibold text-plum-900">{bk.client?.name}</span>
                          <span className="rounded bg-ivory px-2 py-0.5 text-[11px] font-bold">
                            {bk.code}
                          </span>
                          <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.badge}`}>
                            {st.label}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-blush-700 font-medium">
                          {(bk.items || []).map((i) => i.serviceName).join(' + ')}
                        </div>
                        <div className="mt-1 text-xs text-plum-500">
                          {bk.staff?.name} · Total {formatPrice(bk.totalAmount)} · Pagado{' '}
                          {formatPrice((bk.paidOnline || 0) + (bk.paidInStudio || 0))}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setModalInitialData(bk)
                          setModalOpen(true)
                        }}
                        className="rounded-xl border border-blush-200 px-3.5 py-2 text-xs font-semibold text-plum-700 hover:bg-blush-50"
                      >
                        Gestionar / Cobrar
                      </button>
                    </div>
                  )
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* CAJA & ORDENES */}
      {section === 'caja' && (
        <div className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-blush-200 bg-white p-4 shadow-card">
              <div className="text-xs text-plum-500">Ingresos Online (Mercado Pago)</div>
              <div className="mt-1 text-2xl font-bold text-[#009EE3]">
                {formatPrice(cashflowTotals.online)}
              </div>
            </div>
            <div className="rounded-2xl border border-blush-200 bg-white p-4 shadow-card">
              <div className="text-xs text-plum-500">Cobros en el Estudio</div>
              <div className="mt-1 text-2xl font-bold text-emerald-700">
                {formatPrice(cashflowTotals.studio)}
              </div>
            </div>
            <div className="rounded-2xl border border-blush-200 bg-white p-4 shadow-card">
              <div className="text-xs text-plum-500">Total Recaudado</div>
              <div className="mt-1 text-2xl font-bold text-plum-900">
                {formatPrice(cashflowTotals.total)}
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-blush-200 bg-white p-5 shadow-card">
              <h3 className="font-display text-2xl font-semibold text-plum-900">
                Últimos Cobros Acreditados
              </h3>
              <div className="mt-3 space-y-2 max-h-80 overflow-y-auto">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl bg-ivory/70 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-plum-900">
                        {p.booking?.code || p.order?.code || 'Pago'} ·{' '}
                        {p.booking?.client?.name || p.order?.client?.name || ''}
                      </div>
                      <div className="text-[11px] text-plum-500 uppercase">{p.provider}</div>
                    </div>
                    <span className="font-bold text-emerald-700">
                      +{formatPrice(p.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-blush-200 bg-white p-5 shadow-card">
              <h3 className="font-display text-2xl font-semibold text-plum-900">
                Órdenes de Tienda & Packs
              </h3>
              <div className="mt-3 space-y-2.5 max-h-80 overflow-y-auto">
                {orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="rounded-2xl border border-blush-100 bg-ivory/70 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-plum-900">
                        {ord.code} · {ord.client?.name}
                      </span>
                      <span className="font-bold text-blush-700">
                        {formatPrice(ord.totalAmount)}
                      </span>
                    </div>
                    <div className="mt-1 text-plum-600">
                      {ord.items.map((i) => `${i.quantity}x ${i.title}`).join(', ')}
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[11px] text-plum-500">
                        {ord.deliveryType === 'DELIVERY' ? `Envío: ${ord.shippingAddress}` : 'Retiro en estudio'}
                      </span>
                      <select
                        value={ord.status}
                        onChange={async (e) => {
                          await apiFetch(`/api/admin/orders/${ord.id}/status`, {
                            method: 'PATCH',
                            body: { status: e.target.value },
                          })
                          loadDashboard()
                        }}
                        className="rounded-lg border border-blush-200 bg-white px-2 py-1 text-[11px] font-semibold"
                      >
                        <option value="pendiente_pago">Pendiente pago</option>
                        <option value="pagado">Pagado</option>
                        <option value="entregado">Entregado</option>
                        <option value="cancelado">Cancelado</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SERVICIOS */}
      {section === 'servicios' && (
        <div className="mt-6 space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setEditingService({
                  name: '',
                  category: 'facial',
                  duration: 45,
                  price: 30000,
                  description: '',
                  prepNote: '',
                  active: true,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-blush-600 px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Nuevo servicio
            </button>
          </div>

          {editingService && (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                await apiFetch('/api/admin/services', {
                  method: 'POST',
                  body: {
                    ...editingService,
                    duration: Number(editingService.duration),
                    price: Number(editingService.price),
                  },
                })
                setEditingService(null)
                showToast('Servicio guardado.')
                loadDashboard()
                onBootstrapRefresh?.()
              }}
              className="rounded-3xl border border-blush-300 bg-white p-5 shadow-soft space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-4">
                <input
                  type="text"
                  required
                  placeholder="Nombre del tratamiento"
                  value={editingService.name}
                  onChange={(e) => setEditingService({ ...editingService, name: e.target.value })}
                  className="sm:col-span-2 rounded-xl border border-blush-200 px-3 py-2 text-sm"
                />
                <select
                  value={editingService.category}
                  onChange={(e) => setEditingService({ ...editingService, category: e.target.value })}
                  className="rounded-xl border border-blush-200 px-3 py-2 text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="30"
                    step="15"
                    title="Duración mínima 30 minutos"
                    value={editingService.duration}
                    onChange={(e) => setEditingService({ ...editingService, duration: e.target.value })}
                    className="rounded-xl border border-blush-200 px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min="0"
                    step="500"
                    value={editingService.price}
                    onChange={(e) => setEditingService({ ...editingService, price: e.target.value })}
                    className="rounded-xl border border-blush-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <input
                type="text"
                placeholder="Descripción"
                value={editingService.description}
                onChange={(e) => setEditingService({ ...editingService, description: e.target.value })}
                className="w-full rounded-xl border border-blush-200 px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingService(null)}
                  className="rounded-xl border border-blush-200 px-4 py-2 text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button type="submit" className="rounded-xl bg-blush-600 px-4 py-2 text-xs font-semibold text-white">
                  Guardar
                </button>
              </div>
            </form>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            {services.map((srv) => (
              <div
                key={srv.id}
                className={`flex items-start justify-between rounded-2xl border bg-white p-4 shadow-card ${
                  srv.active ? 'border-blush-200' : 'border-stone-200 opacity-60'
                }`}
              >
                <div>
                  <h4 className="text-sm font-semibold text-plum-900">{srv.name}</h4>
                  <p className="mt-1 text-xs text-plum-500">{srv.description}</p>
                  <div className="mt-2 text-xs font-bold text-blush-700">
                    {srv.duration} min · {formatPrice(srv.price)}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingService(srv)}
                    className="rounded-xl border border-blush-200 p-2 text-plum-600"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/services/${srv.id}/toggle`, { method: 'PATCH' })
                      loadDashboard()
                      onBootstrapRefresh?.()
                    }}
                    className="rounded-xl border border-blush-200 p-2 text-plum-600"
                  >
                    <Power className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TIENDA & PACKS */}
      {section === 'tienda' && (
        <div className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-2xl font-semibold text-plum-900">
              Productos & Gift Cards
            </h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  setEditingProduct({
                    name: '',
                    category: 'Skincare Facial',
                    description: '',
                    price: 25000,
                    stock: 10,
                    type: 'PHYSICAL',
                    active: true,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-plum-900 px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Nuevo producto
              </button>
              <button
                type="button"
                onClick={() =>
                  setEditingPack({
                    name: '',
                    description: '',
                    serviceId: services[0]?.id || '',
                    sessionsCount: 4,
                    price: 100000,
                    validityDays: 180,
                    active: true,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-blush-600 px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Layers className="h-3.5 w-3.5" />
                Nuevo pack
              </button>
            </div>
          </div>

          {editingProduct && (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                await apiFetch('/api/admin/products', {
                  method: 'POST',
                  body: {
                    ...editingProduct,
                    price: Number(editingProduct.price),
                    stock: Number(editingProduct.stock),
                  },
                })
                setEditingProduct(null)
                showToast('Producto guardado.')
                loadDashboard()
                onBootstrapRefresh?.()
              }}
              className="rounded-3xl border border-blush-300 bg-white p-5 shadow-soft space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-4">
                <input
                  type="text"
                  required
                  placeholder="Nombre producto / voucher"
                  value={editingProduct.name}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  className="sm:col-span-2 rounded-xl border border-blush-200 px-3 py-2 text-sm"
                />
                <select
                  value={editingProduct.type}
                  onChange={(e) => setEditingProduct({ ...editingProduct, type: e.target.value })}
                  className="rounded-xl border border-blush-200 px-3 py-2 text-sm"
                >
                  <option value="PHYSICAL">Producto físico</option>
                  <option value="VOUCHER">Gift Card / Voucher</option>
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    placeholder="Precio"
                    value={editingProduct.price}
                    onChange={(e) => setEditingProduct({ ...editingProduct, price: e.target.value })}
                    className="rounded-xl border border-blush-200 px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    placeholder="Stock"
                    value={editingProduct.stock}
                    onChange={(e) => setEditingProduct({ ...editingProduct, stock: e.target.value })}
                    className="rounded-xl border border-blush-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingProduct(null)} className="rounded-xl border px-3 py-1.5 text-xs">
                  Cancelar
                </button>
                <button type="submit" className="rounded-xl bg-plum-900 px-4 py-1.5 text-xs font-semibold text-white">
                  Guardar producto
                </button>
              </div>
            </form>
          )}

          {editingPack && (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                await apiFetch('/api/admin/packs', {
                  method: 'POST',
                  body: {
                    ...editingPack,
                    sessionsCount: Number(editingPack.sessionsCount),
                    price: Number(editingPack.price),
                    validityDays: Number(editingPack.validityDays),
                  },
                })
                setEditingPack(null)
                showToast('Pack guardado.')
                loadDashboard()
                onBootstrapRefresh?.()
              }}
              className="rounded-3xl border border-blush-300 bg-white p-5 shadow-soft space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-4">
                <input
                  type="text"
                  required
                  placeholder="Nombre del Pack"
                  value={editingPack.name}
                  onChange={(e) => setEditingPack({ ...editingPack, name: e.target.value })}
                  className="sm:col-span-2 rounded-xl border border-blush-200 px-3 py-2 text-sm"
                />
                <select
                  value={editingPack.serviceId}
                  onChange={(e) => setEditingPack({ ...editingPack, serviceId: e.target.value })}
                  className="rounded-xl border border-blush-200 px-3 py-2 text-sm"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="2"
                    placeholder="Sesiones"
                    value={editingPack.sessionsCount}
                    onChange={(e) => setEditingPack({ ...editingPack, sessionsCount: e.target.value })}
                    className="rounded-xl border border-blush-200 px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    placeholder="Precio"
                    value={editingPack.price}
                    onChange={(e) => setEditingPack({ ...editingPack, price: e.target.value })}
                    className="rounded-xl border border-blush-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingPack(null)} className="rounded-xl border px-3 py-1.5 text-xs">
                  Cancelar
                </button>
                <button type="submit" className="rounded-xl bg-blush-600 px-4 py-1.5 text-xs font-semibold text-white">
                  Guardar pack
                </button>
              </div>
            </form>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            {products.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-2xl border border-blush-200 bg-white p-4 shadow-card">
                <div>
                  <div className="text-sm font-semibold text-plum-900">{p.name}</div>
                  <div className="text-xs text-plum-500">
                    {formatPrice(p.price)} · Stock: <strong>{p.stock}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingProduct(p)}
                  className="rounded-xl border border-blush-200 px-3 py-1.5 text-xs font-semibold"
                >
                  Editar
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* EQUIPO & BLOQUEOS */}
      {section === 'equipo' && (
        <div className="mt-6 space-y-6">
          <div className="rounded-3xl border border-blush-200 bg-white p-5 shadow-card">
            <h3 className="flex items-center gap-2 font-display text-2xl font-semibold text-plum-900">
              <CalendarOff className="h-5 w-5 text-blush-600" />
              Bloqueos de Agenda, Feriados & Licencias
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                await apiFetch('/api/admin/blocks', {
                  method: 'POST',
                  body: {
                    ...newBlock,
                    staffId: newBlock.staffId || null,
                  },
                })
                setNewBlock({ ...newBlock, reason: '' })
                showToast('Bloqueo registrado.')
                loadDashboard()
                onBootstrapRefresh?.()
              }}
              className="mt-3 space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-5 items-end">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-plum-700">Alcance</label>
                  <select
                    value={newBlock.staffId}
                    onChange={(e) => setNewBlock({ ...newBlock, staffId: e.target.value })}
                    className="w-full rounded-xl border border-blush-200 px-3 py-2 text-xs"
                  >
                    <option value="">Todo el estudio (Feriado)</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-plum-700">Fecha</label>
                  <input
                    type="date"
                    required
                    value={newBlock.date}
                    onChange={(e) => setNewBlock({ ...newBlock, date: e.target.value })}
                    className="w-full rounded-xl border border-blush-200 px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-plum-700">Motivo</label>
                  <input
                    type="text"
                    required
                    value={newBlock.reason}
                    onChange={(e) => setNewBlock({ ...newBlock, reason: e.target.value })}
                    placeholder="Ej. Feriado nacional / Licencia médica"
                    className="w-full rounded-xl border border-blush-200 px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-plum-900 px-4 py-2 text-xs font-semibold text-white"
                >
                  Agregar bloqueo
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-2 font-semibold text-plum-800">
                  <input
                    type="checkbox"
                    checked={newBlock.allDay}
                    onChange={(e) => setNewBlock({ ...newBlock, allDay: e.target.checked })}
                  />
                  Todo el día
                </label>
                {!newBlock.allDay && (
                  <div className="flex items-center gap-2">
                    <select
                      value={newBlock.startTime}
                      onChange={(e) => setNewBlock({ ...newBlock, startTime: e.target.value })}
                      className="rounded-xl border border-blush-200 px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {QUARTER_HOUR_OPTIONS.map((t) => (
                        <option key={t} value={t}>
                          {t} hs
                        </option>
                      ))}
                    </select>
                    <span className="text-plum-500">a</span>
                    <select
                      value={newBlock.endTime}
                      onChange={(e) => setNewBlock({ ...newBlock, endTime: e.target.value })}
                      className="rounded-xl border border-blush-200 px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {QUARTER_HOUR_OPTIONS.map((t) => (
                        <option key={t} value={t}>
                          {t} hs
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </form>

            {blocks.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {blocks.map((blk) => {
                  const person = staff.find((s) => s.id === blk.staffId)
                  return (
                    <div
                      key={blk.id}
                      className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-900"
                    >
                      <span>
                        <strong>{blk.date}</strong>{' '}
                        {!blk.allDay && blk.startTime ? `(${blk.startTime}-${blk.endTime})` : '(Todo el día)'} ·{' '}
                        {person ? person.name : 'Todo el estudio'} — {blk.reason}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/blocks/${blk.id}`, { method: 'DELETE' })
                          loadDashboard()
                          onBootstrapRefresh?.()
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {hasPerm('team.manage') && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-2xl font-semibold text-plum-900">
                    Todo el Equipo & Horarios Laborales
                  </h3>
                  <p className="text-xs text-plum-500">
                    Configurá días laborales, horarios cada 15 minutos, descansos y áreas de cada empleada.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStaffModalInitial(null)
                    setStaffModalOpen(true)
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blush-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blush-700"
                >
                  <Plus className="h-4 w-4" />
                  Nueva especialista
                </button>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {staff.map((person) => (
                  <div
                    key={person.id}
                    className={`rounded-3xl border bg-white p-5 shadow-card ${
                      person.active ? 'border-blush-200' : 'border-stone-200 opacity-70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold ${person.colorBadge}`}>
                          {person.initials}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-semibold text-plum-900">{person.name}</h4>
                            {!person.active && (
                              <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                                Pausada
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-blush-600">{person.roleTitle}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setStaffModalInitial(person)
                          setStaffModalOpen(true)
                        }}
                        className="rounded-xl border border-blush-200 px-3 py-1.5 text-xs font-semibold text-plum-800 hover:bg-blush-50"
                      >
                        Configurar
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {person.categories.map((catId) => {
                        const c = CATEGORIES.find((x) => x.id === catId)
                        return (
                          <span
                            key={catId}
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${c?.accent}`}
                          >
                            {c?.label}
                          </span>
                        )
                      })}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-blush-100 pt-3 text-xs text-plum-600">
                      <span>
                        Días: <strong>{person.workDays.map((d) => WEEKDAY_SHORT[d]).join(', ') || 'Sin días'}</strong>
                      </span>
                      <span>
                        <strong>{person.startHour} - {person.endHour} hs</strong>
                        {person.breakStart && ` (Desc. ${person.breakStart}-${person.breakEnd})`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Non-cabin employees (Owner / Reception accounts without StaffProfile) */}
              {teamEmployees.filter((emp) => !emp.staffProfileId).length > 0 && (
                <div className="rounded-3xl border border-blush-200/80 bg-ivory/60 p-5 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-plum-600">
                    Personal administrativo / sin agenda en cabina
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {teamEmployees
                      .filter((emp) => !emp.staffProfileId)
                      .map((emp) => (
                        <div
                          key={emp.id}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-blush-100 bg-white px-4 py-3 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-plum-900">{emp.name}</div>
                            <div className="text-[11px] text-plum-500">
                              Rol: {emp.role === 'OWNER' ? 'Dueña' : emp.role === 'RECEPTION' ? 'Recepción' : 'Especialista'}
                              {!emp.active && ' · Inactivo'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setStaffModalInitial({
                                linkUserId: emp.id,
                                name: emp.name,
                                roleTitle: emp.role === 'OWNER' ? 'Directora / Esteticista' : 'Recepción & Atención',
                              })
                              setStaffModalOpen(true)
                            }}
                            className="rounded-xl border border-blush-200 bg-blush-50 px-3 py-1.5 text-[11px] font-semibold text-blush-700 hover:bg-blush-100"
                          >
                            Habilitar agenda
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* CLIENTAS */}
      {section === 'clientas' && (
        <div className="mt-6 grid gap-3 md:grid-cols-2">
          {clients.map((c) => {
            const visits = (c.bookings || []).filter((b) => b.status !== 'cancelado')
            const totalSpent = visits.reduce((sum, b) => sum + (b.totalAmount || 0), 0)
            const activePacks = (c.clientPacks || []).filter(
              (cp) => cp.totalSessions - cp.usedSessions > 0
            )
            const isEditing = editingClientId === c.id

            return (
              <div key={c.id} className="rounded-3xl border border-blush-200 bg-white p-5 shadow-card space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold text-plum-900">{c.name}</h4>
                      {c.vip && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                          VIP
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-plum-500">WhatsApp: {c.rawPhone}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/clients/${c.id}`, {
                          method: 'PATCH',
                          body: { vip: !c.vip },
                        })
                        loadDashboard()
                      }}
                      className="rounded-xl border border-blush-200 p-2 text-amber-500"
                    >
                      <Star className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openNewModal({ clientName: c.name, clientPhone: c.rawPhone })
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-blush-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      Agendar
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-ivory p-2.5 text-center text-xs">
                  <div>
                    <div className="text-plum-500">Turnos</div>
                    <div className="font-bold text-plum-900">{visits.length}</div>
                  </div>
                  <div>
                    <div className="text-plum-500">Acumulado</div>
                    <div className="font-bold text-plum-900">{formatPrice(totalSpent)}</div>
                  </div>
                </div>

                {activePacks.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {activePacks.map((cp) => (
                      <span
                        key={cp.id}
                        className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800"
                      >
                        {cp.pack?.name}: {cp.totalSessions - cp.usedSessions}/{cp.totalSessions} ses.
                      </span>
                    ))}
                  </div>
                )}

                {isEditing ? (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={clientNoteDraft}
                      onChange={(e) => setClientNoteDraft(e.target.value)}
                      className="flex-1 rounded-xl border border-blush-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/clients/${c.id}`, {
                          method: 'PATCH',
                          body: { notes: clientNoteDraft },
                        })
                        setEditingClientId(null)
                        loadDashboard()
                      }}
                      className="rounded-xl bg-plum-900 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Guardar
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-xl bg-blush-50/50 px-3 py-2 text-xs">
                    <span className="text-plum-700">
                      <strong>Ficha:</strong> {c.notes || 'Sin notas'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingClientId(c.id)
                        setClientNoteDraft(c.notes || '')
                      }}
                      className="font-semibold text-blush-700"
                    >
                      Editar
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* USUARIOS Y ACCESOS */}
      {section === 'usuarios' && hasPerm('users.manage') && (
        <UsersAccessTab
          users={users}
          staff={staff}
          permissionCatalog={permissionCatalog}
          roleDefaultPermissions={roleDefaultPermissions}
          currentUserId={user?.id}
          onRefresh={loadDashboard}
          showToast={showToast}
        />
      )}

      {/* WHITE-LABEL SETTINGS */}
      {section === 'marca' && hasPerm('brand.edit') && settingsDraft && (
        <form
          onSubmit={handleSaveSettings}
          className="mt-6 rounded-3xl border border-blush-200 bg-white p-6 shadow-soft space-y-5 max-w-3xl"
        >
          <div>
            <h3 className="font-display text-2xl font-semibold text-plum-900">
              Personalización del Negocio (White-Label)
            </h3>
            <p className="text-xs text-plum-500">
              Cambiá la identidad visual y políticas del estudio en tiempo real para adaptar la demo a cada cliente.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">
                Nombre comercial
              </label>
              <input
                type="text"
                required
                value={settingsDraft.studioName}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, studioName: e.target.value })
                }
                className="w-full rounded-xl border border-blush-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">
                Subtítulo / Eslogan
              </label>
              <input
                type="text"
                value={settingsDraft.tagline}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, tagline: e.target.value })
                }
                className="w-full rounded-xl border border-blush-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">
                Dirección
              </label>
              <input
                type="text"
                value={settingsDraft.address}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, address: e.target.value })
                }
                className="w-full rounded-xl border border-blush-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">
                WhatsApp del estudio
              </label>
              <input
                type="text"
                value={settingsDraft.whatsappPhone}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, whatsappPhone: e.target.value })
                }
                className="w-full rounded-xl border border-blush-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">
                Seña online obligatoria (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                value={settingsDraft.defaultDepositPercent}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    defaultDepositPercent: e.target.value,
                  })
                }
                className="w-full rounded-xl border border-blush-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">
                Límite cancelación (horas antes)
              </label>
              <input
                type="number"
                min="0"
                max="168"
                value={settingsDraft.cancelHoursLimit}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    cancelHoursLimit: e.target.value,
                  })
                }
                className="w-full rounded-xl border border-blush-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold text-plum-700">Paleta de color</div>
            <div className="grid gap-2 sm:grid-cols-4">
              {Object.values(THEME_PRESETS).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    setSettingsDraft({ ...settingsDraft, themePreset: preset.id })
                  }
                  className={`flex items-center gap-2 rounded-2xl border p-3 text-xs font-semibold ${
                    settingsDraft.themePreset === preset.id
                      ? 'border-plum-900 bg-blush-50 ring-2 ring-blush-300'
                      : 'border-blush-200 bg-white'
                  }`}
                >
                  <span
                    className="h-5 w-5 rounded-full shrink-0"
                    style={{ backgroundColor: preset.swatch }}
                  />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2.5 rounded-2xl border border-blush-200 bg-ivory/70 p-3.5 text-xs font-medium text-plum-800">
            <input
              type="checkbox"
              checked={settingsDraft.demoModeEnabled}
              onChange={(e) =>
                setSettingsDraft({
                  ...settingsDraft,
                  demoModeEnabled: e.target.checked,
                })
              }
            />
            Mantener habilitado el acceso rápido por roles en pantalla de login (desactivar en producción real)
          </label>

          <button
            type="submit"
            className="rounded-2xl bg-blush-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blush-700"
          >
            Guardar y aplicar cambios
          </button>
        </form>
      )}

      <BookingModal
        isOpen={modalOpen}
        initialData={modalInitialData}
        services={services}
        staff={staff}
        userPermissions={userPerms}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          loadDashboard()
          showToast('Agenda actualizada.')
        }}
      />

      <ChangePasswordModal
        isOpen={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        onChanged={() => showToast('Tu contraseña se actualizó correctamente.')}
      />

      <StaffEditorModal
        isOpen={staffModalOpen}
        initialStaff={staffModalInitial}
        onClose={() => setStaffModalOpen(false)}
        onSaved={() => {
          loadDashboard()
          onBootstrapRefresh?.()
          showToast('Equipo actualizado correctamente.')
        }}
      />
    </div>
  )
}
