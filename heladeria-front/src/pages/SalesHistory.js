
import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { DeleteIcon, EditIcon } from '../assets/icons';
import { useAuth } from '../context/AuthContext';
import { useLoadingEffect } from '../context/LoadingContext';
import { deleteSale, getSalesHistory, getSalesStats } from '../services/saleService';
import { API_URL } from '../config/api';
import AuditLogButton from '../component/AuditLogButton';
import PaginatedTable from '../component/PaginatedTable';
import ButtonSpinner from '../component/ButtonSpinner';
import useSubmitLock from '../utils/useSubmitLock';
import {
  PAYMENT_METHOD,
  PAYMENT_METHOD_OPTIONS,
  getPaymentMethodBadgeClass,
  getPaymentMethodLabel,
  getSalePaymentMethod
} from '../utils/paymentMethods';

const currency = (amount) => `$${Number(amount || 0).toFixed(2)}`;
const dateTime = (value) => value ? new Date(value).toLocaleString('es-SV') : '—';
const numberFormat = (value) => Number(value || 0).toLocaleString('es-SV', {
  maximumFractionDigits: 2
});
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
const toDateInput = (value) => {
  const match = String(value || '').match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
};
const combineSaleDate = (originalCreatedAt, selectedDate) => {
  const match = String(originalCreatedAt || '').match(
    /^(\d{4}-\d{2}-\d{2})(T\d{2}:\d{2}:\d{2}(?:\.\d+)?)?/
  );
  const timePart = match?.[2] || 'T00:00:00';
  return `${selectedDate}${timePart}`;
};
const API_PAGE_SIZE = 50;
const DISPLAY_PAGE_SIZE = 10;

export default function SalesHistory() {
  const { activeBranchId, activeBranch, isGlobalAdmin, hasPermission } = useAuth();
  const canViewAudit = hasPermission('audit.view');
  const canUpdateSales = hasPermission('sales.update');
  const canDeleteSales = hasPermission('sales.delete');
  const canViewKpis = hasPermission('sales.kpis.view');
  const canSeeActions = canViewAudit || canUpdateSales || canDeleteSales;

  const branchId = activeBranchId || '';
  const [sales, setSales] = useState([]);
  const [currentPage, setCurrentPage] = useState(0);
  const [nextApiPage, setNextApiPage] = useState(0);
  const [totalSales, setTotalSales] = useState(0);
  const [hasMoreApiPages, setHasMoreApiPages] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedSale, setSelectedSale] = useState(null);
  const [editingSale, setEditingSale] = useState(null);
  const [editItems, setEditItems] = useState([]);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_METHOD.CASH);
  const [editDate, setEditDate] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, runLockedSavePayment] = useSubmitLock('Editando...');
  const [deleting, runLockedDelete] = useSubmitLock('Eliminando...');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filters, setFilters] = useState({ date: '', username: '', paymentMethod: '' });
  const [statsStartDate, setStatsStartDate] = useState(getMonthStartForInput());
  const [statsEndDate, setStatsEndDate] = useState(getTodayForInput());
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState('');
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);
  useLoadingEffect(loading, 'Cargando ventas...');
  useLoadingEffect(loadingMore, 'Cargando más ventas...');

  const loadSales = async (selectedBranchId = branchId, page = 0, append = false, activeFilters = filters) => {
    setError('');
    if (append) setLoadingMore(true);
    else {
      setLoading(true);
      setSales([]);
      setCurrentPage(0);
      setTotalSales(0);
      setHasMoreApiPages(false);
    }

    try {
      const data = await getSalesHistory(
        isGlobalAdmin ? selectedBranchId || undefined : undefined,
        page,
        API_PAGE_SIZE,
        activeFilters
      );

      setSales((currentSales) => append
        ? [...currentSales, ...data.content]
        : data.content);
      setTotalSales(data.totalElements);
      setNextApiPage(page + 1);
      setHasMoreApiPages(!data.last);
      return true;
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
        'No se pudieron cargar las ventas.'
      );
      return false;
    } finally {
      if (append) setLoadingMore(false);
      else setLoading(false);
    }
  };

  const changeSalesPage = async (targetPage) => {
    const firstRecordIndex = targetPage * DISPLAY_PAGE_SIZE;
    if (firstRecordIndex < sales.length) {
      setCurrentPage(targetPage);
      return;
    }

    if (hasMoreApiPages && !loadingMore) {
      const loaded = await loadSales(branchId, nextApiPage, true, filters);
      if (loaded) setCurrentPage(targetPage);
    }
  };

  useEffect(() => {
    if (!isGlobalAdmin) {
      loadSales(branchId, 0, false, filters);
      return;
    }
    if (isGlobalAdmin && branchId) {
      loadSales(branchId, 0, false, filters);
    }

    if (isGlobalAdmin && !branchId) {
      setSales([]);
      setCurrentPage(0);
      setTotalSales(0);
      setHasMoreApiPages(false);
      setLoading(false);
    }
  }, [branchId, isGlobalAdmin, filters]);

  useEffect(() => {
    let active = true;
    if (!canViewKpis) {
      setStats(null);
      setStatsError('');
      setStatsLoading(false);
      return undefined;
    }
    if (!statsStartDate || !statsEndDate || statsEndDate < statsStartDate) {
      setStats(null);
      setStatsError('La fecha final debe ser igual o posterior a la fecha inicial.');
      setStatsLoading(false);
      return undefined;
    }
    if (isGlobalAdmin && !branchId) {
      setStats(null);
      setStatsError('');
      setStatsLoading(false);
      return undefined;
    }

    setStatsLoading(true);
    setStatsError('');
    getSalesStats({
      startDate: statsStartDate,
      endDate: statsEndDate,
      branchId: isGlobalAdmin ? branchId : undefined
    }).then((data) => {
      if (active) setStats(data);
    }).catch((requestError) => {
      console.error('No se pudieron cargar los indicadores de ventas:', requestError);
      if (active) {
        setStats(null);
        setStatsError(
          requestError.response?.data?.message ||
          'No se pudieron cargar los indicadores de ventas.'
        );
      }
    }).finally(() => {
      if (active) setStatsLoading(false);
    });

    return () => { active = false; };
  }, [canViewKpis, statsStartDate, statsEndDate, branchId, isGlobalAdmin, statsRefreshKey]);

  const salesWithItemCount = sales.map((sale) => ({
    ...sale,
    paymentMethod: getSalePaymentMethod(sale),
    itemCount: (sale.items || []).reduce((count, item) => count + Number(item.quantity || 0), 0)
  }));

  const openEdit = (sale) => {
    setEditingSale(sale);
    setPaymentAmount(String(sale.paymentAmount ?? ''));
    setPaymentMethod(getSalePaymentMethod(sale));
    setEditDate(toDateInput(sale.createdAt));

    setEditItems(
      sale.items.map((item) => ({
        ...item,
        flavors: (item.flavors || []).map((flavor) => ({ ...flavor }))
      }))
    );

    setError('');
  };

  const editTotal = editItems.reduce(
    (sum, item) =>
      sum +
      (item.ignorePrice
        ? 0
        : Number(item.unitPrice || 0) * Number(item.quantity || 0)),
    0
  );
  const isElectronicPayment = paymentMethod === PAYMENT_METHOD.CARD
    || paymentMethod === PAYMENT_METHOD.TRANSFER;

  const updateEditItem = (itemIndex, key, value) => {
    setEditItems((current) =>
      current.map((item, index) =>
        index === itemIndex
          ? { ...item, [key]: value }
          : item
      )
    );
  };

  const updateEditFlavor = (itemIndex, flavorIndex, balls) => {
    setEditItems((current) =>
      current.map((item, index) =>
        index === itemIndex
          ? {
              ...item,
              flavors: item.flavors.map((flavor, selectedIndex) =>
                selectedIndex === flavorIndex
                  ? { ...flavor, balls: Number(balls) }
                  : flavor
              )
            }
          : item
      )
    );
  };

  const removeEditItem = (itemIndex) => {
    setEditItems((current) =>
      current.filter((_, index) => index !== itemIndex)
    );
  };

  const savePayment = (event) => {
    event.preventDefault();

    if (!editingSale) return;

    return runLockedSavePayment(async () => {
      setError('');

      try {
        if (editItems.length === 0) {
          setError(
            'La venta debe conservar al menos un artículo. Usa Eliminar venta si deseas anularla.'
          );
          return;
        }

        if (!editDate) {
          setError('Selecciona la fecha en que se realizó la venta.');
          return;
        }

        const electronicPayment = paymentMethod === PAYMENT_METHOD.CARD
          || paymentMethod === PAYMENT_METHOD.TRANSFER;
        const corrected = await axios.put(
          `${API_URL}/helados/sale/${editingSale.id}`,
          {
            ...(electronicPayment ? {} : { paymentAmount: Number(paymentAmount) }),
            cardPayment: paymentMethod === PAYMENT_METHOD.CARD,
            transferPayment: paymentMethod === PAYMENT_METHOD.TRANSFER,
            createdAt: combineSaleDate(editingSale.createdAt, editDate),
            items: editItems.map((item) => ({
              product: { id: item.productId },
              quantity: Number(item.quantity),
              ignorePrice: item.ignorePrice,
              ...(item.iceCream
                ? {
                    ballSelections: item.flavors.map((flavor) => ({
                      cylinderId: flavor.cylinderInventoryId ?? flavor.cylinderId,
                      balls: Number(flavor.balls)
                    }))
                  }
                : {})
            }))
          }
        );

        setEditingSale(null);
        setNotice('Venta corregida correctamente.');

        if (selectedSale?.id === corrected.data.id) {
          setSelectedSale(corrected.data);
        }

        await loadSales();
        setStatsRefreshKey((current) => current + 1);
      } catch (requestError) {
        setError(
          requestError.response?.data?.message ||
          'No se pudo actualizar el pago.'
        );
      }
    });
  };

  const confirmDelete = () => runLockedDelete(async () => {
    if (!pendingDelete) return;

    setError('');

    try {
      await deleteSale(pendingDelete.id);

      setNotice(
        `Venta #${pendingDelete.id} eliminada y existencias restauradas.`
      );

      setPendingDelete(null);

      if (selectedSale?.id === pendingDelete.id) {
        setSelectedSale(null);
      }

      await loadSales();
      setStatsRefreshKey((current) => current + 1);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
        'No se pudo eliminar la venta.'
      );

      setPendingDelete(null);
    }
  });

  return (
    <div className="-mx-4 -mt-4 min-h-full w-auto max-w-none overflow-x-hidden bg-base-100 px-3 py-4 sm:px-5 sm:py-6 lg:px-8 lg:py-8">

      <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">
            REGISTRO DE VENTAS
          </h1>

          <p className="mt-1 text-sm text-base-content/65">
            {isGlobalAdmin
              ? `Consulta las ventas de ${activeBranch?.name || 'la sucursal activa'}.`
              : 'Consulta las ventas registradas por tu usuario.'}
          </p>
        </div>
      </header>

      {error && (
        <div className="alert alert-error mb-4" role="alert">
          {error}
        </div>
      )}

      {notice && (
        <div className="alert alert-success mb-4" role="status">
          {notice}
        </div>
      )}

      {loading ? (
        <p className="py-10 text-center">
          Cargando ventas...
        </p>
      ) : isGlobalAdmin && !branchId ? (
        <p className="border border-dashed border-base-300 py-12 text-center text-base-content/60">
          Selecciona una sucursal de trabajo en la barra superior para consultar las ventas.
        </p>
      ) : (
        <>
          {canViewKpis && (
          <section className="mb-5" aria-label="Indicadores de ventas">
            <div className="app-card mb-4 flex flex-wrap items-end gap-3 p-4">
              <label className="form-control">
                <span className="label-text mb-1 text-xs font-semibold uppercase tracking-wide text-base-content/65">Desde</span>
                <input
                  type="date"
                  className="input input-bordered input-sm"
                  value={statsStartDate}
                  onChange={(event) => setStatsStartDate(event.target.value)}
                  aria-label="Fecha inicio de indicadores"
                />
              </label>
              <label className="form-control">
                <span className="label-text mb-1 text-xs font-semibold uppercase tracking-wide text-base-content/65">Hasta</span>
                <input
                  type="date"
                  className="input input-bordered input-sm"
                  value={statsEndDate}
                  onChange={(event) => setStatsEndDate(event.target.value)}
                  aria-label="Fecha fin de indicadores"
                />
              </label>
              {statsLoading && (
                <span className="pb-2 text-xs text-base-content/60">Actualizando indicadores...</span>
              )}
            </div>

            {statsError && (
              <div className="alert alert-warning mb-4" role="status">
                {statsError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <article className="app-kpi-card">
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-wide text-base-content/55">Ventas del periodo seleccionado</p>
                  <p className="mt-1.5 text-2xl font-bold tracking-tight">
                    {statsLoading && !stats ? '...' : currency(stats?.totalSales)}
                  </p>
                  <p className="mt-1 text-xs text-base-content/55">
                    Monto vendido del {statsStartDate} al {statsEndDate}
                  </p>
                </div>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 19V5" />
                    <path d="M4 19h16" />
                    <path d="m7 15 3-4 3 2 4-6" />
                  </svg>
                </span>
              </article>

              <article className="app-kpi-card">
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-wide text-base-content/55">Última venta</p>
                  <p className="mt-1.5 text-2xl font-bold tracking-tight">
                    {stats?.lastSaleId ? `#${stats.lastSaleId}` : '—'}
                  </p>
                  <p className="mt-1 truncate text-xs text-base-content/55">
                    {stats?.lastSaleAt ? dateTime(stats.lastSaleAt) : 'Sin ventas en el periodo'}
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
                  <p className="text-xs font-semibold tracking-wide text-base-content/55">Monto de la última venta</p>
                  <p className="mt-1.5 text-2xl font-bold tracking-tight">
                    {stats?.lastSaleId ? currency(stats?.lastSaleAmount) : '—'}
                  </p>
                  <p className="mt-1 text-xs text-base-content/55">Total cobrado en la última venta</p>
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
                  <p className="text-xs font-semibold tracking-wide text-base-content/55">Cantidad de ventas</p>
                  <p className="mt-1.5 text-2xl font-bold tracking-tight">
                    {numberFormat(stats?.salesCount)}
                  </p>
                  <p className="mt-1 text-xs text-base-content/55">Ventas registradas en el periodo</p>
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
                  <p className="text-xs font-semibold tracking-wide text-base-content/55">Producto más vendido</p>
                  <p className="mt-1.5 truncate text-2xl font-bold tracking-tight" title={stats?.topProduct || ''}>
                    {stats?.topProduct || '—'}
                  </p>
                  <p className="mt-1 text-xs text-base-content/55">
                    {stats?.topProduct
                      ? `${numberFormat(stats.topProductQuantity)} unidades vendidas`
                      : 'Sin productos vendidos en el periodo'}
                  </p>
                </div>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-500/10 text-sky-600">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" />
                    <path d="m4.5 7.8 7.5 4.2 7.5-4.2" />
                    <path d="M12 12v9" />
                  </svg>
                </span>
              </article>

              <article className="app-kpi-card">
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-wide text-base-content/55">Sabor de helado más vendido</p>
                  <p className="mt-1.5 truncate text-2xl font-bold tracking-tight" title={stats?.topFlavor || ''}>
                    {stats?.topFlavor || '—'}
                  </p>
                  <p className="mt-1 text-xs text-base-content/55">
                    {stats?.topFlavor
                      ? `${numberFormat(stats.topFlavorBalls)} bolas vendidas`
                      : 'Sin sabores vendidos en el periodo'}
                  </p>
                </div>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-pink-500/10 text-pink-600">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 3a4 4 0 0 0-4 4c-2 .5-3 1.8-3 3.5A3.5 3.5 0 0 0 8.5 14h7a3.5 3.5 0 0 0 3.5-3.5c0-1.7-1-3-3-3.5a4 4 0 0 0-4-4Z" />
                    <path d="M8 14 12 21l4-7" />
                  </svg>
                </span>
              </article>

              <article className="app-kpi-card">
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-wide text-base-content/55">Sabor de helado menos vendido</p>
                  <p className="mt-1.5 truncate text-2xl font-bold tracking-tight" title={stats?.leastFlavor || ''}>
                    {stats?.leastFlavor || '—'}
                  </p>
                  <p className="mt-1 text-xs text-base-content/55">
                    {stats?.leastFlavor
                      ? `${numberFormat(stats.leastFlavorBalls)} bolas vendidas`
                      : 'Sin sabores vendidos en el periodo'}
                  </p>
                </div>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet-500/10 text-violet-600">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 21a4 4 0 0 0 4-4c2-.5 3-1.8 3-3.5A3.5 3.5 0 0 0 15.5 10h-7A3.5 3.5 0 0 0 5 13.5c0 1.7 1 3 3 3.5a4 4 0 0 0 4 4Z" />
                    <path d="M8 10 12 3l4 7" />
                  </svg>
                </span>
              </article>
            </div>
          </section>
          )}

          <PaginatedTable
            data={salesWithItemCount}
            filasPorPagina={DISPLAY_PAGE_SIZE}
            pageIndex={currentPage}
            onPageIndexChange={changeSalesPage}
            totalItems={totalSales}
            paginationBusy={loadingMore}
            emptyMessage="No hay ventas para mostrar."
            filterTitle="Filtrar ventas"
            filterFields={[
              { key: 'date', label: 'Fecha', type: 'date' },
              { key: 'username', label: 'Usuario', type: 'text', placeholder: 'Buscar usuario...' },
              {
                key: 'paymentMethod',
                label: 'Método de pago',
                type: 'select',
                allLabel: 'Todos',
                options: PAYMENT_METHOD_OPTIONS
              }
            ]}
            filterValues={filters}
            onFilterApply={(nextFilters) => setFilters({
              date: nextFilters.date || '',
              username: (nextFilters.username || '').trim(),
              paymentMethod: nextFilters.paymentMethod || ''
            })}
            onFilterClear={() => setFilters({ date: '', username: '', paymentMethod: '' })}
            auditType="SaleController:helados-sale"
            containerClassName="w-full min-w-0 max-w-none p-0"
            tableClassName="table table-zebra w-full min-w-[900px] border text-sm"
            columns={[
              'VENTA', 'FECHA', ...(isGlobalAdmin ? ['USUARIO'] : []),
              'ARTÍCULOS', 'TOTAL', 'PAGÓ', 'VUELTO', 'MÉTODO', 'DETALLE',
              ...(canSeeActions ? ['ACCIONES'] : [])
            ]}
            defaultSort={{ key: 'createdAt', direction: 'desc' }}
            sortConfig={[
              { label: 'VENTA', key: 'id', type: 'number' },
              { label: 'FECHA', key: 'createdAt', type: 'date' },
              { label: 'USUARIO', key: 'username', type: 'string' },
              { label: 'ARTÍCULOS', key: 'itemCount', type: 'number' },
              { label: 'TOTAL', key: 'totalAmount', type: 'number' },
              { label: 'PAGÓ', key: 'paymentAmount', type: 'number' },
              { label: 'VUELTO', key: 'changeAmount', type: 'number' },
              { label: 'MÉTODO', key: 'paymentMethod', type: 'string' }
            ]}
            renderRow={(sale) => (
              <tr key={sale.id}>
                <td className="font-semibold">#{sale.id}</td>
                <td className="whitespace-nowrap">{dateTime(sale.createdAt)}</td>
                {isGlobalAdmin && <td>{sale.username}</td>}
                <td>{sale.itemCount}</td>
                <td>{currency(sale.totalAmount)}</td>
                <td>{currency(sale.paymentAmount)}</td>
                <td className="font-medium text-success">{currency(sale.changeAmount)}</td>
                <td>
                  <span className={`badge badge-sm ${getPaymentMethodBadgeClass(sale)}`}>
                    {getPaymentMethodLabel(sale)}
                  </span>
                </td>
                <td><button className="btn btn-sm btn-outline" onClick={() => setSelectedSale(sale)}>Ver venta</button></td>
                {canSeeActions && (
                  <td className="whitespace-nowrap">
                    <div className="flex flex-wrap justify-center gap-2">
                      {canUpdateSales && <button className="btn btn-outline btn-warning btn-sm" title="Editar pago y vuelto" aria-label="Editar pago y vuelto" onClick={() => openEdit(sale)}><EditIcon className="h-5 w-5" /></button>}
                      {canDeleteSales && <button className="btn btn-outline btn-error btn-sm" title="Eliminar venta" aria-label="Eliminar venta" onClick={() => setPendingDelete(sale)}><DeleteIcon className="h-5 w-5" /></button>}
                    </div>
                  </td>
                )}
              </tr>
            )}
            mobileRender={(sale) => (
              <article key={sale.id} className="min-w-0 rounded-md border border-base-300 bg-base-100 p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-semibold">Venta #{sale.id}</h2>
                    <p className="mt-1 text-xs text-base-content/65">{dateTime(sale.createdAt)}</p>
                    {isGlobalAdmin && <p className="mt-1 truncate text-sm">{sale.username}</p>}
                  </div>
                  <p className="shrink-0 text-lg font-semibold">{currency(sale.totalAmount)}</p>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-xs text-base-content/60">Artículos</dt><dd>{sale.itemCount}</dd></div>
                  <div><dt className="text-xs text-base-content/60">Pagó</dt><dd>{currency(sale.paymentAmount)}</dd></div>
                  <div><dt className="text-xs text-base-content/60">Vuelto</dt><dd className="text-success">{currency(sale.changeAmount)}</dd></div>
                  <div><dt className="text-xs text-base-content/60">Sucursal</dt><dd className="truncate">{sale.branchName}</dd></div>
                  <div className="col-span-2">
                    <dt className="text-xs text-base-content/60">Método de pago</dt>
                    <dd>
                      <span className={`badge badge-sm ${getPaymentMethodBadgeClass(sale)}`}>
                        {getPaymentMethodLabel(sale)}
                      </span>
                    </dd>
                  </div>
                </dl>
                <div className="mt-3 flex justify-end gap-2 border-t border-base-300 pt-2">
                  <button className="btn btn-sm btn-outline" onClick={() => setSelectedSale(sale)}>Ver venta</button>
                  {canViewAudit && <AuditLogButton targetType="SaleController:helados-sale" targetId={sale.id} targetLabel={`Venta #${sale.id}`} />}
                  {canUpdateSales && <button className="btn btn-outline btn-warning btn-sm" title="Editar pago y vuelto" aria-label="Editar pago y vuelto" onClick={() => openEdit(sale)}><EditIcon className="h-5 w-5" /></button>}
                  {canDeleteSales && <button className="btn btn-outline btn-error btn-sm" title="Eliminar venta" aria-label="Eliminar venta" onClick={() => setPendingDelete(sale)}><DeleteIcon className="h-5 w-5" /></button>}
                </div>
              </article>
            )}
          />

        </>
      )}

      {/* Modal detalle de venta */}
      {selectedSale && (
        <dialog open className="modal modal-open">
          <section className="modal-box max-w-3xl">
            <header className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-primary">
                  Detalle de venta
                </p>

                <h2 className="text-2xl font-semibold">
                  Venta #{selectedSale.id}
                </h2>
              </div>

              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setSelectedSale(null)}
                aria-label="Cerrar"
              >
                ×
              </button>
            </header>

            <div className="my-5 grid grid-cols-2 gap-3 md:grid-cols-4">
              <div>
                <p className="text-xs text-base-content/60">Fecha</p>
                <p>{dateTime(selectedSale.createdAt)}</p>
              </div>

              <div>
                <p className="text-xs text-base-content/60">Usuario</p>
                <p>{selectedSale.username}</p>
              </div>

              <div>
                <p className="text-xs text-base-content/60">Sucursal</p>
                <p>{selectedSale.branchName}</p>
              </div>

              <div>
                <p className="text-xs text-base-content/60">Total</p>
                <p className="font-semibold">
                  {currency(selectedSale.totalAmount)}
                </p>
              </div>

              <div>
                <p className="text-xs text-base-content/60">Método de pago</p>
                <p>
                  <span className={`badge badge-sm ${getPaymentMethodBadgeClass(selectedSale)}`}>
                    {getPaymentMethodLabel(selectedSale)}
                  </span>
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-base-300 bg-base-100">
              <table className="table table-sm">
                <thead>
                  <tr>
                    <th>Artículo</th>
                    <th>Cantidad</th>
                    <th>Precio unitario</th>
                    <th>Subtotal</th>
                    <th>Sabores</th>
                  </tr>
                </thead>

                <tbody>
                  {selectedSale.items.map((item, index) => (
                    <tr key={`${item.productId}-${index}`}>
                      <td>{item.productName}</td>
                      <td>{item.quantity}</td>
                      <td>{currency(item.unitPrice)}</td>
                      <td>
                        {currency(
                          Number(item.unitPrice || 0) *
                          Number(item.quantity || 0)
                        )}
                      </td>
                      <td>
                        {item.flavors?.length
                          ? item.flavors
                              .map(
                                (flavor) =>
                                  `${flavor.flavor} (${flavor.balls})`
                              )
                              .join(', ')
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4 text-right">
              <p>
                Total: <strong>{currency(selectedSale.totalAmount)}</strong>
              </p>

              <p>
                Pagó: <strong>{currency(selectedSale.paymentAmount)}</strong>
              </p>

              <p className="col-span-2">
                Vuelto:{' '}
                <strong className="text-success">
                  {currency(selectedSale.changeAmount)}
                </strong>
              </p>
            </div>
          </section>

          <button
            className="modal-backdrop"
            onClick={() => setSelectedSale(null)}
            aria-label="Cerrar detalle"
          />
        </dialog>
      )}

      {/* Modal edición */}
      {editingSale && (
        <dialog open className="modal modal-open">
          <form className="modal-box max-w-4xl" onSubmit={savePayment}>
            <h2 className="text-xl font-semibold">
              Editar venta #{editingSale.id}
            </h2>

            <p className="mt-2 text-sm text-base-content/70">
              Al guardar se recalculará el pago y vuelto. Si modificas artículos, se ajustarán las existencias.
            </p>

            <div className="mt-4 max-h-80 overflow-auto rounded-xl border border-base-300 bg-base-100">
              <table className="table table-sm">
                <thead>
                  <tr>
                    <th>Artículo</th>
                    <th>Cantidad</th>
                    <th>Sabores / bolas</th>
                    <th>Precio unit.</th>
                    <th />
                  </tr>
                </thead>

                <tbody>
                  {editItems.map((item, itemIndex) => (
                    <tr key={`${item.productId}-${itemIndex}`}>
                      <td>
                        {item.productName}
                        {item.ignorePrice ? ' (sin cargo)' : ''}
                      </td>

                      <td>
                        <input
                          aria-label={`Cantidad ${item.productName}`}
                          className="input input-bordered input-sm w-20"
                          type="number"
                          min="1"
                          required
                          value={item.quantity}
                          onChange={(event) =>
                            updateEditItem(
                              itemIndex,
                              'quantity',
                              Number(event.target.value)
                            )
                          }
                        />
                      </td>

                      <td>
                        {item.iceCream
                          ? item.flavors.map((flavor, flavorIndex) => (
                              <label
                                key={`${flavor.cylinderId}-${flavorIndex}`}
                                className="mb-1 flex items-center gap-2 text-sm"
                              >
                                <span>{flavor.flavor}</span>

                                <input
                                  aria-label={`Bolas ${flavor.flavor}`}
                                  className="input input-bordered input-xs w-16"
                                  type="number"
                                  min="1"
                                  required
                                  value={flavor.balls}
                                  onChange={(event) =>
                                    updateEditFlavor(
                                      itemIndex,
                                      flavorIndex,
                                      event.target.value
                                    )
                                  }
                                />
                              </label>
                            ))
                          : '—'}
                      </td>

                      <td>{currency(item.unitPrice)}</td>

                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs text-error"
                          onClick={() => removeEditItem(itemIndex)}
                          title="Quitar artículo"
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="mt-3 text-right">
              Nuevo total: <strong>{currency(editTotal)}</strong>
            </p>

            <label className="form-control mt-4">
              <span className="label-text mb-1">Fecha de la venta</span>

              <input
                className="input input-bordered"
                type="date"
                required
                value={editDate}
                onChange={(event) => setEditDate(event.target.value)}
              />
              <span className="label-text-alt mt-1 text-base-content/60">
                Se conservará la hora original de la venta.
              </span>
            </label>

            <label className="form-control mt-4">
              <span className="label-text mb-1">Método de pago</span>
              <select
                className="select select-bordered"
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
              >
                {PAYMENT_METHOD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>

            <label className="form-control mt-4">
              <span className="label-text mb-1">Monto recibido</span>

              <input
                className="input input-bordered"
                type="number"
                min={editTotal}
                step="0.01"
                required={!isElectronicPayment}
                disabled={isElectronicPayment}
                value={isElectronicPayment ? editTotal.toFixed(2) : paymentAmount}
                onChange={(event) => setPaymentAmount(event.target.value)}
              />
              {isElectronicPayment && (
                <span className="label-text-alt mt-1 text-base-content/60">
                  Con tarjeta o transferencia se cobra el total exacto; no es necesario ingresar el monto.
                </span>
              )}
            </label>

            <p className="mt-3 text-sm">
              Vuelto calculado:{' '}
              <strong>
                {currency(isElectronicPayment ? 0 : Number(paymentAmount || 0) - editTotal)}
              </strong>
            </p>

            {error && (
              <p className="mt-3 text-sm text-error" role="alert">
                {error}
              </p>
            )}

            <div className="modal-action">
              <button
                type="button"
                className="btn"
                onClick={() => setEditingSale(null)}
              >
                Cancelar
              </button>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
                aria-busy={saving}
              >
                {saving && <ButtonSpinner />}
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>

          <button
            className="modal-backdrop"
            onClick={() => setEditingSale(null)}
            aria-label="Cerrar edición"
          />
        </dialog>
      )}

      {/* Modal confirmar eliminación */}
      {pendingDelete && (
        <dialog open className="modal modal-open">
          <div className="modal-box">
            <h2 className="text-lg font-semibold">
              Eliminar venta #{pendingDelete.id}
            </h2>

            <p className="py-4">
              Se restaurarán las existencias de productos y cilindros que
              descontó esta venta. ¿Continuar?
            </p>

            <div className="modal-action">
              <button
                className="btn"
                onClick={() => setPendingDelete(null)}
              >
                Cancelar
              </button>

              <button
                className="btn btn-error"
                onClick={confirmDelete}
                disabled={deleting}
                aria-busy={deleting}
              >
                {deleting && <ButtonSpinner />}
                {deleting ? 'Eliminando...' : 'Eliminar venta'}
              </button>
            </div>
          </div>

          <button
            className="modal-backdrop"
            onClick={() => setPendingDelete(null)}
            aria-label="Cancelar eliminación"
          />
        </dialog>
      )}

    </div>
  );
}
