import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { deleteProInvent, getProInvents, saveProInvent } from '../services/proInventService';
import PaginatedTable from '../component/PaginatedTable';
import TableFilter from '../component/TableFilter';
import { AddIcon, DeleteIcon, EditIcon, SaveIcon } from '../assets/icons';
import { getProducts } from '../services/productService';
import { useAuth } from '../context/AuthContext';
import { matchesNumber, matchesText } from '../utils/tableFilters';
import ButtonSpinner from '../component/ButtonSpinner';
import useSubmitLock from '../utils/useSubmitLock';
import { useLoadingEffect } from '../context/LoadingContext';

const ProInvent = () => {

    const [proInvents, setProInvents]                   = useState([]);
    const [products, setProducts]                       = useState([]);
    const [loading, setLoading]                         = useState(true);
    const [error, setError]                             = useState(null);
    const [isEditing, setIsEditing]                     = useState(false);
    const [addToExisting, setAddToExisting]             = useState(false);
    const [currentProInvent, setCurrentProInvent]       = useState({ product: null, stock: "" ,user:null, branch:null});
    const { currentUser, activeBranch, activeBranchId, hasPermission } = useAuth();
    const canCreate = hasPermission('product-inventory.create');
    const canUpdate = hasPermission('product-inventory.update');
    const canDelete = hasPermission('product-inventory.delete');
    const canViewReport = hasPermission('screen.reports.inventory-products');
    const [confirmDeleteId, setConfirmDeleteId]         = useState(null);
    const [isSaving, runLockedSave]                     = useSubmitLock(isEditing ? 'Editando...' : 'Guardando...');
    const [isDeleting, runLockedDelete]                 = useSubmitLock('Eliminando...');
    const [filters, setFilters]                         = useState({ product: '', stock: '' });
    const [showAllSummary, setShowAllSummary]           = useState(false);
    const [activeTab, setActiveTab]                     = useState('active');
    useLoadingEffect(loading, 'Cargando inventario de productos...');

    useEffect(() => {
        const fetchProInvents = async () =>{
            try{
                const data = await getProInvents();
                console.log(data);
                setProInvents(data);
            }catch(err){
                console.log(err);
            }finally{
                setLoading(false);
            }
        };
        fetchProInvents();
    }, []);

    useEffect(() => {
        const fetchProducts = async () => {
            try{
            const datapro = await getProducts();
            console.log(datapro);
            setProducts(datapro);
        }catch(err){
            console.log(err);        
        }
        };fetchProducts();
    },[]);

    const openCreateModal = () => {
      setCurrentProInvent({ product: null, stock: "", branch: activeBranch || null });
      setAddToExisting(false);
        setIsEditing(false);
        document.getElementById("pro_invent_modal").showModal();
    };

    const openEditModal = (proInvents) => {
        setCurrentProInvent({
            ...proInvents,
            branch: proInvents.branch || activeBranch || null
        });
        setIsEditing(true);
        document.getElementById("pro_invent_modal").showModal();

    }

    const handleSubmit = (e) => {
        e.preventDefault();
        return runLockedSave(async () => {
            const branchForInventory = currentProInvent.id ? currentProInvent.branch : activeBranch;
            if (!currentProInvent.product?.id || !branchForInventory?.id) return;
            try{
                await saveProInvent({
                    ...(currentProInvent.id ? { id: currentProInvent.id } : {}),
                    product: { id: currentProInvent.product.id },
                    branch: { id: Number(branchForInventory.id) },
                    stock: Number(currentProInvent.stock)
                }, !isEditing && addToExisting);
                const update = await getProInvents();
                setProInvents(update);
                if (Number(currentProInvent.stock) > 0) setActiveTab('active');
                document.getElementById("pro_invent_modal").close();
                setCurrentProInvent({ product: null, stock: "" ,user:null, branch:null })
            }catch(err){
                console.log(err);
            }
        });
    }

    const openDeleteModal = (id) => {
        setConfirmDeleteId(id);
        document.getElementById('delete_modal').showModal();    
    }

    const confirmDelete = () => runLockedDelete(async () => {
        try{
            await deleteProInvent(confirmDeleteId);
            const update = await getProInvents();
            setProInvents(update);
            setConfirmDeleteId(null);
            document.getElementById('delete_modal').close();
        }catch(err){
            console.log(err);
        }
    })

    const visibleProInvents = useMemo(
      () => proInvents.filter((item) => !activeBranchId || String(item.branch?.id) === String(activeBranchId)),
      [proInvents, activeBranchId]
    );

    const filteredProInvents = useMemo(() => visibleProInvents.filter((item) =>
      matchesText(item.product?.name, filters.product)
      && matchesNumber(item.stock, filters.stock, 0.0001)
    ), [visibleProInvents, filters]);

    const activeProInvents = useMemo(
      () => filteredProInvents.filter((item) => Number(item.stock || 0) > 0),
      [filteredProInvents]
    );

    const emptyProInvents = useMemo(
      () => filteredProInvents.filter((item) => Number(item.stock || 0) <= 0),
      [filteredProInvents]
    );

    const displayedProInvents = useMemo(() => {
      const source = activeTab === 'active' ? activeProInvents : emptyProInvents;
      return source.map((item) => ({
        ...item,
        productName: item.product?.name || 'Producto no asignado',
        branchName: item.branch?.name || 'Sin sucursal'
      }));
    }, [activeTab, activeProInvents, emptyProInvents]);

    const inventoryMetrics = useMemo(() => {
      const productKeys = new Set();
      const branchKeys = new Set();
      let totalStock = 0;

      filteredProInvents.forEach((item) => {
        const productKey = item.product?.id ?? item.product?.name;
        if (productKey !== undefined && productKey !== null && productKey !== '') {
          productKeys.add(String(productKey));
        }
        const branchKey = item.branch?.id ?? item.branch?.name;
        if (branchKey !== undefined && branchKey !== null && branchKey !== '') {
          branchKeys.add(String(branchKey));
        }
        totalStock += Number(item.stock) || 0;
      });

      return {
        totalProducts: productKeys.size,
        totalStock,
        activeBranches: branchKeys.size
      };
    }, [filteredProInvents]);

    const summaryItems = useMemo(() => {
      const grouped = new Map();

      filteredProInvents.forEach((item) => {
        const productName = item.product?.name || 'Producto no asignado';
        const branchName = item.branch?.name || 'Sin sucursal';
        const key = `${productName}__${branchName}`;
        const stock = Number(item.stock) || 0;
        const current = grouped.get(key);
        if (current) {
          current.stock += stock;
        } else {
          grouped.set(key, { key, productName, branchName, stock });
        }
      });

      return Array.from(grouped.values()).sort((a, b) => b.stock - a.stock);
    }, [filteredProInvents]);

    const summaryPreview = showAllSummary ? summaryItems : summaryItems.slice(0, 6);
    const maxSummaryStock = summaryItems.reduce((max, item) => Math.max(max, item.stock), 0) || 1;
    const numberFormat = (value) => Number(value || 0).toLocaleString('es-SV');

    if(loading) return <p className='text-center mt-10'>Cargando inventario de productos...</p>
    if(error)   return <p className='text-center mt-10 text-red-500'>{error}</p>

  
return (
  <div className="mx-auto w-full min-w-0 max-w-[1600px] px-3 py-5 sm:px-5 sm:py-6 lg:px-8 lg:py-8">

    {/* Encabezado y acciones */}
    <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
          Inventario de productos
        </h1>
        <p className="mt-1 text-sm text-base-content/60">
          Administración de existencias de productos por sucursal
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
            { key: 'product', label: 'Producto', type: 'text', placeholder: 'Buscar producto...' },
            { key: 'stock', label: 'Existencia', type: 'number', step: '1', placeholder: 'Ej. 12' }
          ]}
          values={filters}
          onApply={(nextFilters) => setFilters({
            product: nextFilters.product || '',
            stock: nextFilters.stock || ''
          })}
          onClear={() => setFilters({ product: '', stock: '' })}
          title="Filtrar inventario de productos"
        />
      </div>
    </header>

    {/* KPIs superiores */}
    <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3" aria-label="Indicadores de inventario">
      <article className="app-kpi-card">
        <div>
          <p className="text-xs font-semibold tracking-wide text-base-content/55">Total Productos</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight">{numberFormat(inventoryMetrics.totalProducts)}</p>
          <p className="mt-1 text-xs text-base-content/55">Productos con existencia registrada</p>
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
          <p className="mt-1.5 text-2xl font-bold tracking-tight">{numberFormat(inventoryMetrics.totalStock)}</p>
          <p className="mt-1 text-xs text-base-content/55">Unidades disponibles en inventario</p>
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
          <p className="mt-1 text-xs text-base-content/55">Sucursales con productos registrados</p>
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
      <section className="app-card min-w-0 p-4 sm:p-5" aria-label="Existencias de productos">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-base-300 pb-3">
          <div>
            <h2 className="text-base font-semibold">Existencias por producto</h2>
            <p className="mt-0.5 text-xs text-base-content/55">
              {numberFormat(displayedProInvents.length)} registros mostrados
            </p>
          </div>
        </div>

        <div role="tablist" className="tabs tabs-bordered mb-4" aria-label="Estado del inventario de productos">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'active'}
            className={`tab ${activeTab === 'active' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('active')}
          >
            <span>Activos</span>
            <span aria-hidden="true" className="badge badge-sm ml-2">{activeProInvents.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'empty'}
            className={`tab ${activeTab === 'empty' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('empty')}
          >
            <span>Vacíos</span>
            <span aria-hidden="true" className="badge badge-sm ml-2">{emptyProInvents.length}</span>
          </button>
        </div>

        <div className="w-full min-w-0 overflow-x-auto">
          <PaginatedTable
            key={activeTab}
            columns={['ID', 'PRODUCTO', 'EXISTENCIA', 'SUCURSAL', 'ACCIONES']}
            auditType="ProductInventoryController:helados-productInventory"
            data={displayedProInvents}
            emptyMessage={activeTab === 'active'
              ? 'No hay productos con existencia disponible.'
              : 'No hay productos en cero.'}
            renderRow={(proInvent) => (
              <tr key={proInvent.id} className="hover:bg-base-200">
                <td className="text-center">{proInvent.id}</td>

                <td className="text-center">
                  {proInvent.product?.name || 'Producto no asignado'}
                </td>

                <td className="text-center font-medium">
                  {proInvent.stock}
                </td>

                <td className="text-center">
                  {proInvent.branch?.name || 'Sin sucursal'}
                </td>

                <td>
                  <div className="flex flex-col sm:flex-row gap-2 justify-center min-w-[150px]">
                    {canUpdate && (
                      <button
                        className="btn btn-outline btn-warning btn-sm"
                        title="Editar inventario"
                        aria-label="Editar inventario"
                        onClick={() => openEditModal(proInvent)}
                      >
                        <EditIcon className="w-5 h-5" />
                      </button>
                    )}

                    {canDelete && (
                      <button
                        className="btn btn-outline btn-error btn-sm"
                        title="Eliminar inventario"
                        aria-label="Eliminar inventario"
                        onClick={() => openDeleteModal(proInvent.id)}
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
              { label: 'PRODUCTO', key: 'productName', type: 'string' },
              { label: 'EXISTENCIA', key: 'stock', type: 'number' },
              { label: 'SUCURSAL', key: 'branchName', type: 'string' },
            ]}
            containerClassName="w-full"
          />
        </div>
      </section>

      <aside className="app-card h-fit min-w-0 p-4 sm:p-5" aria-label="Resumen de existencias">
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-base-300 pb-3">
          <div>
            <h2 className="text-base font-semibold">Resumen de existencias</h2>
            <p className="mt-0.5 text-xs text-base-content/55">Unidades por producto y sucursal</p>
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
              const percentage = Math.max(4, Math.round((item.stock / maxSummaryStock) * 100));
              return (
                <li key={item.key} className="rounded-lg border border-base-200 bg-base-200/40 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium" title={item.productName}>{item.productName}</p>
                      <p className="mt-0.5 truncate text-xs text-base-content/55" title={item.branchName}>{item.branchName}</p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-primary">{numberFormat(item.stock)}</span>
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
            <Link to="/reports/products" className="btn btn-ghost btn-sm w-full justify-between">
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
          <Link to="/reports/products" className="btn btn-outline btn-sm sm:btn-md">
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
    <dialog id="pro_invent_modal" className="modal modal-middle">
      <div className="modal-box w-11/12 max-w-lg max-h-[90vh] overflow-y-auto">

        <h3 className="font-bold text-lg sm:text-xl mb-4">
          {isEditing
            ? "Editar Inventario de un Producto"
            : "Registrar compra de un producto"}
        </h3>

        <form className="mt-4 space-y-4" onSubmit={handleSubmit}>

          {/* Producto */}
          <div>
            <label className="label">
              <span className="label-text font-medium">Producto</span>
            </label>

            <select
              className="select select-bordered w-full"
              required
              value={currentProInvent.product?.id || ''}
              onChange={(e) => {
                const selectedId = Number(e.target.value);
                const selectedProduct =
                  products.find(p => p.id === selectedId) || null;

                setCurrentProInvent(prev => ({
                  ...prev,
                  product: selectedProduct
                }));
              }}
            >
              <option value="" disabled>
                Selecciona un producto
              </option>

              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded border border-base-300 p-3 text-sm">
            <span className="text-base-content/65">Sucursal de trabajo:</span>{' '}
            <strong>{(isEditing ? currentProInvent.branch : activeBranch)?.name || 'Selecciona una sucursal arriba'}</strong>
          </div>

          {/* Cantidad */}
          <div>
            <label className="label">
              <span className="label-text font-medium">Cantidad</span>
            </label>

            <input
              type="number"
              min="0"
              step="1"
              required
              className="input input-bordered w-full"
              placeholder="Ingresa la cantidad"
              value={currentProInvent.stock}
              onChange={(e) =>
                setCurrentProInvent({
                  ...currentProInvent,
                  stock: e.target.value
                })
              }
            />
          </div>

          {!isEditing && (
            <label className="label cursor-pointer justify-start gap-3">
              <input
                type="checkbox"
                className="checkbox checkbox-primary"
                checked={addToExisting}
                onChange={(event) => setAddToExisting(event.target.checked)}
              />
              <span className="label-text">Sumar esta cantidad a la existencia actual</span>
            </label>
          )}

          {/* Información del usuario */}
          <div className="bg-base-200 rounded-lg p-3 text-sm space-y-2">
            <p>
              <strong>Usuario:</strong>{' '}
              {currentUser?.firstName} {currentUser?.lastName}
            </p>

            <p>
              <strong>Sucursal seleccionada:</strong>{' '}
              {(isEditing ? currentProInvent.branch : activeBranch)?.name || 'Selecciona una sucursal arriba'}
            </p>
          </div>

          {/* Botones */}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">

            <button
              type="button"
              className="btn btn-outline btn-error w-full sm:w-auto"
              onClick={() =>
                document.getElementById("pro_invent_modal").close()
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
              {isSaving ? "Guardando..." : isEditing ? "Guardar Cambios" : "Registrar"}
            </button>

          </div>

        </form>
      </div>
    </dialog>

    {/* Modal de eliminación */}
    <dialog className="modal modal-middle" id="delete_modal">
      <div className="modal-box w-11/12 max-w-md">

        <h3 className="font-bold text-lg text-red-500 text-center">
          ¿Estás seguro de eliminar este registro?
        </h3>

        <p className="text-center text-sm sm:text-base py-3">
          Esta acción no se puede deshacer.
        </p>

        <div className="flex flex-col-reverse sm:flex-row justify-center gap-2 mt-4">

          <button
            className="btn btn-outline btn-success w-full sm:w-auto"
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
            {isDeleting ? "Eliminando..." : "Eliminar"}
          </button>

        </div>
      </div>
    </dialog>

  </div>
);

}

export default ProInvent;
