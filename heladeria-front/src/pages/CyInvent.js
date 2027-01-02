import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { deleteCyInvent, getCyInvent, saveInvent } from '../services/cyInventService';
import PaginatedTable from '../component/PaginatedTable';
import TableFilter from '../component/TableFilter';
import { AddIcon, DeleteIcon, EditIcon, SaveIcon } from '../assets/icons';
import { getStatus } from '../services/statusService';
import { getCylinder } from '../services/cylinderService';
import { useAuth } from '../context/AuthContext';
import { getCylinderTypes } from '../services/adminConfigService';
import { matchesNumber, matchesOption, matchesText } from '../utils/tableFilters';
import ButtonSpinner from '../component/ButtonSpinner';
import useSubmitLock from '../utils/useSubmitLock';
import { useLoadingEffect } from '../context/LoadingContext';

const isCylinderEmpty = (item) =>
  item?.status === 'CYLINDER_VACIO' || Number(item?.fraction || 0) <= 0;

const CyInvent = () => {
  const [cyInvents, setCyInvents] = useState([]);
  const [statusOptions, setStatusOptions] = useState([]);
  const [cylinders, setCylinders] = useState([]);
  const [cylinderTypes, setCylinderTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentCyInvent, setCurrentInvent] = useState({
    fraction: '',
    status: '',
    branch: null,
    cylinder: null
  });
  const [isEditing, setIsEditing] = useState(false);
  const { currentUser, activeBranch, activeBranchId, hasPermission } = useAuth();
  const canCreate = hasPermission('cylinder-inventory.create');
  const canUpdate = hasPermission('cylinder-inventory.update');
  const canDelete = hasPermission('cylinder-inventory.delete');
  const canViewReport = hasPermission('screen.reports.inventory-cylinders');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [isSaving, runLockedSave] = useSubmitLock(isEditing ? 'Editando...' : 'Guardando...');
  const [isDeleting, runLockedDelete] = useSubmitLock('Eliminando...');
  const [filters, setFilters] = useState({ flavor: '', status: '', usage: '' });
  const [activeTab, setActiveTab] = useState('active');
  const [showAllSummary, setShowAllSummary] = useState(false);
  useLoadingEffect(loading, 'Cargando inventario de cilindros...');

  useEffect(() => {
    const fetchCylinder = async () => {
      try {
        const data = await getCylinder();
        setCylinders(data);
      } catch (err) {
        setError('error');
        console.log('error', err);
      }
    };
    fetchCylinder();
  }, []);

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const data = await getStatus();
        setStatusOptions(data);
      } catch (err) {
        setError('error');
        console.log(err);
      }
    };
    fetchStatus();
  }, []);

  useEffect(() => {
    getCylinderTypes().then(setCylinderTypes).catch((err) => {
      setError('No se pudieron cargar los tipos de cilindro');
      console.error(err);
    });
  }, []);

  useEffect(() => {
    const fetchCyInvents = async () => {
      try {
        const data = await getCyInvent();
        setCyInvents(data);
      } catch (err) {
        setError('error');
        console.log(err);
      } finally {
        setLoading(false);
      }
    };
    fetchCyInvents();
  }, []);

  const openCreateModal = () => {
    setCurrentInvent({
      fraction: '',
      status: '',
      user: currentUser,
      branch: activeBranch || null,
      cylinder: null
    });
    setIsEditing(false);
    document.getElementById('cyInvent_modal').showModal();
  };

  const openEditModal = (cyInvent) => {
    setCurrentInvent({
      ...cyInvent,
      user: currentUser,
      branch: cyInvent.branch || activeBranch || null
    });
    setIsEditing(true);
    document.getElementById('cyInvent_modal').showModal();
  };

  const openDeleteModal = (id) => {
    setConfirmDeleteId(id);
    document.getElementById('delete_modal').showModal();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    return runLockedSave(async () => {
      const branchForInventory = currentCyInvent.id ? currentCyInvent.branch : activeBranch;
      if (!currentCyInvent.cylinder?.id || !branchForInventory?.id) return;
      try {
        const inventoryToSave = {
          ...(currentCyInvent.id ? { id: currentCyInvent.id } : {}),
          cylinder: { id: currentCyInvent.cylinder.id },
          branch: { id: Number(branchForInventory.id) },
          user: currentUser ? { idUser: currentUser.id } : null,
          status: currentCyInvent.status,
          fraction: Number(currentCyInvent.fraction)
        };
        await saveInvent(inventoryToSave);
        const updated = await getCyInvent();
        setCyInvents(updated);
        if (!isCylinderEmpty({
          status: currentCyInvent.status,
          fraction: currentCyInvent.fraction
        })) {
          setActiveTab('active');
        }
        document.getElementById('cyInvent_modal').close();
        setCurrentInvent({ fraction: '', status: '', user: null, branch: null, cylinder: null });
      } catch (err) {
        console.error('Error al guardar inventario de cilindro:', err.response?.data || err.message);
      }
    });
  };

  const confirmDelete = () => runLockedDelete(async () => {
    try {
      await deleteCyInvent(confirmDeleteId);
      const update = await getCyInvent();
      setCyInvents(update);
      setConfirmDeleteId(null);
      document.getElementById('delete_modal').close();
    } catch (err) {
      console.error('error al eliminar', err);
    }
  });

  const visibleCyInvents = useMemo(
    () => cyInvents.filter((item) => !activeBranchId || String(item.branch?.id) === String(activeBranchId)),
    [cyInvents, activeBranchId]
  );

  const statusFilterOptions = useMemo(() => {
    const options = new Set(statusOptions.filter(Boolean));
    visibleCyInvents.forEach((item) => {
      if (item.status) options.add(item.status);
    });
    return Array.from(options);
  }, [statusOptions, visibleCyInvents]);

  const filteredCyInvents = useMemo(() => visibleCyInvents.filter((item) =>
    matchesText(item.cylinder?.flavor, filters.flavor)
    && matchesOption(item.status, filters.status)
    && matchesNumber(Number(item.fraction) * 100, filters.usage, 0.05)
  ), [visibleCyInvents, filters]);

  const activeCyInvents = useMemo(
    () => filteredCyInvents.filter((item) => !isCylinderEmpty(item)),
    [filteredCyInvents]
  );

  const emptyCyInvents = useMemo(
    () => filteredCyInvents.filter((item) => isCylinderEmpty(item)),
    [filteredCyInvents]
  );

  const displayedCyInvents = useMemo(() => {
    const source = activeTab === 'active' ? activeCyInvents : emptyCyInvents;
    return source.map((item) => ({
      ...item,
      flavorName: item.cylinder?.flavor || 'Sabor no asignado',
      branchName: item.branch?.name || 'Sin sucursal'
    }));
  }, [activeTab, activeCyInvents, emptyCyInvents]);

  const inventoryMetrics = useMemo(() => {
    const flavorKeys = new Set();
    const branchKeys = new Set();
    let totalStock = 0;

    filteredCyInvents.forEach((item) => {
      const flavorKey = item.cylinder?.id ?? item.cylinder?.flavor;
      if (flavorKey !== undefined && flavorKey !== null && flavorKey !== '') {
        flavorKeys.add(String(flavorKey));
      }
      const branchKey = item.branch?.id ?? item.branch?.name;
      if (branchKey !== undefined && branchKey !== null && branchKey !== '') {
        branchKeys.add(String(branchKey));
      }
      totalStock += Math.max(0, Number(item.fraction) || 0);
    });

    return {
      totalFlavors: flavorKeys.size,
      totalStock,
      activeBranches: branchKeys.size
    };
  }, [filteredCyInvents]);

  const summaryItems = useMemo(() => {
    const grouped = new Map();

    filteredCyInvents.forEach((item) => {
      const flavorName = item.cylinder?.flavor || 'Sabor no asignado';
      const branchName = item.branch?.name || 'Sin sucursal';
      const key = `${flavorName}__${branchName}`;
      const fraction = Math.max(0, Number(item.fraction) || 0);
      const current = grouped.get(key);
      if (current) {
        current.fraction += fraction;
      } else {
        grouped.set(key, { key, flavorName, branchName, fraction });
      }
    });

    return Array.from(grouped.values()).sort((a, b) => b.fraction - a.fraction);
  }, [filteredCyInvents]);

  const summaryPreview = showAllSummary ? summaryItems : summaryItems.slice(0, 6);
  const maxSummaryFraction = summaryItems.reduce(
    (max, item) => Math.max(max, item.fraction),
    0
  ) || 1;
  const numberFormat = (value, digits = 0) => Number(value || 0).toLocaleString('es-SV', {
    maximumFractionDigits: digits
  });

  if (loading) return <p className="text-center mt-10">Cargando inventario de cilindros...</p>;
  if (error) return <p className="text-center mt-10 text-red-500">{error}</p>;

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1600px] px-3 py-5 sm:px-5 sm:py-6 lg:px-8 lg:py-8">
      {/* Encabezado y acciones */}
      <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            Inventario de helados
          </h1>
          <p className="mt-1 text-sm text-base-content/60">
            Administración del inventario de cilindros por sucursal
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCreate && (
            <button
              type="button"
              className="btn btn-primary btn-sm sm:btn-md"
              onClick={openCreateModal}
            >
              <AddIcon className="h-5 w-5" />
              Registrar Inventario
            </button>
          )}

          <TableFilter
            fields={[
              { key: 'flavor', label: 'Sabor', type: 'text', placeholder: 'Buscar sabor...' },
              { key: 'status', label: 'Estado', type: 'select', options: statusFilterOptions, allLabel: 'Todos los estados' },
              { key: 'usage', label: 'Uso (%)', type: 'number', step: '0.1', placeholder: 'Ej. 28.9' }
            ]}
            values={filters}
            onApply={(nextFilters) => setFilters({
              flavor: nextFilters.flavor || '',
              status: nextFilters.status || '',
              usage: nextFilters.usage || ''
            })}
            onClear={() => setFilters({ flavor: '', status: '', usage: '' })}
            title="Filtrar inventario de helados"
          />
        </div>
      </header>

      {/* KPIs superiores */}
      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3" aria-label="Indicadores de inventario de helados">
        <article className="app-kpi-card">
          <div>
            <p className="text-xs font-semibold tracking-wide text-base-content/55">Total Sabores</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight">{numberFormat(inventoryMetrics.totalFlavors)}</p>
            <p className="mt-1 text-xs text-base-content/55">Sabores con inventario registrado</p>
          </div>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
              <path d="m4.5 7.8 7.5 4.2 7.5-4.2" />
              <path d="M12 12v9" />
            </svg>
          </span>
        </article>

        <article className="app-kpi-card">
          <div>
            <p className="text-xs font-semibold tracking-wide text-base-content/55">Existencias Totales</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight">{numberFormat(inventoryMetrics.totalStock, 2)}</p>
            <p className="mt-1 text-xs text-base-content/55">Cilindros equivalentes disponibles</p>
          </div>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-500">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" />
              <path d="M4 7.5 12 12l8-4.5" />
              <path d="M12 12v9" />
            </svg>
          </span>
        </article>

        <article className="app-kpi-card">
          <div>
            <p className="text-xs font-semibold tracking-wide text-base-content/55">Sucursales Activas</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight">{numberFormat(inventoryMetrics.activeBranches)}</p>
            <p className="mt-1 text-xs text-base-content/55">Sucursales con helados registrados</p>
          </div>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-indigo-500/10 text-indigo-500">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 21V9l8-5 8 5v12" />
              <path d="M9 21v-6h6v6" />
              <path d="M9 10h6" />
            </svg>
          </span>
        </article>
      </section>

      {/* Cuerpo en dos columnas */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="app-card min-w-0 p-4 sm:p-5" aria-label="Existencias de helados">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-base-300 pb-3">
            <div>
              <h2 className="text-base font-semibold">Existencias por sabor</h2>
              <p className="mt-0.5 text-xs text-base-content/55">
                {numberFormat(displayedCyInvents.length)} registros mostrados
              </p>
            </div>
          </div>

          <div role="tablist" className="tabs tabs-bordered mb-4" aria-label="Estado del inventario de helados">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'active'}
              className={`tab ${activeTab === 'active' ? 'tab-active' : ''}`}
              onClick={() => setActiveTab('active')}
            >
              <span>Activos</span>
              <span aria-hidden="true" className="badge badge-sm ml-2">{activeCyInvents.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'empty'}
              className={`tab ${activeTab === 'empty' ? 'tab-active' : ''}`}
              onClick={() => setActiveTab('empty')}
            >
              <span>Vacíos</span>
              <span aria-hidden="true" className="badge badge-sm ml-2">{emptyCyInvents.length}</span>
            </button>
          </div>

          <div className="w-full min-w-0 overflow-x-auto">
            <PaginatedTable
              key={activeTab}
              auditType="CylinderInventoryController:helados-cyInventory"
              columns={[
                'ID',
                'SABOR',
                'ESTADO',
                'USO %',
                'SUCURSAL',
                'FECHA DE COMPRA',
                'ACCIONES'
              ]}
              data={displayedCyInvents}
              emptyMessage={activeTab === 'active'
                ? 'No hay cilindros con existencia disponible.'
                : 'No hay cilindros vacíos.'}
              renderRow={(cyInvent) => (
                <tr key={cyInvent.id} className="hover:bg-base-200">
                  <td className="text-center">{cyInvent.id}</td>
                  <td className="text-center">{cyInvent.cylinder?.flavor || 'Sabor no asignado'}</td>
                  <td className="text-center">{cyInvent.status || '—'}</td>
                  <td className="text-center">{Number(cyInvent.fraction || 0) * 100} %</td>
                  <td className="text-center">{cyInvent.branchName}</td>
                  <td className="text-center whitespace-nowrap">
                    {new Date(cyInvent.createdAt).toLocaleDateString()}
                  </td>
                  <td>
                    <div className="flex flex-col gap-2 justify-center sm:flex-row min-w-[150px]">
                      {canUpdate && (
                        <button
                          className="btn btn-outline btn-warning btn-sm"
                          title="Editar inventario"
                          aria-label="Editar inventario"
                          onClick={() => openEditModal(cyInvent)}
                        >
                          <EditIcon className="w-5 h-5" />
                        </button>
                      )}

                      {canDelete && (
                        <button
                          className="btn btn-outline btn-error btn-sm"
                          title="Eliminar inventario"
                          aria-label="Eliminar inventario"
                          onClick={() => openDeleteModal(cyInvent.id)}
                        >
                          <DeleteIcon className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
              filasPorPagina={10}
              defaultSort={{ key: 'id', direction: 'desc' }}
              sortConfig={[
                { label: 'ID', key: 'id', type: 'number' },
                { label: 'SABOR', key: 'flavorName', type: 'string' },
                { label: 'ESTADO', key: 'status', type: 'string' },
                { label: 'USO %', key: 'fraction', type: 'number' },
                { label: 'SUCURSAL', key: 'branchName', type: 'string' },
                { label: 'FECHA DE COMPRA', key: 'createdAt', type: 'date' }
              ]}
              containerClassName="w-full"
            />
          </div>
        </section>

        <aside className="app-card h-fit min-w-0 p-4 sm:p-5" aria-label="Resumen de existencias de helados">
          <div className="mb-4 flex items-start justify-between gap-3 border-b border-base-300 pb-3">
            <div>
              <h2 className="text-base font-semibold">Resumen de existencias</h2>
              <p className="mt-0.5 text-xs text-base-content/55">Cilindros equivalentes por sabor y sucursal</p>
            </div>
            <span className="badge badge-primary badge-sm">{summaryItems.length}</span>
          </div>

          {summaryPreview.length === 0 ? (
            <p className="py-8 text-center text-sm text-base-content/55">
              No hay existencias para mostrar.
            </p>
          ) : (
            <ul className="space-y-3">
              {summaryPreview.map((item) => {
                const percentage = Math.max(4, Math.round((item.fraction / maxSummaryFraction) * 100));
                return (
                  <li key={item.key} className="rounded-lg border border-base-200 bg-base-200/40 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium" title={item.flavorName}>{item.flavorName}</p>
                        <p className="mt-0.5 truncate text-xs text-base-content/55" title={item.branchName}>{item.branchName}</p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold text-primary">{numberFormat(item.fraction, 2)}</span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-base-300">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-4 border-t border-base-300 pt-3">
            {canViewReport ? (
              <Link to="/reports/cylinders" className="btn btn-ghost btn-sm w-full justify-between">
                <span>Ver todo</span>
                <span aria-hidden="true">→</span>
              </Link>
            ) : summaryItems.length > 6 ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm w-full"
                onClick={() => setShowAllSummary((current) => !current)}
              >
                {showAllSummary ? 'Ver menos' : 'Ver todo'}
              </button>
            ) : null}
          </div>
        </aside>
      </div>

      {/* Accesos rápidos */}
      <section className="mt-6" aria-label="Accesos rápidos">
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-base-content/55">Accesos rápidos</h2>
        <div className="flex flex-wrap gap-2">
          {canCreate && (
            <button
              type="button"
              className="btn btn-outline btn-primary btn-sm sm:btn-md"
              onClick={openCreateModal}
            >
              <AddIcon className="h-5 w-5" />
              Registrar inventario
            </button>
          )}

          {canViewReport ? (
            <Link to="/reports/cylinders" className="btn btn-outline btn-sm sm:btn-md">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 19V5" />
                <path d="M4 19h16" />
                <path d="M8 16v-4" />
                <path d="M12 16V8" />
                <path d="M16 16v-6" />
              </svg>
              Reporte de existencias
            </Link>
          ) : (
            <button
              type="button"
              className="btn btn-outline btn-sm sm:btn-md"
              disabled
              title="No tienes permiso para ver el reporte de existencias"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 19V5" />
                <path d="M4 19h16" />
                <path d="M8 16v-4" />
                <path d="M12 16V8" />
                <path d="M16 16v-6" />
              </svg>
              Reporte de existencias
            </button>
          )}
        </div>
      </section>

      {/* Modal de registro y edición */}
      <dialog className="modal modal-middle" id="cyInvent_modal">
        <div className="modal-box w-11/12 max-w-lg max-h-[90vh] overflow-y-auto">
          <h3 className="font-bold text-lg sm:text-xl mb-4">
            {isEditing
              ? 'Editar Inventario'
              : 'Registrar Inventario de Cilindros'}
          </h3>

          <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
            <div>
              <label className="label">
                <span className="label-text font-medium">Sabor de helado</span>
              </label>
              <select
                className="select select-bordered w-full"
                required
                value={currentCyInvent.cylinder?.id || ''}
                onChange={(e) => {
                  const selectedId = parseInt(e.target.value);
                  const selectedCylinder =
                    cylinders.find((c) => c.id === selectedId) || null;

                  setCurrentInvent({
                    ...currentCyInvent,
                    cylinder: selectedCylinder
                  });
                }}
              >
                <option value="">--Seleccione un sabor de Helado--</option>
                {cylinders.map((cylinder) => (
                  <option key={cylinder.id} value={cylinder.id}>
                    {cylinder.flavor}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded border border-base-300 p-3 text-sm">
              <span className="text-base-content/65">Sucursal de trabajo:</span>{' '}
              <strong>{(isEditing ? currentCyInvent.branch : activeBranch)?.name || 'Selecciona una sucursal arriba'}</strong>
            </div>

            <div>
              <label className="label">
                <span className="label-text font-medium">Estado</span>
              </label>
              <select
                className="select select-bordered w-full"
                required
                value={currentCyInvent.status}
                onChange={(e) =>
                  setCurrentInvent({
                    ...currentCyInvent,
                    status: e.target.value
                  })
                }
              >
                <option value="">-- Selecciona un estado --</option>
                {statusOptions.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">
                <span className="label-text font-medium">
                  {currentCyInvent.status === 'CILINDRO_OTRO'
                    ? 'Porcentaje real del recipiente'
                    : 'Tipo de cilindro'}
                </span>
              </label>
              {currentCyInvent.status === 'CILINDRO_OTRO' ? (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    className="input input-bordered w-full"
                    required
                    min="0"
                    max="100"
                    step="0.1"
                    value={currentCyInvent.fraction === '' || currentCyInvent.fraction == null
                      ? ''
                      : Number(currentCyInvent.fraction) * 100}
                    onChange={(e) =>
                      setCurrentInvent({
                        ...currentCyInvent,
                        fraction: e.target.value === '' ? '' : Number(e.target.value) / 100
                      })
                    }
                  />
                  <span>%</span>
                </div>
              ) : (
                <select
                  className="select select-bordered w-full"
                  required
                  value={currentCyInvent.fraction}
                  onChange={(e) =>
                    setCurrentInvent({
                      ...currentCyInvent,
                      fraction: e.target.value
                    })
                  }
                >
                  <option value="">-- Selecciona el tipo de cilindro --</option>
                  {cylinderTypes.map((type) => (
                    <option key={type.id} value={type.fraction}>
                      {type.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Información del usuario */}
            <div className="bg-base-200 rounded-lg p-3 text-sm space-y-2">
              <p>
                <strong>Usuario:</strong>{' '}
                {currentUser?.firstName} {currentUser?.lastName}
              </p>
              <p>
                <strong>Sucursal seleccionada:</strong>{' '}
                {currentCyInvent.branch?.name || 'Selecciona una sucursal'}
              </p>
            </div>

            {/* Acciones */}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                className="btn btn-outline btn-error w-full sm:w-auto"
                onClick={() =>
                  document.getElementById('cyInvent_modal').close()
                }
              >
                Cancelar
              </button>

              <button
                type="submit"
                className="btn btn-success w-full sm:w-auto"
                disabled={isSaving}
                aria-busy={isSaving}
              >
                {isSaving ? <ButtonSpinner /> : <SaveIcon className="w-5 h-5" />}
                {isSaving ? 'Guardando...' : isEditing ? 'Editar' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      </dialog>

      {/* Modal de eliminación */}
      <dialog className="modal modal-middle" id="delete_modal">
        <div className="modal-box w-11/12 max-w-md">
          <h3 className="font-bold text-lg text-red-500">
            Confirmar eliminación
          </h3>

          <p className="py-4 text-sm sm:text-base">
            ¿Está seguro de que desea eliminar este cilindro del inventario?
          </p>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              className="btn w-full sm:w-auto"
              onClick={() => {
                setConfirmDeleteId(null);
                document.getElementById('delete_modal').close();
              }}
            >
              Cancelar
            </button>

            <button
              className="btn btn-error w-full sm:w-auto"
              onClick={confirmDelete}
              disabled={isDeleting}
              aria-busy={isDeleting}
            >
              {isDeleting && <ButtonSpinner />}
              {isDeleting ? 'Eliminando...' : 'Eliminar'}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
};

export default CyInvent;
