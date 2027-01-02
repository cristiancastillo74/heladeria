import React, { useEffect, useMemo, useState } from 'react';
import { AddIcon, DeleteIcon, EditIcon } from '../assets/icons';
import AuditLogButton from '../component/AuditLogButton';
import BrandingSettings from '../component/BrandingSettings';
import PaginatedTable from '../component/PaginatedTable';
import ProductExtrasSettings from '../component/ProductExtrasSettings';
import ButtonSpinner from '../component/ButtonSpinner';
import { showAlert } from '../component/DialogHost';
import { useAuth } from '../context/AuthContext';
import { useLoading, useLoadingEffect } from '../context/LoadingContext';
import { matchesText } from '../utils/tableFilters';
import useSubmitLock from '../utils/useSubmitLock';
import {
  branchAdminService,
  categoryAdminService,
  cylinderTypeAdminService,
  productStatusAdminService,
  getProductInventoryThresholds,
  updateProductInventoryThreshold,
  getCylinderInventoryThresholds,
  updateCylinderInventoryThreshold
} from '../services/adminConfigService';

const sections = [
  { id: 'branches', label: 'Sucursales' },
  { id: 'categories', label: 'Categorías' },
  { id: 'productStatuses', label: 'Estados de producto' },
  { id: 'cylinderTypes', label: 'Tipos de cilindro' },
  { id: 'productExtras', label: 'Productos extras' },
  { id: 'productThresholds', label: 'Mínimos por producto' },
  { id: 'cylinderThresholds', label: 'Alertas de cilindro' },
  { id: 'branding', label: 'Marca y apariencia' }
];

const services = {
  branches: branchAdminService,
  categories: categoryAdminService,
  productStatuses: productStatusAdminService,
  cylinderTypes: cylinderTypeAdminService
};

const sectionPermissions = {
  branches: 'settings.branches',
  categories: 'settings.categories',
  productStatuses: 'settings.product-statuses',
  cylinderTypes: 'settings.cylinder-types',
  productExtras: 'settings.product-extras',
  productThresholds: 'settings.thresholds',
  cylinderThresholds: 'settings.thresholds',
  branding: 'settings.branding'
};

const blankEntry = { name: '', location: '', phone: '', fraction: '' };

const auditTypes = {
  branches: 'AdminConfigurationController:api-admin-branches',
  categories: 'AdminConfigurationController:api-admin-categories',
  productStatuses: 'AdminConfigurationController:api-admin-product-statuses',
  cylinderTypes: 'AdminConfigurationController:api-admin-cylinder-types',
  productThresholds: 'AdminConfigurationController:api-admin-inventory-thresholds-products',
  cylinderThresholds: 'AdminConfigurationController:api-admin-inventory-thresholds-cylinders',
  branding: 'BrandingController:api-branding'
};

const tableColumns = {
  branches: ['ID', 'NOMBRE', 'UBICACIÓN', 'TELÉFONO', 'ACCIONES'],
  categories: ['ID', 'NOMBRE', 'ACCIONES'],
  productStatuses: ['ID', 'NOMBRE', 'ACCIONES'],
  cylinderTypes: ['ID', 'NOMBRE', 'FRACCIÓN', 'ACCIONES'],
  productThresholds: ['ID', 'PRODUCTO', 'STOCK MÍNIMO', 'ACCIONES'],
  cylinderThresholds: ['ID', 'CILINDRO', 'PORCENTAJE MÍNIMO', 'ACCIONES']
};

const tableSortConfigs = {
  branches: [
    { label: 'ID', key: 'id', type: 'number' },
    { label: 'NOMBRE', key: 'name', type: 'string' },
    { label: 'UBICACIÓN', key: 'location', type: 'string' },
    { label: 'TELÉFONO', key: 'phone', type: 'string' }
  ],
  categories: [
    { label: 'ID', key: 'id', type: 'number' },
    { label: 'NOMBRE', key: 'name', type: 'string' }
  ],
  productStatuses: [
    { label: 'ID', key: 'id', type: 'number' },
    { label: 'NOMBRE', key: 'name', type: 'string' }
  ],
  cylinderTypes: [
    { label: 'ID', key: 'id', type: 'number' },
    { label: 'NOMBRE', key: 'name', type: 'string' },
    { label: 'FRACCIÓN', key: 'fraction', type: 'number' }
  ],
  productThresholds: [
    { label: 'ID', key: 'id', type: 'number' },
    { label: 'PRODUCTO', key: 'name', type: 'string' },
    { label: 'STOCK MÍNIMO', key: 'threshold', type: 'number' }
  ],
  cylinderThresholds: [
    { label: 'ID', key: 'id', type: 'number' },
    { label: 'CILINDRO', key: 'name', type: 'string' },
    { label: 'PORCENTAJE MÍNIMO', key: 'threshold', type: 'number' }
  ]
};

export default function AdminSettings() {
  const { hasPermission } = useAuth();
  const { runWithLoading } = useLoading();
  const allowedSections = sections.filter((section) =>
    hasPermission(`${sectionPermissions[section.id]}.view`)
  );
  const allowedSectionIds = allowedSections.map((section) => section.id).join(',');
  const [activeSection, setActiveSection] = useState(() => allowedSections[0]?.id || '');
  const [data, setData] = useState({
    branches: [], categories: [], productStatuses: [], cylinderTypes: [],
    productThresholds: [], cylinderThresholds: []
  });
  const [entry, setEntry] = useState(blankEntry);
  const [editingId, setEditingId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, runLockedSave] = useSubmitLock(editingId ? 'Editando...' : 'Guardando...');
  const [isDeleting, runLockedDelete] = useSubmitLock();
  const [savingThreshold, runLockedThresholdSave] = useSubmitLock('Guardando...');
  const [savingThresholdId, setSavingThresholdId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [thresholdValues, setThresholdValues] = useState({});
  const [filters, setFilters] = useState({ name: '' });
  const sectionLoading = isLoading
    && Boolean(activeSection)
    && activeSection !== 'branding'
    && activeSection !== 'productExtras';
  useLoadingEffect(sectionLoading, 'Cargando configuración...');

  const activePrefix = sectionPermissions[activeSection] || '';
  const canCreate = Boolean(activePrefix) && hasPermission(`${activePrefix}.create`);
  const canUpdate = Boolean(activePrefix) && hasPermission(`${activePrefix}.update`);
  const canDelete = Boolean(activePrefix) && hasPermission(`${activePrefix}.delete`);
  const canUpdateThresholds = hasPermission('settings.thresholds.update');

  const isThresholdSectionFor = (section) => ['productThresholds', 'cylinderThresholds'].includes(section);
  const loadThresholds = async (section) => section === 'productThresholds'
    ? getProductInventoryThresholds()
    : getCylinderInventoryThresholds();

  const loadSection = async (section = activeSection) => {
    setError('');
    setIsLoading(true);
    try {
      const values = isThresholdSectionFor(section)
        ? await loadThresholds(section)
        : await services[section].list();
      setData((current) => ({ ...current, [section]: values }));
    } catch (requestError) {
      setError(requestError.response?.data?.detail || requestError.response?.data?.message || 'No se pudo cargar la configuración.');
    } finally {
      setIsLoading(false);
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!activeSection) {
      setIsLoading(false);
      return;
    }
    if (allowedSections.length > 0 && !allowedSections.some((section) => section.id === activeSection)) {
      selectSection(allowedSections[0].id);
      return;
    }
    if (activeSection === 'productExtras' || activeSection === 'branding') {
      setIsLoading(false);
      return;
    }
    loadSection(activeSection);
  }, [activeSection, allowedSectionIds]);

  const selectSection = (section) => {
    setActiveSection(section);
    setEditingId(null);
    setEntry(blankEntry);
    setThresholdValues({});
    setFilters({ name: '' });
    setError('');
    setSuccess('');
  };

  const beginEdit = (item) => {
    setEditingId(item.id);
    setEntry({
      name: item.name || '',
      location: item.location || '',
      phone: item.phone || '',
      fraction: item.fraction ?? ''
    });
    setError('');
  };

  const resetForm = () => {
    setEditingId(null);
    setEntry(blankEntry);
    setError('');
  };

  const saveEntry = (event) => {
    event.preventDefault();
    return runLockedSave(async () => {
      setError('');
      setSuccess('');
      const payload = activeSection === 'branches'
        ? { name: entry.name.trim(), location: entry.location.trim(), phone: entry.phone.trim() }
        : activeSection === 'cylinderTypes'
          ? { name: entry.name.trim(), fraction: Number(entry.fraction) }
          : { name: entry.name.trim() };

      try {
        if (editingId) {
          await services[activeSection].update(editingId, payload);
          setSuccess('Cambios guardados.');
        } else {
          await services[activeSection].create(payload);
          setSuccess('Registro creado.');
        }
        resetForm();
        await loadSection(activeSection);
      } catch (requestError) {
        setError(requestError.response?.data?.detail || requestError.response?.data?.message || 'No se pudo guardar. Revisa si el nombre ya existe.');
      }
    });
  };

  const removeEntry = (item) => runLockedDelete(async () => {
    const confirmed = await showAlert({
      title: 'Confirmar eliminación',
      message: `¿Eliminar "${item.name}"?`,
      variant: 'warning',
      showReject: true,
      acceptLabel: 'Aceptar',
      rejectLabel: 'Rechazar'
    });
    if (!confirmed) return;
    await runWithLoading('Eliminando...', async () => {
      setError('');
      setSuccess('');
      try {
        await services[activeSection].remove(item.id);
        setSuccess('Registro eliminado.');
        await loadSection(activeSection);
      } catch (requestError) {
        setError(requestError.response?.data?.detail || requestError.response?.data?.message || 'No se pudo eliminar; puede estar en uso.');
      }
    });
  });

  const saveThreshold = (item) => runLockedThresholdSave(async () => {
    setError('');
    setSuccess('');
    const threshold = Number(thresholdValues[item.id] ?? item.threshold);
    if (!Number.isFinite(threshold) || threshold < 0 || (activeSection === 'cylinderThresholds' && threshold > 100)) {
      setError(activeSection === 'cylinderThresholds'
        ? 'El porcentaje debe estar entre 0 y 100.'
        : 'El mínimo debe ser un entero no negativo.');
      return;
    }
    if (activeSection === 'productThresholds' && !Number.isInteger(threshold)) {
      setError('El mínimo de stock debe ser un número entero.');
      return;
    }
    setSavingThresholdId(item.id);
    try {
      if (activeSection === 'productThresholds') await updateProductInventoryThreshold(item.id, threshold);
      else await updateCylinderInventoryThreshold(item.id, threshold);
      setSuccess(`Umbral actualizado para ${item.name}.`);
      await loadSection(activeSection);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'No se pudo actualizar el umbral.');
    } finally {
      setSavingThresholdId(null);
    }
  });

  const rows = data[activeSection] || [];
  const isBranchSection = activeSection === 'branches';
  const filteredRows = useMemo(() => rows.filter((item) => {
    if (activeSection === 'branches') {
      return matchesText(item.name, filters.name)
        && matchesText(item.location, filters.location)
        && matchesText(item.phone, filters.phone);
    }
    return matchesText(item.name, filters.name);
  }), [rows, filters, activeSection]);
  const isCylinderSection = activeSection === 'cylinderTypes';
  const isThresholdSection = isThresholdSectionFor(activeSection);

  return (
    <main className="mx-auto max-w-6xl p-4 md:p-8">
      <header className="mb-6 border-b border-base-300 pb-4">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Administración global</p>
        <h1 className="mt-1 text-3xl font-semibold">Configuración del sistema</h1>
      </header>

      <div className="tabs-scroll mb-6 max-w-full pb-1">
        <div role="tablist" className="tabs tabs-bordered w-max min-w-full flex-nowrap">
          {allowedSections.map((section) => (
            <button
              key={section.id}
              role="tab"
              aria-selected={activeSection === section.id}
              className={`tab shrink-0 whitespace-nowrap ${activeSection === section.id ? 'tab-active' : ''}`}
              onClick={() => selectSection(section.id)}
            >
              {section.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="alert alert-error mb-4" role="alert">{error}</div>}
      {success && <div className="alert alert-success mb-4" role="status">{success}</div>}

      {allowedSections.length === 0 ? (
        <p className="py-10 text-center text-base-content/65">No tienes secciones de configuración asignadas.</p>
      ) : activeSection === 'branding' ? (
        <BrandingSettings />
      ) : activeSection === 'productExtras' ? (
        <ProductExtrasSettings />
      ) : (
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0">
          <h2 className="mb-3 text-lg font-semibold">{sections.find((section) => section.id === activeSection)?.label}</h2>
          {isLoading ? <p className="py-8 text-center">Cargando...</p> : (
            <PaginatedTable
              key={activeSection}
              auditType={auditTypes[activeSection]}
              data={filteredRows}
              filterTitle={`Filtrar ${sections.find((section) => section.id === activeSection)?.label.toLowerCase() || 'registros'}`}
              filterFields={[
                {
                  key: 'name',
                  label: 'Nombre',
                  type: 'text',
                  placeholder: 'Buscar por nombre...'
                },
                ...(isBranchSection ? [
                  { key: 'location', label: 'Ubicación', type: 'text', placeholder: 'Buscar ubicación...' },
                  { key: 'phone', label: 'Teléfono', type: 'text', placeholder: 'Buscar teléfono...' }
                ] : [])
              ]}
              filterValues={filters}
              onFilterApply={(nextFilters) => setFilters({
                name: nextFilters.name || '',
                ...(isBranchSection ? {
                  location: nextFilters.location || '',
                  phone: nextFilters.phone || ''
                } : {})
              })}
              onFilterClear={() => setFilters({ name: '', location: '', phone: '' })}
              columns={tableColumns[activeSection]}
              sortConfig={tableSortConfigs[activeSection]}
              defaultSort={{ key: 'id', direction: 'asc' }}
              filasPorPagina={10}
              emptyMessage="No hay registros."
              containerClassName="w-full min-w-0 max-w-none p-0"
              tableClassName="table table-zebra w-full min-w-[520px] text-sm"
              renderRow={(item) => (
                <tr key={item.id} className="hover:bg-base-300">
                  <td className="whitespace-nowrap text-center">{item.id}</td>
                  <td className="break-words text-center">{item.name}</td>
                  {isBranchSection && (
                    <>
                      <td className="break-words text-center">{item.location || '—'}</td>
                      <td className="break-words text-center">{item.phone || '—'}</td>
                    </>
                  )}
                  {isCylinderSection && (
                    <td className="whitespace-nowrap text-center">{item.fraction ?? '—'}</td>
                  )}
                  {isThresholdSection && (
                    <td className="text-center">
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <input
                          aria-label={`Umbral para ${item.name}`}
                          className="input input-bordered input-sm w-24 text-center sm:w-28"
                          type="number"
                          min="0"
                          max={activeSection === 'cylinderThresholds' ? '100' : undefined}
                          step={activeSection === 'productThresholds' ? '1' : '0.1'}
                          disabled={!canUpdateThresholds}
                          value={thresholdValues[item.id] ?? item.threshold}
                          onChange={(event) => setThresholdValues({ ...thresholdValues, [item.id]: event.target.value })}
                        />
                        <span className="whitespace-nowrap">{activeSection === 'productThresholds' ? 'unidades' : '%'}</span>
                      </div>
                    </td>
                  )}
                  <td>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {isThresholdSection ? (
                        canUpdateThresholds && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => saveThreshold(item)}
                            disabled={savingThreshold}
                            aria-busy={savingThresholdId === item.id}
                          >
                            {savingThresholdId === item.id && <ButtonSpinner />}
                            {savingThresholdId === item.id ? 'Guardando...' : 'Guardar'}
                          </button>
                        )
                      ) : (
                        <>
                          {canUpdate && (
                            <button
                              type="button"
                              className="btn btn-outline btn-warning btn-sm"
                              title="Editar"
                              aria-label="Editar"
                              onClick={() => beginEdit(item)}
                            >
                              <EditIcon className="h-5 w-5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              className="btn btn-outline btn-error btn-sm"
                              title="Eliminar"
                              aria-label="Eliminar"
                              onClick={() => removeEntry(item)}
                              disabled={isDeleting}
                            >
                              <DeleteIcon className="h-5 w-5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              )}
              mobileRender={(item) => (
                <article key={item.id} className="min-w-0 rounded-xl border border-base-300 bg-base-100 p-4 shadow-sm">
                  <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="break-words text-base font-semibold">{item.name}</h3>
                      <p className="mt-1 text-xs text-base-content/65">ID #{item.id}</p>
                    </div>
                    {isCylinderSection && (
                      <span className="badge badge-ghost badge-sm shrink-0 whitespace-nowrap">
                        Fracción: {item.fraction ?? '—'}
                      </span>
                    )}
                  </div>

                  {isBranchSection && (
                    <dl className="mt-4 grid grid-cols-1 gap-x-3 gap-y-3 text-sm sm:grid-cols-2">
                      <div className="min-w-0">
                        <dt className="text-xs text-base-content/60">Ubicación</dt>
                        <dd className="break-words">{item.location || '—'}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-base-content/60">Teléfono</dt>
                        <dd className="break-words">{item.phone || '—'}</dd>
                      </div>
                    </dl>
                  )}

                  {isThresholdSection && (
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <label className="text-xs text-base-content/60" htmlFor={`threshold-mobile-${item.id}`}>
                        {activeSection === 'productThresholds' ? 'Stock mínimo' : 'Porcentaje mínimo'}
                      </label>
                      <input
                        id={`threshold-mobile-${item.id}`}
                        className="input input-bordered input-sm w-24 text-center"
                        type="number"
                        min="0"
                        max={activeSection === 'cylinderThresholds' ? '100' : undefined}
                        step={activeSection === 'productThresholds' ? '1' : '0.1'}
                        disabled={!canUpdateThresholds}
                        value={thresholdValues[item.id] ?? item.threshold}
                        onChange={(event) => setThresholdValues({ ...thresholdValues, [item.id]: event.target.value })}
                      />
                      <span className="text-sm">{activeSection === 'productThresholds' ? 'unidades' : '%'}</span>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-base-300 pt-3">
                    <AuditLogButton
                      targetType={auditTypes[activeSection]}
                      targetId={item.id}
                      targetLabel={item.name}
                    />
                    {isThresholdSection ? (
                      canUpdateThresholds && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => saveThreshold(item)}
                          disabled={savingThreshold}
                          aria-busy={savingThresholdId === item.id}
                        >
                          {savingThresholdId === item.id && <ButtonSpinner />}
                          {savingThresholdId === item.id ? 'Guardando...' : 'Guardar'}
                        </button>
                      )
                    ) : (
                      <>
                        {canUpdate && (
                          <button
                            type="button"
                            className="btn btn-outline btn-warning btn-sm"
                            title="Editar"
                            aria-label="Editar"
                            onClick={() => beginEdit(item)}
                          >
                            <EditIcon className="h-5 w-5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            className="btn btn-outline btn-error btn-sm"
                            title="Eliminar"
                            aria-label="Eliminar"
                            onClick={() => removeEntry(item)}
                            disabled={isDeleting}
                          >
                            <DeleteIcon className="h-5 w-5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </article>
              )}
            />
          )}
        </section>

        {!isThresholdSection && (editingId ? canUpdate : canCreate) && <form className="h-fit min-w-0 border-t border-base-300 pt-6 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0" onSubmit={saveEntry}>
          <h2 className="text-lg font-semibold">{editingId ? 'Editar registro' : 'Agregar registro'}</h2>
          <label className="form-control mt-4">
            <span className="label-text mb-1">Nombre</span>
            <input className="input input-bordered w-full" required value={entry.name} onChange={(event) => setEntry({ ...entry, name: event.target.value })} />
          </label>
          {isBranchSection && <>
            <label className="form-control mt-3"><span className="label-text mb-1">Ubicación</span><input className="input input-bordered w-full" value={entry.location} onChange={(event) => setEntry({ ...entry, location: event.target.value })} /></label>
            <label className="form-control mt-3"><span className="label-text mb-1">Teléfono</span><input className="input input-bordered w-full" value={entry.phone} onChange={(event) => setEntry({ ...entry, phone: event.target.value })} /></label>
          </>}
          {isCylinderSection && <label className="form-control mt-3">
            <span className="label-text mb-1">Fracción del cilindro (0 a 1)</span>
            <input className="input input-bordered w-full" type="number" min="0" max="1" step="0.01" required value={entry.fraction} onChange={(event) => setEntry({ ...entry, fraction: event.target.value })} />
          </label>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="submit" className="btn btn-primary" disabled={isSaving} aria-busy={isSaving}>
              {isSaving ? <ButtonSpinner /> : !editingId && <AddIcon className="h-4 w-4" />}
              {isSaving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Agregar'}
            </button>
            {editingId && <button type="button" className="btn" onClick={resetForm}>Cancelar</button>}
          </div>
        </form>}
      </div>
      )}
    </main>
  );
}