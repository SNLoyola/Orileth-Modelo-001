import { useState, useMemo } from 'react'
import { Plus, ShieldCheck, KeyRound, Check, X, UserCog } from 'lucide-react'
import { apiFetch } from '../api/client'

const ROLE_LABELS = {
  OWNER: { label: 'Dueña', badge: 'bg-plum-900 text-white' },
  RECEPTION: { label: 'Recepción', badge: 'bg-blush-100 text-blush-700 border border-blush-200' },
  SPECIALIST: { label: 'Especialista', badge: 'bg-emerald-50 text-emerald-800 border border-emerald-200' },
}

export function UsersAccessTab({
  users,
  staff,
  permissionCatalog,
  roleDefaultPermissions,
  currentUserId,
  onRefresh,
  showToast,
}) {
  const [editingUser, setEditingUser] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const groupedCatalog = useMemo(() => {
    const groups = {}
    for (const p of permissionCatalog) {
      if (!groups[p.group]) groups[p.group] = []
      groups[p.group].push(p)
    }
    return Object.entries(groups)
  }, [permissionCatalog])

  const openCreate = () => {
    setError('')
    setEditingUser({
      name: '',
      email: '',
      password: '',
      role: 'RECEPTION',
      staffProfileId: '',
      active: true,
      permissions: [...(roleDefaultPermissions?.RECEPTION || [])],
    })
  }

  const openEdit = (u) => {
    setError('')
    setEditingUser({
      id: u.id,
      name: u.name,
      email: u.email,
      newPassword: '',
      role: u.role,
      staffProfileId: u.staffProfileId || '',
      active: u.active,
      permissions: [...(u.permissions || [])],
    })
  }

  const togglePermission = (permId) => {
    setEditingUser((prev) => {
      const has = prev.permissions.includes(permId)
      const next = has
        ? prev.permissions.filter((p) => p !== permId)
        : [...prev.permissions, permId]
      return { ...prev, permissions: next }
    })
  }

  const handleRoleChange = (nextRole) => {
    const defaults = roleDefaultPermissions?.[nextRole] || []
    setEditingUser((prev) => ({
      ...prev,
      role: nextRole,
      permissions: [...defaults],
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      if (editingUser.id) {
        await apiFetch(`/api/admin/users/${editingUser.id}`, {
          method: 'PATCH',
          body: {
            name: editingUser.name,
            email: editingUser.email,
            role: editingUser.role,
            staffProfileId: editingUser.staffProfileId || null,
            active: editingUser.active,
            permissions: editingUser.permissions,
            ...(editingUser.newPassword ? { newPassword: editingUser.newPassword } : {}),
          },
        })
        showToast('Usuario y permisos actualizados.')
      } else {
        await apiFetch('/api/admin/users', {
          method: 'POST',
          body: {
            name: editingUser.name,
            email: editingUser.email,
            password: editingUser.password,
            role: editingUser.role,
            staffProfileId: editingUser.staffProfileId || null,
            active: editingUser.active,
            permissions: editingUser.permissions,
          },
        })
        showToast('Nuevo usuario creado.')
      }
      setEditingUser(null)
      await onRefresh()
    } catch (err) {
      setError(err.message || 'No se pudo guardar el usuario.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-2xl font-semibold text-plum-900">
            Usuarios, Contraseñas y Permisos
          </h3>
          <p className="text-xs text-plum-500">
            Partí de un rol base (Dueña, Recepción, Especialista) y personalizá cada permiso por empleado.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blush-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blush-700"
        >
          <Plus className="h-4 w-4" />
          Nuevo usuario
        </button>
      </div>

      {editingUser && (
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl border border-blush-300 bg-white p-5 shadow-soft space-y-5"
        >
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-2 font-display text-xl font-semibold text-plum-900">
              <UserCog className="h-5 w-5 text-blush-600" />
              {editingUser.id ? `Editar acceso · ${editingUser.name}` : 'Crear nuevo acceso'}
            </h4>
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="rounded-xl p-1.5 text-plum-500 hover:bg-blush-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">Nombre *</label>
              <input
                type="text"
                required
                value={editingUser.name}
                onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                className="w-full rounded-xl border border-blush-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">Email *</label>
              <input
                type="email"
                required
                value={editingUser.email}
                onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                className="w-full rounded-xl border border-blush-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">Jerarquía base</label>
              <select
                value={editingUser.role}
                onChange={(e) => handleRoleChange(e.target.value)}
                className="w-full rounded-xl border border-blush-200 px-3 py-2 text-sm"
              >
                <option value="OWNER">Dueña (Acceso completo)</option>
                <option value="RECEPTION">Recepción</option>
                <option value="SPECIALIST">Especialista</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-plum-700">
                Vincular a Especialista
              </label>
              <select
                value={editingUser.staffProfileId}
                onChange={(e) =>
                  setEditingUser({ ...editingUser, staffProfileId: e.target.value })
                }
                className="w-full rounded-xl border border-blush-200 px-3 py-2 text-sm"
              >
                <option value="">Sin perfil de cabina</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-plum-700">
                <KeyRound className="h-3.5 w-3.5 text-blush-600" />
                {editingUser.id
                  ? 'Nueva contraseña (dejar vacío para mantener la actual)'
                  : 'Contraseña inicial (mín. 8 caracteres) *'}
              </label>
              <input
                type="password"
                required={!editingUser.id}
                minLength={editingUser.id ? 0 : 8}
                value={editingUser.id ? editingUser.newPassword : editingUser.password}
                onChange={(e) =>
                  setEditingUser(
                    editingUser.id
                      ? { ...editingUser, newPassword: e.target.value }
                      : { ...editingUser, password: e.target.value }
                  )
                }
                placeholder="••••••••"
                className="w-full rounded-xl border border-blush-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-plum-800">
                <input
                  type="checkbox"
                  checked={editingUser.active}
                  disabled={editingUser.id === currentUserId}
                  onChange={(e) =>
                    setEditingUser({ ...editingUser, active: e.target.checked })
                  }
                />
                Cuenta activa (puede iniciar sesión)
              </label>
            </div>
          </div>

          {/* Granular Permissions */}
          <div className="rounded-2xl border border-blush-100 bg-ivory/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-plum-900">
                <ShieldCheck className="h-4 w-4 text-blush-600" />
                Permisos granulares asignados ({editingUser.permissions.length})
              </div>
              <button
                type="button"
                onClick={() => handleRoleChange(editingUser.role)}
                className="text-[11px] font-semibold text-blush-700 hover:underline"
              >
                Restaurar sugeridos de {ROLE_LABELS[editingUser.role]?.label}
              </button>
            </div>

            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {groupedCatalog.map(([groupName, perms]) => (
                <div
                  key={groupName}
                  className="rounded-xl border border-blush-100 bg-white p-3 space-y-2"
                >
                  <div className="text-[11px] font-bold uppercase tracking-wider text-plum-500">
                    {groupName}
                  </div>
                  {perms.map((perm) => {
                    const checked = editingUser.permissions.includes(perm.id)
                    return (
                      <label
                        key={perm.id}
                        className="flex cursor-pointer items-start gap-2 text-xs text-plum-800"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePermission(perm.id)}
                          className="mt-0.5"
                        />
                        <span>{perm.label}</span>
                      </label>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="rounded-xl border border-blush-200 px-4 py-2 text-xs font-semibold"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blush-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blush-700 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {saving ? 'Guardando...' : 'Guardar usuario'}
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {users.map((u) => {
          const roleCfg = ROLE_LABELS[u.role] || ROLE_LABELS.SPECIALIST
          const linkedStaff = staff.find((s) => s.id === u.staffProfileId)
          return (
            <div
              key={u.id}
              className={`rounded-3xl border bg-white p-5 shadow-card ${
                u.active ? 'border-blush-200/80' : 'border-stone-200 opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-semibold text-plum-900">{u.name}</h4>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${roleCfg.badge}`}>
                      {roleCfg.label}
                    </span>
                    {!u.active && (
                      <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">
                        Inactivo
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-plum-500">{u.email}</div>
                  {linkedStaff && (
                    <div className="mt-0.5 text-[11px] font-medium text-blush-700">
                      Agenda vinculada: {linkedStaff.name}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openEdit(u)}
                  className="rounded-xl border border-blush-200 px-3 py-1.5 text-xs font-semibold text-plum-700 hover:bg-blush-50"
                >
                  Editar / Clave
                </button>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-blush-100 pt-3">
                {(u.permissions || []).map((pid) => {
                  const meta = permissionCatalog.find((p) => p.id === pid)
                  return (
                    <span
                      key={pid}
                      className="rounded-lg bg-ivory px-2 py-0.5 text-[10px] font-medium text-plum-700 border border-blush-100"
                    >
                      {meta?.label || pid}
                    </span>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
