import React, { useEffect, useMemo, useState } from 'react'
import { deleteExpense, getExpenses, getTypeExpenses, saveExpense } from '../services/expenseService';
import PaginatedTable from '../component/PaginatedTable';
import { AddIcon, DeleteIcon, EditIcon } from '../assets/icons';
import AuditLogButton from '../component/AuditLogButton';
import { useAuth } from '../context/AuthContext';
import { matchesNumber, matchesOption, matchesText } from '../utils/tableFilters';
import { EXPENSE_CLASSIFICATIONS, expenseClassificationLabel } from '../utils/expenseClassifications';
import ButtonSpinner from '../component/ButtonSpinner';
import useSubmitLock from '../utils/useSubmitLock';
import { useLoadingEffect } from '../context/LoadingContext';

const getTodayForInput = () => {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${today.getFullYear()}-${month}-${day}`;
};

const getMonthStartForInput = () => {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  return `${today.getFullYear()}-${month}-01`;
};

const toDateKey = (value) => {
  if (!value) return '';
  const match = String(value).match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

const formatMoney = (value) => `$${Number(value || 0).toFixed(2)}`;

const Expenses = () => {
    const [expense,     setExpense]                     = useState([]);
    const [isLoading, setIsLoading]                     = useState(true);
    const [isError,     setIsError]                     = useState(null);
    const [confirmDeleteId, setconfirmDeleteId]         = useState(null);
    const [confirmDeleteDesc, setConfirmDeleteDesc]     = useState('');
    const [currentExpense, setCurrentExpense]           = useState({descripcion:'', amount:0, typeExpense:'', classification:'', user:null, branch:null});
    const [isEditing, setIsEditing]                     = useState(false);
    const [saveError, setSaveError]                     = useState('');
    const [isSaving, runLockedSave]                     = useSubmitLock(isEditing ? 'Editando...' : 'Guardando...');
    const [isDeleting, runLockedDelete]                 = useSubmitLock('Eliminando...');
    const { currentUser, activeBranch, activeBranchId, isGlobalAdmin, hasPermission } = useAuth();
    const canCreate = hasPermission('expenses.create');
    const canUpdate = hasPermission('expenses.update');
    const canDelete = hasPermission('expenses.delete');
    const canSetExpenseDate = hasPermission('expenses.date.manage');
    const canViewAudit = hasPermission('audit.view');
    const canViewKpis = hasPermission('expenses.kpis.view');
    const canSeeActions = canViewAudit || canUpdate || canDelete;
    const [typeExpenseOptions, setTypeExpenseOptions]   = useState([]);
    const [filters, setFilters]                         = useState({ descripcion: '', amount: '', typeExpense: '', classification: '' });
    const [kpiStartDate, setKpiStartDate]               = useState(getMonthStartForInput());
    const [kpiEndDate, setKpiEndDate]                   = useState(getTodayForInput());
    useLoadingEffect(isLoading, 'Cargando gastos...');

    useEffect(() => {
        const fetchExpenses = async () =>{
            try{
                const data = await getExpenses();
                setExpense(data);
                console.log(data);
            }catch(err){
                setIsError('error');
                console.log(err);
            }finally{
                setIsLoading(false);
            }
        };
        fetchExpenses();
    },[]);

    useEffect(() => {
          const fetchTypeExpenses = async () =>{
            try{
              const data = await getTypeExpenses();
              setTypeExpenseOptions(data);
              //console.log(data);
            }catch(err){
              setIsError("error");
              console.log(err);
            }
          };
          fetchTypeExpenses();
        }, []);

      const visibleExpenses = useMemo(() => {
        if (!activeBranchId) return isGlobalAdmin ? [] : expense;
        return expense.filter((item) => String(item.branch?.id) === String(activeBranchId));
      }, [expense, activeBranchId, isGlobalAdmin]);

      const expenseTypeOptions = useMemo(() => {
        const options = new Set(typeExpenseOptions.filter(Boolean));
        visibleExpenses.forEach((item) => {
          if (item.typeExpense) options.add(item.typeExpense);
        });
        return Array.from(options).sort((a, b) =>
          String(a).localeCompare(String(b), 'es', { sensitivity: 'base' })
        );
      }, [typeExpenseOptions, visibleExpenses]);

      const filteredExpenses = useMemo(() => visibleExpenses.filter((item) =>
        matchesText(item.descripcion, filters.descripcion)
        && matchesNumber(item.amount, filters.amount, 0.005)
        && matchesOption(item.typeExpense, filters.typeExpense)
        && matchesOption(item.classification, filters.classification)
      ), [visibleExpenses, filters]);

      const kpiExpenses = useMemo(() => {
        if (!kpiStartDate || !kpiEndDate || kpiEndDate < kpiStartDate) return [];
        return visibleExpenses.filter((item) => {
          const dateKey = toDateKey(item.expenseDate || item.createdAt);
          return dateKey && dateKey >= kpiStartDate && dateKey <= kpiEndDate;
        });
      }, [visibleExpenses, kpiStartDate, kpiEndDate]);

      const expenseMetrics = useMemo(() => {
        let largestFixed = null;
        let largestVariable = null;
        let lastExpense = null;
        let total = 0;

        kpiExpenses.forEach((item) => {
          const amount = Number(item.amount) || 0;
          total += amount;

          if (item.typeExpense === 'GASTO_FIJO'
            && (!largestFixed || amount > (Number(largestFixed.amount) || 0))) {
            largestFixed = item;
          }
          if (item.typeExpense === 'GASTO_VARIABLE'
            && (!largestVariable || amount > (Number(largestVariable.amount) || 0))) {
            largestVariable = item;
          }

          const itemDate = toDateKey(item.expenseDate || item.createdAt);
          const lastDate = toDateKey(lastExpense?.expenseDate || lastExpense?.createdAt);
          const itemTime = new Date(item.createdAt || item.expenseDate || 0).getTime() || 0;
          const lastTime = new Date(lastExpense?.createdAt || lastExpense?.expenseDate || 0).getTime() || 0;
          if (!lastExpense || itemDate > lastDate || (itemDate === lastDate && itemTime > lastTime)) {
            lastExpense = item;
          }
        });

        return {
          largestFixed,
          largestVariable,
          lastExpense,
          count: kpiExpenses.length,
          total
        };
      }, [kpiExpenses]);

    const openCreateModal = () => {
        setCurrentExpense({
            descripcion: '',
            amount: '',
            typeExpense: '',
            classification: '',
            expenseDate: getTodayForInput(),
            user: currentUser,
            branch: activeBranch || null
        });
        setSaveError('');
        setIsEditing(false);
        document.getElementById('save_modal').showModal();
    };

      const openEditModal = (expenseItem) => {
        setCurrentExpense({
          ...expenseItem,
          amount: String(expenseItem.amount ?? ''),
          typeExpense: expenseItem.typeExpense || '',
          classification: expenseItem.classification || '',
          expenseDate: expenseItem.expenseDate || expenseItem.createdAt?.slice(0, 10) || '',
          branch: expenseItem.branch || null
        });
        setSaveError('');
        setIsEditing(true);
        document.getElementById('save_modal').showModal();
      };

    const handleSubmit = (e) => {
        e.preventDefault();
        return runLockedSave(async () => {
            setSaveError('');
            try{
              const branchForExpense = currentExpense.id ? currentExpense.branch : activeBranch;
              if (!branchForExpense?.id) {
                setSaveError('Selecciona una sucursal de trabajo en la barra superior.');
                return;
              }
                const expenseToSave = {
                    ...(currentExpense.id ? { id: currentExpense.id } : {}),
                    descripcion: currentExpense.descripcion.trim(),
                    amount: Number(currentExpense.amount),
                    typeExpense: currentExpense.typeExpense,
                    classification: currentExpense.classification || null,
                    ...(canSetExpenseDate ? { expenseDate: currentExpense.expenseDate } : {}),
                    user: currentUser ? { idUser: currentUser.id } : null,
                    branch: { id: Number(branchForExpense.id) }
                };
                await saveExpense(expenseToSave);
                const update = await getExpenses();
                setExpense(update);
                document.getElementById('save_modal').close();
                setCurrentExpense({descripcion:'', amount:'', typeExpense:'', classification:'', user: currentUser, branch: activeBranch});
            }catch(error){
                console.error('Error al registrar gasto:', error.response?.data || error.message);
                const responseMessage = error.response?.data;
                setSaveError(typeof responseMessage === 'string'
                    ? responseMessage
                    : 'No se pudo registrar el gasto. Verifica los datos e inténtalo nuevamente.');
            }
        });
    };

    const openDeleteModal = (id, desc) => {
        setconfirmDeleteId(id);
        setConfirmDeleteDesc(desc);
        document.getElementById('delete_modal').showModal();
    };

    const confirmDelete = () => runLockedDelete(async () => {
        try{
            await deleteExpense(confirmDeleteId);
            const update = await getExpenses();
            setExpense(update);
            setconfirmDeleteId(null);
            document.getElementById('delete_modal').close();
        }catch(err){
            console.log(err);
        }
    })

    if(isLoading) return <p className='text-center mt-10'>Cargando gastos...</p>
    if(isError)   return <p className='text-center mt-10 text-red-500'>{isError}</p>
    
return (
  <div className="-mx-4 -mt-4 min-h-full w-auto max-w-none overflow-x-hidden bg-base-100 px-3 py-4 sm:px-5 sm:py-6 lg:px-8 lg:py-8">

    {/* Encabezado */}
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <h1 className="text-xl font-bold sm:text-2xl">
        REGISTRO DE GASTOS
      </h1>
      {canCreate && (
        <button
          className="btn btn-outline btn-primary w-full sm:w-auto"
          onClick={openCreateModal}
        >
          <AddIcon className="h-5 w-5" />
          Registrar Gasto
        </button>
      )}
    </div>

    {/* KPIs y periodo */}
    {canViewKpis && (
    <section className="mb-5" aria-label="Indicadores de gastos">
      <div className="app-card mb-4 flex flex-wrap items-end gap-3 p-4">
        <label className="form-control">
          <span className="label-text mb-1 text-xs font-semibold uppercase tracking-wide text-base-content/65">Desde</span>
          <input
            type="date"
            className="input input-bordered input-sm"
            value={kpiStartDate}
            onChange={(e) => setKpiStartDate(e.target.value)}
            aria-label="Fecha inicio de indicadores"
          />
        </label>
        <label className="form-control">
          <span className="label-text mb-1 text-xs font-semibold uppercase tracking-wide text-base-content/65">Hasta</span>
          <input
            type="date"
            className="input input-bordered input-sm"
            value={kpiEndDate}
            onChange={(e) => setKpiEndDate(e.target.value)}
            aria-label="Fecha fin de indicadores"
          />
        </label>
        {kpiEndDate < kpiStartDate && (
          <p className="text-sm text-error">La fecha final debe ser igual o posterior a la fecha inicial.</p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <article className="app-kpi-card">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-base-content/55">Gasto más grande fijo</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight">
              {formatMoney(expenseMetrics.largestFixed?.amount)}
            </p>
            <p className="mt-1 truncate text-xs text-base-content/55" title={expenseMetrics.largestFixed?.descripcion || ''}>
              {expenseMetrics.largestFixed?.descripcion || 'Sin gastos fijos en el periodo'}
            </p>
          </div>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-500/10 text-amber-600">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v18" />
              <path d="M17 7.5c-1.2-1-2.8-1.5-5-1.5-2.8 0-4.5 1.2-4.5 3s1.7 2.7 5 3.3c3 .6 4.5 1.5 4.5 3.2 0 1.8-1.8 3-4.8 3-2.2 0-4-.5-5.2-1.5" />
            </svg>
          </span>
        </article>

        <article className="app-kpi-card">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-base-content/55">Gasto más grande variable</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight">
              {formatMoney(expenseMetrics.largestVariable?.amount)}
            </p>
            <p className="mt-1 truncate text-xs text-base-content/55" title={expenseMetrics.largestVariable?.descripcion || ''}>
              {expenseMetrics.largestVariable?.descripcion || 'Sin gastos variables en el periodo'}
            </p>
          </div>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-orange-500/10 text-orange-600">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 19V5" />
              <path d="M4 19h16" />
              <path d="m7 15 3-4 3 2 4-6" />
            </svg>
          </span>
        </article>

        <article className="app-kpi-card">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-base-content/55">Último gasto</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight">
              {formatMoney(expenseMetrics.lastExpense?.amount)}
            </p>
            <p className="mt-1 truncate text-xs text-base-content/55" title={expenseMetrics.lastExpense?.descripcion || ''}>
              {expenseMetrics.lastExpense
                ? `${expenseMetrics.lastExpense.descripcion} · ${toDateKey(expenseMetrics.lastExpense.expenseDate || expenseMetrics.lastExpense.createdAt) || '—'}`
                : 'Sin gastos en el periodo'}
            </p>
          </div>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
          </span>
        </article>

        <article className="app-kpi-card">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-base-content/55">Cantidad de gastos</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight">{expenseMetrics.count}</p>
            <p className="mt-1 text-xs text-base-content/55">Registros en el periodo seleccionado</p>
          </div>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-indigo-500/10 text-indigo-500">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M8 6h12" />
              <path d="M8 12h12" />
              <path d="M8 18h12" />
              <path d="M4 6h.01" />
              <path d="M4 12h.01" />
              <path d="M4 18h.01" />
            </svg>
          </span>
        </article>

        <article className="app-kpi-card">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-base-content/55">Monto gastado en total</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight">{formatMoney(expenseMetrics.total)}</p>
            <p className="mt-1 text-xs text-base-content/55">Suma de gastos del periodo</p>
          </div>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-rose-500/10 text-rose-600">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 7h18v10H3z" />
              <path d="M3 10h18" />
            </svg>
          </span>
        </article>

      </div>
    </section>
    )}

    {/* Tabla */}
    <div className="w-full min-w-0">
      <PaginatedTable
        auditType="ExpenseController:helados-expenses"
        containerClassName="w-full min-w-0 max-w-none p-0"
        tableClassName="table table-zebra w-full min-w-[980px] border text-sm"
        columns={canSeeActions
          ? [
              'ID',
              'GASTO',
              'MONTO',
              'TIPO',
              'CLASIFICACIÓN',
              'FECHA DEL GASTO',
              'SUCURSAL',
              'ACCIONES'
            ]
          : [
              'ID',
              'GASTO',
              'MONTO',
              'TIPO',
              'CLASIFICACIÓN',
              'FECHA DEL GASTO',
              'SUCURSAL'
            ]}
        data={filteredExpenses}
        filterTitle="Filtrar gastos"
        filterFields={[
          { key: 'descripcion', label: 'Gasto', type: 'text', placeholder: 'Buscar descripción...' },
          { key: 'amount', label: 'Monto', type: 'number', step: '0.01', placeholder: 'Ej. 15.25' },
          { key: 'typeExpense', label: 'Tipo', type: 'select', options: expenseTypeOptions, allLabel: 'Todos los tipos' },
          { key: 'classification', label: 'Clasificación', type: 'select', options: EXPENSE_CLASSIFICATIONS, allLabel: 'Todas las clasificaciones' }
        ]}
        filterValues={filters}
        onFilterApply={(nextFilters) => setFilters({
          descripcion: nextFilters.descripcion || '',
          amount: nextFilters.amount || '',
          typeExpense: nextFilters.typeExpense || '',
          classification: nextFilters.classification || ''
        })}
        onFilterClear={() => setFilters({ descripcion: '', amount: '', typeExpense: '', classification: '' })}
        renderRow={(ex) => (
          <tr key={ex.id} className="hover:bg-base-300">
            <td className="text-center">{ex.id}</td>
            <td className="text-center">{ex.descripcion}</td>
            <td className="text-center">$ {ex.amount}</td>
            <td className="text-center">{ex.typeExpense}</td>
            <td className="text-center">{expenseClassificationLabel(ex.classification)}</td>
            <td className="text-center">{ex.expenseDate || '—'}</td>
            <td className="text-center">
              {ex.branch?.name || 'Sin sucursal'}
            </td>

            {canSeeActions && (
              <td>
                <div className="flex justify-center gap-2">
                  {canUpdate && (
                    <button
                      className="btn btn-outline btn-warning btn-sm"
                      title="Editar gasto"
                      aria-label="Editar gasto"
                      onClick={() => openEditModal(ex)}
                    >
                      <EditIcon className="w-5 h-5 text-current" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      className="btn btn-outline btn-error btn-sm"
                      title="Eliminar gasto"
                      aria-label="Eliminar gasto"
                      onClick={() => openDeleteModal(ex.id, ex.descripcion)}
                    >
                      <DeleteIcon className="w-5 h-5 text-current" />
                    </button>
                  )}
                </div>
              </td>
            )}
          </tr>
        )}
        mobileRender={(ex) => (
          <article key={ex.id} className="min-w-0 rounded-md border border-base-300 bg-base-100 p-4 shadow-sm">
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="break-words font-semibold">{ex.descripcion}</h2>
                <p className="mt-1 text-xs text-base-content/65">{ex.typeExpense}</p>
              </div>
              <p className="shrink-0 text-lg font-semibold">${Number(ex.amount || 0).toFixed(2)}</p>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
              <div className="min-w-0">
                <dt className="text-xs text-base-content/60">Clasificación</dt>
                <dd className="break-words">{expenseClassificationLabel(ex.classification)}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-base-content/60">Fecha del gasto</dt>
                <dd className="break-words">{ex.expenseDate || '—'}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-base-content/60">Sucursal</dt>
                <dd className="break-words">{ex.branch?.name || 'Sin sucursal'}</dd>
              </div>
            </dl>

            <div className="mt-3 flex justify-end gap-2 border-t border-base-300 pt-2">
              <AuditLogButton
                targetType="ExpenseController:helados-expenses"
                targetId={ex.id}
                targetLabel={ex.descripcion}
              />
              {canUpdate && (
                <button
                  type="button"
                  className="btn btn-outline btn-warning btn-sm"
                  title="Editar gasto"
                  aria-label="Editar gasto"
                  onClick={() => openEditModal(ex)}
                >
                  <EditIcon className="h-5 w-5" />
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  className="btn btn-outline btn-error btn-sm"
                  title="Eliminar gasto"
                  aria-label="Eliminar gasto"
                  onClick={() => openDeleteModal(ex.id, ex.descripcion)}
                >
                  <DeleteIcon className="h-5 w-5" />
                </button>
              )}
            </div>
          </article>
        )}
        filasPorPagina={10}
        defaultSort={{ key: 'createdAt', direction: 'desc' }}
        sortConfig={[
          { label: 'ID', key: 'id', type: 'number' },
          { label: 'GASTO', key: 'descripcion', type: 'string' },
          { label: 'MONTO', key: 'amount', type: 'number' },
          { label: 'TIPO', key: 'typeExpense', type: 'string' },
          { label: 'CLASIFICACIÓN', key: 'classification', type: 'string' },
          { label: 'FECHA DEL GASTO', key: 'expenseDate', type: 'date' },
          { label: 'SUCURSAL', key: 'branch.name', type: 'string' }
        ]}
      />

    </div>

    {/* Modal registrar gasto */}
    <dialog id="save_modal" className="modal modal-middle">
      <div className="modal-box w-11/12 max-w-lg max-h-[90vh] overflow-y-auto">

        <h3 className="font-bold text-lg sm:text-xl text-yellow-500 text-center">
          {isEditing ? 'Editando el Gasto' : 'Registrando un Nuevo Gasto'}
        </h3>

        <form
          className="mt-4 space-y-3"
          onSubmit={handleSubmit}
        >
          <div>
            <label className="label">
              <span className="label-text">Descripción del gasto</span>
            </label>
            <textarea
              required
              placeholder="Descripción del gasto"
              className="textarea textarea-bordered w-full min-h-24"
              value={currentExpense.descripcion}
              onChange={(e) =>
                setCurrentExpense({
                  ...currentExpense,
                  descripcion: e.target.value
                })
              }
            />
          </div>

          <div>
            <label className="label">
              <span className="label-text">Tipo de gasto</span>
            </label>
            <select
              className="select select-bordered w-full"
              required
              value={currentExpense.typeExpense}
              onChange={(e) =>
                setCurrentExpense({
                  ...currentExpense,
                  typeExpense: e.target.value
                })
              }
            >
              <option value="">-- Selecciona un tipo de gasto --</option>
              {typeExpenseOptions.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">
              <span className="label-text">Clasificar el gasto</span>
            </label>
            <select
              className="select select-bordered w-full"
              value={currentExpense.classification || ''}
              onChange={(e) =>
                setCurrentExpense({
                  ...currentExpense,
                  classification: e.target.value
                })
              }
            >
              <option value="">-- Selecciona una clasificación --</option>
              {EXPENSE_CLASSIFICATIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">
              <span className="label-text">Monto del gasto</span>
            </label>
            <input
              type="number"
              required
              min="0.01"
              step="0.01"
              placeholder="Monto del gasto"
              className="input input-bordered w-full"
              value={currentExpense.amount}
              onChange={(e) =>
                setCurrentExpense({
                  ...currentExpense,
                  amount: e.target.value
                })
              }
            />
          </div>

          {canSetExpenseDate && (
            <div>
              <label className="label">
                <span className="label-text">Fecha del gasto</span>
              </label>
              <input
                type="date"
                required
                className="input input-bordered w-full"
                value={currentExpense.expenseDate || ''}
                onChange={(e) =>
                  setCurrentExpense({
                    ...currentExpense,
                    expenseDate: e.target.value
                  })
                }
              />
            </div>
          )}

          <div className="rounded border border-base-300 p-3 text-sm">
            <span className="text-base-content/65">Sucursal de trabajo:</span>{' '}
            <strong>{(isEditing ? currentExpense.branch : activeBranch)?.name || 'Selecciona una sucursal arriba'}</strong>
          </div>

          {saveError && (
            <p className="text-sm text-error" role="alert">
              {saveError}
            </p>
          )}

          {/* Información del usuario */}
          <div className="rounded-lg bg-base-200 p-3 text-sm space-y-1">
            <p>
              <strong>Usuario:</strong>{' '}
              {currentUser?.firstName} {currentUser?.lastName}
            </p>
            <p>
              <strong>Sucursal seleccionada:</strong>{' '}
              {(isEditing ? currentExpense.branch : activeBranch)?.name || 'Selecciona una sucursal arriba'}
            </p>
          </div>

          <div className="modal-action flex flex-col-reverse sm:flex-row">
            <button
              type="button"
              className="btn w-full sm:w-auto"
              onClick={() =>
                document.getElementById('save_modal').close()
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
              {isSaving && <ButtonSpinner />}
              {isSaving ? 'Guardando...' : isEditing ? 'Actualizar' : 'Registrar'}
            </button>
          </div>
        </form>
      </div>
    </dialog>

    {/* Modal confirmar eliminación */}
    <dialog id="delete_modal" className="modal modal-middle">
      <div className="modal-box w-11/12 max-w-md">

        <h3 className="font-bold text-lg text-red-500">
          Eliminar el Gasto Registrado
        </h3>

        <p className="py-4 break-words">
          ¿Estás seguro de eliminar el gasto?
          <strong className="block mt-2">{confirmDeleteDesc}</strong>
        </p>

        <div className="modal-action flex flex-col-reverse sm:flex-row">
          <button
            className="btn w-full sm:w-auto"
            onClick={() => {
              setconfirmDeleteId(null);
              setConfirmDeleteDesc('');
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

export default Expenses