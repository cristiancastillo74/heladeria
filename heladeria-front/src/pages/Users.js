import React, { useEffect, useMemo, useState } from 'react';
import PaginatedTable from '../component/PaginatedTable';
import { AddIcon, DeleteIcon, EditIcon } from '../assets/icons';
import { matchesText } from '../utils/tableFilters';
import ButtonSpinner from '../component/ButtonSpinner';
import useSubmitLock from '../utils/useSubmitLock';
import {
	createUser,
	deleteUser,
	getAssignableRoles,
	getUserBranches,
	getUsers,
	updateUser
} from '../services/userService';
import { useAuth } from '../context/AuthContext';
import { useLoadingEffect } from '../context/LoadingContext';

const emptyForm = {
	firstName: '', lastName: '', dui: '', phone: '', address: '', salary: '',
	workDays: '', username: '', password: '', roleIds: [], branchId: ''
};

const errorMessage = (requestError, fallback) => {
	const response = requestError.response?.data;
	if (typeof response === 'string') return response;
	return response?.detail || response?.message || fallback;
};

export default function Users() {
	const { currentUser, activeBranchId, isGlobalAdmin, hasPermission } = useAuth();
	const canCreate = hasPermission('users.create');
	const canUpdate = hasPermission('users.update');
	const canDelete = hasPermission('users.delete');
	const [users, setUsers] = useState([]);
	const [roles, setRoles] = useState([]);
	const [branches, setBranches] = useState([]);
	const [form, setForm] = useState(emptyForm);
	const [editingUserId, setEditingUserId] = useState(null);
	const [isLoading, setIsLoading] = useState(true);
	const [isSaving, runLockedSave] = useSubmitLock(editingUserId ? 'Editando...' : 'Guardando...');
	const [isDeleting, runLockedDelete] = useSubmitLock('Eliminando...');
	const [error, setError] = useState('');
	const [formError, setFormError] = useState('');
	const [success, setSuccess] = useState('');
	const [pendingDelete, setPendingDelete] = useState(null);
	const [filters, setFilters] = useState({ username: '', name: '', role: '' });
	useLoadingEffect(isLoading, 'Cargando usuarios...');

	const filteredUsers = useMemo(() => users.filter((user) => {
		const roleList = Array.isArray(user.roles) ? user.roles : [];
		const matchesRole = !filters.role || roleList.some((role) => role.code === filters.role);
		return matchesText(user.username, filters.username)
			&& matchesText(`${user.firstName || ''} ${user.lastName || ''}`, filters.name)
			&& matchesRole;
	}), [users, filters]);

	const selectedRoles = useMemo(
		() => roles.filter((role) => form.roleIds.includes(role.id)),
		[roles, form.roleIds]
	);
	const includesGlobalRole = selectedRoles.some((role) => role.allBranches);
	const editingSelf = editingUserId === currentUser?.id;

	const loadData = async () => {
		setError('');
		try {
			const [userData, roleData, branchData] = await Promise.all([
				getUsers(), getAssignableRoles(), getUserBranches()
			]);
			setUsers(userData);
			setRoles(roleData);
			setBranches(branchData);
		} catch (requestError) {
			setError(errorMessage(requestError, 'No se pudo cargar la gestión de usuarios.'));
		} finally {
			setIsLoading(false);
		}
	};

	useEffect(() => {
		loadData();
	}, []);

	const openCreate = () => {
		setEditingUserId(null);
		setSuccess('');
		setError('');
		setFormError('');
		setForm({
			...emptyForm,
			roleIds: [],
			branchId: isGlobalAdmin ? '' : String(activeBranchId || branches[0]?.id || '')
		});
	};

	const openEdit = (user) => {
		setEditingUserId(user.id);
		setSuccess('');
		setError('');
		setFormError('');
		setForm({
			firstName: user.firstName || '',
			lastName: user.lastName || '',
			dui: user.dui || '',
			phone: user.phone || '',
			address: user.address || '',
			salary: user.salary ?? '',
			workDays: user.workDays || '',
			username: user.username || '',
			password: '',
			roleIds: (user.roles || []).map((role) => role.id),
			branchId: user.branchId ? String(user.branchId) : ''
		});
	};

	const closeForm = () => {
		document.getElementById('user_form_modal')?.close();
		setEditingUserId(null);
		setForm(emptyForm);
		setFormError('');
	};

	const toggleRole = (roleId) => {
		setForm((current) => ({
			...current,
			roleIds: current.roleIds.includes(roleId)
				? current.roleIds.filter((id) => id !== roleId)
				: [...current.roleIds, roleId]
		}));
	};

	const handleSave = (event) => {
		event.preventDefault();
		return runLockedSave(async () => {
			setError('');
			setFormError('');
			if (form.roleIds.length === 0) {
				setFormError('Selecciona al menos un rol.');
				return;
			}
			if (!includesGlobalRole && !form.branchId) {
				setFormError('Selecciona una sucursal para los roles elegidos.');
				return;
			}
			const userPayload = {
				firstName: form.firstName,
				lastName: form.lastName,
				dui: form.dui,
				phone: form.phone,
				address: form.address,
				salary: form.salary === '' ? null : Number(form.salary),
				workDays: form.workDays,
				username: form.username,
				password: form.password,
				roleIds: form.roleIds.map(Number),
				branchId: form.branchId ? Number(form.branchId) : null
			};

			try {
				if (editingUserId) {
					await updateUser(editingUserId, userPayload);
					setSuccess('Usuario actualizado.');
				} else {
					await createUser(userPayload);
					setSuccess('Usuario creado.');
				}
				await loadData();
				closeForm();
			} catch (requestError) {
				setFormError(errorMessage(requestError, 'No se pudo guardar el usuario.'));
			}
		});
	};

	const handleDelete = () => runLockedDelete(async () => {
		if (!pendingDelete) return;
		setError('');
		try {
			await deleteUser(pendingDelete.id);
			setUsers((currentUsers) => currentUsers.filter((user) => user.id !== pendingDelete.id));
			setSuccess(`Se eliminó el usuario ${pendingDelete.username}.`);
			setPendingDelete(null);
		} catch (requestError) {
			setError(errorMessage(requestError, 'No se pudo eliminar el usuario.'));
			setPendingDelete(null);
		}
	});

	if (isLoading) return <p className="p-8 text-center">Cargando usuarios...</p>;

	return (
		<section className="mx-auto max-w-7xl p-4 md:p-8">
			<header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-base-300 pb-4">
				<div>
					<p className="text-xs font-bold uppercase tracking-widest text-primary">Administración</p>
					<h1 className="mt-1 text-3xl font-semibold">Usuarios y roles</h1>
					<p className="mt-1 text-sm text-base-content/70">
						{isGlobalAdmin ? 'Gestión de todas las sucursales' : `Personal de ${branches[0]?.name || 'tu sucursal'}`}
					</p>
				</div>
				{canCreate && (
					<button className="btn btn-primary" onClick={() => {
						openCreate();
						document.getElementById('user_form_modal')?.showModal();
					}}>
						<AddIcon className="h-5 w-5" />
						Nuevo usuario
					</button>
				)}
			</header>

			{error && <div className="alert alert-error mb-4" role="alert">{error}</div>}
			{success && <div className="alert alert-success mb-4" role="status">{success}</div>}

			<PaginatedTable
				auditType="UserManagementController:api-users"
				columns={['Usuario', 'Nombre', 'Rol', 'Sucursal', 'Teléfono', 'Acciones']}
				data={filteredUsers}
				filterTitle="Filtrar usuarios"
				filterFields={[
					{ key: 'username', label: 'Usuario', type: 'text', placeholder: 'Buscar usuario...' },
					{ key: 'name', label: 'Nombre', type: 'text', placeholder: 'Buscar nombre...' },
					{
						key: 'role',
						label: 'Rol',
						type: 'select',
						options: roles.map((role) => ({ value: role.code, label: role.name })),
						allLabel: 'Todos los roles'
					}
				]}
				filterValues={filters}
				onFilterApply={(nextFilters) => setFilters({
					username: nextFilters.username || '',
					name: nextFilters.name || '',
					role: nextFilters.role || ''
				})}
				onFilterClear={() => setFilters({ username: '', name: '', role: '' })}
				filasPorPagina={10}
				renderRow={(user) => (
					<tr key={user.id}>
						<td className="font-medium">{user.username}</td>
						<td>{user.firstName} {user.lastName}</td>
						<td>
							<div className="flex flex-wrap gap-1">
								{(user.roles || []).length > 0
									? user.roles.map((role) => (
										<span key={role.id} className="badge badge-outline" title={role.code}>{role.name}</span>
									))
									: <span className="badge badge-outline">{user.role}</span>}
							</div>
						</td>
						<td>{user.branchName || (user.allBranches ? 'Global' : '—')}</td>
						<td>{user.phone || '—'}</td>
						<td className="whitespace-nowrap">
							<div className="flex flex-wrap gap-2">
								{canUpdate && (
									<button className="btn btn-outline btn-warning btn-sm" title="Editar usuario" aria-label="Editar usuario" onClick={() => {
										openEdit(user);
										document.getElementById('user_form_modal')?.showModal();
									}}>
										<EditIcon className="h-5 w-5" />
									</button>
								)}
								{canDelete && user.id !== currentUser?.id && (
									<button className="btn btn-outline btn-error btn-sm" title="Eliminar usuario" aria-label="Eliminar usuario" onClick={() => setPendingDelete(user)}>
										<DeleteIcon className="h-5 w-5" />
									</button>
								)}
							</div>
						</td>
					</tr>
				)}
				mobileRender={(user) => (
					<article key={user.id} className="min-w-0 rounded-md border border-base-300 bg-base-100 p-4 shadow-sm">
						<div className="flex min-w-0 items-start justify-between gap-3">
							<div className="min-w-0">
								<h3 className="break-words font-semibold">{user.username}</h3>
								<p className="mt-1 text-xs text-base-content/65">{user.firstName} {user.lastName}</p>
							</div>
							<div className="flex shrink-0 flex-wrap justify-end gap-1">
								{(user.roles || []).map((role) => (
									<span key={role.id} className="badge badge-outline" title={role.code}>{role.name}</span>
								))}
							</div>
						</div>
						<dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
							<div><dt className="text-xs text-base-content/60">Sucursal</dt><dd>{user.branchName || (user.allBranches ? 'Global' : '—')}</dd></div>
							<div><dt className="text-xs text-base-content/60">Teléfono</dt><dd>{user.phone || '—'}</dd></div>
						</dl>
						<div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-base-300 pt-2">
							{canUpdate && (
								<button className="btn btn-outline btn-warning btn-sm" title="Editar usuario" aria-label="Editar usuario" onClick={() => {
									openEdit(user);
									document.getElementById('user_form_modal')?.showModal();
								}}>
									<EditIcon className="h-5 w-5" />
								</button>
							)}
							{canDelete && user.id !== currentUser?.id && (
								<button className="btn btn-outline btn-error btn-sm" title="Eliminar usuario" aria-label="Eliminar usuario" onClick={() => setPendingDelete(user)}>
									<DeleteIcon className="h-5 w-5" />
								</button>
							)}
						</div>
					</article>
				)}
				defaultSort={{ key: 'id', direction: 'desc' }}
				sortConfig={[
					{ label: 'Usuario', key: 'username', type: 'string' },
					{ label: 'Nombre', key: 'firstName', type: 'string' },
					{ label: 'Rol', key: 'role', type: 'string' },
					{ label: 'Sucursal', key: 'branchName', type: 'string' },
					{ label: 'Teléfono', key: 'phone', type: 'string' }
				]}
			/>

			<dialog id="user_form_modal" className="modal">
				<div className="modal-box max-w-2xl">
					<h2 className="text-xl font-semibold">{editingUserId ? 'Editar usuario' : 'Crear usuario'}</h2>
					<form className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={handleSave}>
						<label className="form-control"><span className="label-text mb-1">Nombre</span><input className="input input-bordered" required value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} /></label>
						<label className="form-control"><span className="label-text mb-1">Apellido</span><input className="input input-bordered" required value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} /></label>
						<label className="form-control"><span className="label-text mb-1">Nombre de usuario</span><input className="input input-bordered" required autoComplete="username" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} /></label>
						<label className="form-control"><span className="label-text mb-1">{editingUserId ? 'Nueva contraseña (opcional)' : 'Contraseña'}</span><input className="input input-bordered" type="password" required={!editingUserId} minLength={6} autoComplete="new-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label>
						<label className="form-control"><span className="label-text mb-1">DUI</span><input className="input input-bordered" value={form.dui} onChange={(event) => setForm({ ...form, dui: event.target.value })} /></label>
						<label className="form-control"><span className="label-text mb-1">Teléfono</span><input className="input input-bordered" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
						<label className="form-control"><span className="label-text mb-1">Salario</span><input className="input input-bordered" type="number" min="0" step="0.01" value={form.salary} onChange={(event) => setForm({ ...form, salary: event.target.value })} /></label>
						<label className="form-control"><span className="label-text mb-1">Días de trabajo</span><input className="input input-bordered" value={form.workDays} onChange={(event) => setForm({ ...form, workDays: event.target.value })} /></label>
						<fieldset className="form-control sm:col-span-2">
							<legend className="label-text mb-2">Roles</legend>
							{editingSelf && (
								<p className="mb-2 text-xs text-base-content/60">No puedes cambiar tus propios roles.</p>
							)}
							<div className="grid max-h-64 grid-cols-1 gap-2 overflow-y-auto rounded border border-base-300 p-2 sm:grid-cols-2">
								{roles.map((role) => (
									<label key={role.id} className={`flex cursor-pointer items-start gap-2 rounded border border-base-300 p-2 ${editingSelf ? 'cursor-not-allowed opacity-70' : ''}`}>
										<input
											type="checkbox"
											className="checkbox checkbox-primary checkbox-sm mt-0.5"
											checked={form.roleIds.includes(role.id)}
											disabled={editingSelf}
											onChange={() => toggleRole(role.id)}
										/>
										<span className="min-w-0">
											<span className="block text-sm font-medium">
												{role.name}
												{role.allBranches && <span className="badge badge-primary badge-xs ml-1">Global</span>}
											</span>
											<span className="block break-words text-xs text-base-content/60">
												{role.code}{role.description ? ` · ${role.description}` : ''}
											</span>
										</span>
									</label>
								))}
								{roles.length === 0 && (
									<p className="p-2 text-sm text-base-content/60">No hay roles disponibles para asignar.</p>
								)}
							</div>
						</fieldset>
						<label className="form-control">
							<span className="label-text mb-1">Sucursal</span>
							<select
								className="select select-bordered"
								required={!includesGlobalRole && isGlobalAdmin}
								disabled={!isGlobalAdmin}
								value={form.branchId}
								onChange={(event) => setForm({ ...form, branchId: event.target.value })}
							>
								{isGlobalAdmin && <option value="">Sin sucursal (solo roles globales)</option>}
								{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
							</select>
						</label>
						<label className="form-control sm:col-span-2"><span className="label-text mb-1">Dirección</span><input className="input input-bordered" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></label>
						{formError && <p className="text-sm text-error sm:col-span-2" role="alert">{formError}</p>}
						<div className="modal-action sm:col-span-2">
							<button type="button" className="btn" onClick={closeForm}>Cancelar</button>
							<button type="submit" className="btn btn-primary" disabled={isSaving} aria-busy={isSaving}>
								{isSaving && <ButtonSpinner />}
								{isSaving ? 'Guardando...' : 'Guardar usuario'}
							</button>
						</div>
					</form>
				</div>
				<form method="dialog" className="modal-backdrop"><button onClick={closeForm}>Cerrar</button></form>
			</dialog>

			{pendingDelete && (
				<dialog open className="modal modal-open">
					<div className="modal-box">
						<h2 className="text-lg font-semibold">Eliminar usuario</h2>
						<p className="py-4">¿Eliminar la cuenta de <strong>{pendingDelete.username}</strong>? Esta acción no se puede deshacer.</p>
						<div className="modal-action">
							<button className="btn" onClick={() => setPendingDelete(null)}>Cancelar</button>
							<button className="btn btn-error" onClick={handleDelete} disabled={isDeleting} aria-busy={isDeleting}>
								{isDeleting && <ButtonSpinner />}
								{isDeleting ? 'Eliminando...' : 'Eliminar'}
							</button>
						</div>
					</div>
					<button className="modal-backdrop" aria-label="Cerrar confirmación" onClick={() => setPendingDelete(null)} />
				</dialog>
			)}
		</section>
	);
}
