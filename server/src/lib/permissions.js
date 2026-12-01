export const PERMISSION_CATALOG = [
  { id: 'agenda.own', label: 'Ver y editar su propia agenda', group: 'Agenda' },
  { id: 'agenda.all', label: 'Ver y gestionar agenda de todo el equipo', group: 'Agenda' },
  { id: 'cashflow.view', label: 'Ver caja, pagos y registrar cobros en local', group: 'Caja y Tienda' },
  { id: 'orders.manage', label: 'Gestionar entregas de órdenes de tienda', group: 'Caja y Tienda' },
  { id: 'services.edit', label: 'Crear, editar y pausar tratamientos', group: 'Catálogo' },
  { id: 'store.edit', label: 'Administrar productos, stock, vouchers y packs', group: 'Catálogo' },
  { id: 'clients.edit', label: 'Ver todas las clientas, editar fichas y packs', group: 'Clientas' },
  { id: 'blocks.manage', label: 'Cargar feriados y bloqueos horarios', group: 'Equipo' },
  { id: 'team.manage', label: 'Configurar especialistas y horarios laborales', group: 'Equipo' },
  { id: 'users.manage', label: 'Administrar usuarios, claves y permisos', group: 'Seguridad' },
  { id: 'brand.edit', label: 'Personalizar marca, colores y reglas del estudio', group: 'Seguridad' },
]

export const ALL_PERMISSION_IDS = PERMISSION_CATALOG.map((p) => p.id)

export const ROLE_DEFAULT_PERMISSIONS = {
  OWNER: [...ALL_PERMISSION_IDS],
  RECEPTION: [
    'agenda.own',
    'agenda.all',
    'cashflow.view',
    'orders.manage',
    'services.edit',
    'store.edit',
    'clients.edit',
    'blocks.manage',
  ],
  SPECIALIST: ['agenda.own'],
}

export function resolveEffectivePermissions(user) {
  if (!user) return []
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    // Owner always retains security administration safeguards
    if (user.role === 'OWNER') {
      return Array.from(new Set([...user.permissions, 'users.manage']))
    }
    return user.permissions
  }
  return ROLE_DEFAULT_PERMISSIONS[user.role] || []
}

export function hasPermission(user, perm) {
  const perms = resolveEffectivePermissions(user)
  return perms.includes(perm)
}
