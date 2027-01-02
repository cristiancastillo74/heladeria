import React, { useEffect, useMemo, useState } from 'react';
import { AddIcon, DeleteIcon, EditIcon } from '../assets/icons';
import PaginatedTable from '../component/PaginatedTable';
import { showAlert } from '../component/DialogHost';
import { useAuth } from '../context/AuthContext';
import { useLoading, useLoadingEffect } from '../context/LoadingContext';
import {
  createRole,
  deleteRole,
  getPermissions,
  getRoles,
  updateRole
} from '../services/roleService';
import { matchesText } from '../utils/tableFilters';
import ButtonSpinner from '../component/ButtonSpinner';
import useSubmitLock from '../utils/useSubmitLock';

const emptyForm = {
  code: '',
  name: '',
  description: '',
  allBranches: false,
  permissionCodes: []
};

const errorMessage = (requestError, fallback) => {
  const response = requestError.response?.data;
  if (typeof response === 'string') return response;
  return response?.detail || response?.message || fallback;
};

export default function Roles() {
  const { hasPermission, isGlobalAdmin } = useAuth();
  const { runWithLoading } = useLoading();
  const canCreate = hasPermission('roles.create');
  const canUpdate = hasPermission('roles.update');
  const canDelete = hasPermission('roles.delete');
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [formError, setFormError] = useState('');
  const [editingRole, setEditingRole] = useState(null);
  const [saving, runLockedSave] = useSubmitLock(editingRole ? 'Editando...' : 'Guardando...');
  const [deleting, runLockedDelete] = useSubmitLock();
  const [form, setForm] = useState(emptyForm);
  const [filters, setFilters] = useState({ name: '', code: '', scope: '' });
  useLoadingEffect(loading, 'Cargando roles y permisos...');

  const loadData = async () => {
    setError('');
    try {
      const [roleData, permissionData] = await Promise.all([getRoles(), getPermissions()]);
      setRoles(roleData);
      setPermissions(permissionData);
    } catch (requestError) {
      setError(errorMessage(requestError, 'No se pudieron cargar los roles y permisos.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const permissionGroups = useMemo(() => {
    const grouped = new Map();
    permissions.forEach((permission) => {
      if (!grouped.has(permission.category)) grouped.set(permission.category, []);
      grouped.get(permission.category).push(permission);
    });
    return Array.from(grouped.entries())
      .map(([category, items]) => ({ category, items }))
      .sort((a, b) => a.category.localeCompare(b.category, 'es', { sensitivity: 'base' }));
  }, [permissions]);

  const filteredRoles = useMemo(() => roles.filter((role) => {
    const matchesScope = !filters.scope || String(Boolean(role.allBranches)) === filters.scope;
    return matchesText(role.name, filters.name)
      && matchesText(role.code, filters.code)
      && matchesScope;
  }), [roles, filters]);

  const canGrantPermission = (permission) => isGlobalAdmin || hasPermission(permission.code);

  const canEditRole = (role) => {
    if (role.code === 'ADMIN_GLOBAL') return false;
    if (isGlobalAdmin) return true;
    if (role.allBranches) return false;
    return (role.permissions || []).every((permission) => hasPermission(permission.code));
  };

  const openCreate = () => {
    setEditingRole(null);
    setForm(emptyForm);
    setFormError('');
    setSuccess('');
    document.getElementById('role_form_modal')?.showModal();
  };

  const openEdit = (role) => {
    setEditingRole(role);
    setForm({
      code: role.code || '',
      name: role.name || '',
      description: role.description || '',
      allBranches: Boolean(role.allBranches),
      permissionCodes: role.permissionCodes || (role.permissions || []).map((permission) => permission.code)
    });
    setFormError('');
    setSuccess('');
    document.getElementById('role_form_modal')?.showModal();
  };

  const closeForm = () => {
    document.getElementById('role_form_modal')?.close();
    setEditingRole(null);
    setForm(emptyForm);
    setFormError('');
  };

  const togglePermission = (code) => {
    setForm((current) => ({
      ...current,
      permissionCodes: current.permissionCodes.includes(code)
        ? current.permissionCodes.filter((item) => item !== code)
        : [...current.permissionCodes, code]
    }));
  };

  const toggleGroup = (groupPermissions) => {
    const grantableCodes = groupPermissions
      .filter(canGrantPermission)
      .map((permission) => permission.code);
    if (grantableCodes.length === 0) return;
    setForm((current) => {
      const allSelected = grantableCodes.every((code) => current.permissionCodes.includes(code));
      const nextCodes = allSelected
        ? current.permissionCodes.filter((code) => !grantableCodes.includes(code))
        : Array.from(new Set([...current.permissionCodes, ...grantableCodes]));
      return { ...current, permissionCodes: nextCodes };
    });
  };

  const handleSave = (event) => {
    event.preventDefault();
    return runLockedSave(async () => {
      setFormError('');
      setSuccess('');
      if (!form.name.trim()) {
        setFormError('El nombre del rol es obligatorio.');
        return;
      }
      const code = form.code.trim().toUpperCase();
      if (!/^[A-Z][A-Z0-9_]*$/.test(code)) {
        setFormError('El código debe iniciar con una letra y usar solo mayúsculas, números o guion bajo.');
        return;
      }
      const payload = {
        code,
        name: form.name.trim(),
        description: form.description.trim() || null,
        allBranches: Boolean(form.allBranches),
        permissionCodes: form.permissionCodes
      };
      try {
        if (editingRole) {
          await updateRole(editingRole.id, payload);
          setSuccess(`Rol ${payload.name} actualizado.`);
        } else {
          await createRole(payload);
          setSuccess(`Rol ${payload.name} creado.`);
        }
        await loadData();
        closeForm();
      } catch (requestError) {
        setFormError(errorMessage(requestError, 'No se pudo guardar el rol.'));
      }
    });
  };

  const handleDelete = (role) => runLockedDelete(async () => {
    const confirmed = await showAlert({
      title: 'Eliminar rol',
      message: `¿Eliminar el rol "${role.name}"? Los usuarios asignados a este rol deben reasignarse antes.`,
      variant: 'warning',
      showReject: true,
      acceptLabel: 'Eliminar',
      rejectLabel: 'Cancelar'
    });
    if (!confirmed) return;
    await runWithLoading('Eliminando...', async () => {
      setError('');
      setSuccess('');
      try {
        await deleteRole(role.id);
        setSuccess(`Rol ${role.name} eliminado.`);
        await loadData();
      } catch (requestError) {
        setError(errorMessage(requestError, 'No se pudo eliminar el rol.'));
      }
    });
  });

  if (loading) return <p className="p-8 text-center">Cargando roles y permisos...</p>;

  return (
    <section className="mx-auto max-w-7xl p-4 md:p-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-base-300 pb-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-primary">Administración</p>
          <h1 className="mt-1 text-3xl font-semibold">Roles y permisos</h1>
          <p className="mt-1 text-sm text-base-content/70">
            Configura qué pantallas, menús y acciones puede realizar cada rol.
          </p>
        </div>
        {canCreate && (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <AddIcon className="h-5 w-5" />
            Nuevo rol
          </button>
        )}
      </header>

      {error && <div className="alert alert-error mb-4" role="alert">{error}</div>}
      {success && <div className="alert alert-success mb-4" role="status">{success}</div>}

      <PaginatedTable
        columns={['ID', 'CÓDIGO', 'NOMBRE', 'ALCANCE', 'PERMISOS', 'USUARIOS', 'ACCIONES']}
        data={filteredRoles}
        filterTitle="Filtrar roles"
        filterFields={[
          { key: 'name', label: 'Nombre', type: 'text', placeholder: 'Buscar nombre...' },
          { key: 'code', label: 'Código', type: 'text', placeholder: 'Buscar código...' },
          {
            key: 'scope',
            label: 'Alcance',
            type: 'select',
            options: [
              { value: 'true', label: 'Todas las sucursales' },
              { value: 'false', label: 'Solo sucursal asignada' }
            ],
            allLabel: 'Todos los alcances'
          }
        ]}
        filterValues={filters}
        onFilterApply={(nextFilters) => setFilters({
          name: nextFilters.name || '',
          code: nextFilters.code || '',
          scope: nextFilters.scope || ''
        })}
        onFilterClear={() => setFilters({ name: '', code: '', scope: '' })}
        filasPorPagina={10}
        emptyMessage="No hay roles para mostrar."
        renderRow={(role) => (
          <tr key={role.id} className="hover:bg-base-300">
            <td className="text-center">{role.id}</td>
            <td className="text-center"><code>{role.code}</code></td>
            <td className="text-center">
              <span className="block font-medium">{role.name}</span>
              {role.description && <span className="block text-xs text-base-content/60">{role.description}</span>}
            </td>
            <td className="text-center">
              <span className={`badge ${role.allBranches ? 'badge-primary' : 'badge-ghost'}`}>
                {role.allBranches ? 'Todas las sucursales' : 'Sucursal asignada'}
              </span>
              {role.systemRole && <span className="badge badge-outline ml-1">Sistema</span>}
            </td>
            <td className="text-center">{(role.permissionCodes || []).length}</td>
            <td className="text-center">{role.userCount ?? 0}</td>
            <td>
              <div className="flex flex-wrap justify-center gap-2">
                {canUpdate && canEditRole(role) && (
                  <button
                    type="button"
                    className="btn btn-outline btn-warning btn-sm"
                    title="Editar rol"
                    aria-label={`Editar rol ${role.name}`}
                    onClick={() => openEdit(role)}
                  >
                    <EditIcon className="h-5 w-5" />
                  </button>
                )}
                {canDelete && !role.systemRole && canEditRole(role) && (
                  <button
                    type="button"
                    className="btn btn-outline btn-error btn-sm"
                    title="Eliminar rol"
                    aria-label={`Eliminar rol ${role.name}`}
                    onClick={() => handleDelete(role)}
                    disabled={deleting}
                  >
                    {deleting ? <ButtonSpinner /> : <DeleteIcon className="h-5 w-5" />}
                  </button>
                )}
              </div>
            </td>
          </tr>
        )}
        mobileRender={(role) => (
          <article key={role.id} className="min-w-0 rounded-md border border-base-300 bg-base-100 p-4 shadow-sm">
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="break-words font-semibold">{role.name}</h3>
                <p className="mt-1 text-xs text-base-content/65"><code>{role.code}</code> · ID #{role.id}</p>
              </div>
              <span className={`badge shrink-0 ${role.allBranches ? 'badge-primary' : 'badge-ghost'}`}>
                {role.allBranches ? 'Global' : 'Sucursal'}
              </span>
            </div>
            {role.description && <p className="mt-2 text-sm text-base-content/70">{role.description}</p>}
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-base-content/60">Permisos</dt><dd>{(role.permissionCodes || []).length}</dd></div>
              <div><dt className="text-xs text-base-content/60">Usuarios</dt><dd>{role.userCount ?? 0}</dd></div>
            </dl>
            <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-base-300 pt-2">
              {role.systemRole && <span className="badge badge-outline">Sistema</span>}
              {canUpdate && canEditRole(role) && (
                <button
                  type="button"
                  className="btn btn-outline btn-warning btn-sm"
                  title="Editar rol"
                  aria-label={`Editar rol ${role.name}`}
                  onClick={() => openEdit(role)}
                >
                  <EditIcon className="h-5 w-5" />
                </button>
              )}
              {canDelete && !role.systemRole && canEditRole(role) && (
                <button
                  type="button"
                  className="btn btn-outline btn-error btn-sm"
                  title="Eliminar rol"
                  aria-label={`Eliminar rol ${role.name}`}
                  onClick={() => handleDelete(role)}
                  disabled={deleting}
                >
                  {deleting ? <ButtonSpinner /> : <DeleteIcon className="h-5 w-5" />}
                </button>
              )}
            </div>
          </article>
        )}
        defaultSort={{ key: 'name', direction: 'asc' }}
        sortConfig={[
          { label: 'ID', key: 'id', type: 'number' },
          { label: 'CÓDIGO', key: 'code', type: 'string' },
          { label: 'NOMBRE', key: 'name', type: 'string' },
          { label: 'ALCANCE', key: 'allBranches', type: 'string' },
          { label: 'PERMISOS', key: 'permissionCodes', type: 'number' },
          { label: 'USUARIOS', key: 'userCount', type: 'number' }
        ]}
      />

      <dialog id="role_form_modal" className="modal">
        <div className="modal-box max-h-[90vh] w-11/12 max-w-5xl overflow-y-auto">
          <h2 className="text-xl font-semibold">{editingRole ? 'Editar rol' : 'Nuevo rol'}</h2>
          <form className="mt-5 space-y-4" onSubmit={handleSave}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="form-control">
                <span className="label-text mb-1">Código</span>
                <input
                  className="input input-bordered uppercase"
                  required
                  pattern="[A-Za-z][A-Za-z0-9_]*"
                  disabled={Boolean(editingRole?.systemRole) || Boolean(editingRole && editingRole.code === 'ADMIN_GLOBAL')}
                  value={form.code}
                  placeholder="EJ. SUPERVISOR"
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                />
                {editingRole?.systemRole && (
                  <span className="label-text-alt mt-1 text-base-content/60">El código de un rol del sistema no se puede cambiar.</span>
                )}
              </label>
              <label className="form-control">
                <span className="label-text mb-1">Nombre</span>
                <input
                  className="input input-bordered"
                  required
                  value={form.name}
                  placeholder="Nombre visible del rol"
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </label>
              <label className="form-control sm:col-span-2">
                <span className="label-text mb-1">Descripción</span>
                <textarea
                  className="textarea textarea-bordered min-h-20"
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                />
              </label>
              <label className={`label cursor-pointer justify-start gap-3 sm:col-span-2 ${!isGlobalAdmin ? 'cursor-not-allowed opacity-70' : ''}`}>
                <input
                  type="checkbox"
                  className="toggle toggle-primary"
                  checked={form.allBranches}
                  disabled={!isGlobalAdmin}
                  onChange={(event) => setForm({ ...form, allBranches: event.target.checked })}
                />
                <span className="label-text">
                  Acceso a todas las sucursales
                  <span className="block text-xs text-base-content/60">
                    Los usuarios con este rol podrán consultar y operar cualquier sucursal.
                  </span>
                </span>
              </label>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="font-semibold">Permisos</h3>
                <span className="text-xs text-base-content/60">
                  {form.permissionCodes.length} seleccionado{form.permissionCodes.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {permissionGroups.map((group) => {
                  const grantable = group.items.filter(canGrantPermission);
                  const allSelected = grantable.length > 0
                    && grantable.every((permission) => form.permissionCodes.includes(permission.code));
                  return (
                    <fieldset key={group.category} className="rounded border border-base-300 p-3">
                      <legend className="flex items-center gap-2 px-1 text-sm font-semibold">
                        {group.category}
                        {grantable.length > 0 ? (
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            onClick={() => toggleGroup(group.items)}
                          >
                            {allSelected ? 'Quitar todos' : 'Seleccionar todos'}
                          </button>
                        ) : (
                          <span className="text-xs font-normal text-base-content/50">Sin permisos asignables</span>
                        )}
                      </legend>
                      <div className="space-y-2">
                        {group.items.map((permission) => {
                          const grantableItem = canGrantPermission(permission);
                          return (
                            <label
                              key={permission.code}
                              className={`flex items-start gap-2 rounded p-1 ${grantableItem ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                              title={grantableItem ? permission.description : 'No posees este permiso para asignarlo'}
                            >
                              <input
                                type="checkbox"
                                className="checkbox checkbox-primary checkbox-sm mt-0.5"
                                checked={form.permissionCodes.includes(permission.code)}
                                disabled={!grantableItem}
                                onChange={() => togglePermission(permission.code)}
                              />
                              <span className="min-w-0">
                                <span className="block text-sm">{permission.name}</span>
                                <span className="block break-words text-xs text-base-content/60">
                                  <code>{permission.code}</code>
                                  {permission.description ? ` · ${permission.description}` : ''}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  );
                })}
              </div>
            </div>

            {formError && <p className="text-sm text-error" role="alert">{formError}</p>}
            <div className="modal-action">
              <button type="button" className="btn" onClick={closeForm}>Cancelar</button>
              <button type="submit" className="btn btn-primary" disabled={saving} aria-busy={saving}>
                {saving && <ButtonSpinner />}
                {saving ? 'Guardando...' : 'Guardar rol'}
              </button>
            </div>
          </form>
        </div>
        <form method="dialog" className="modal-backdrop"><button onClick={closeForm}>Cerrar</button></form>
      </dialog>
    </section>
  );
}
