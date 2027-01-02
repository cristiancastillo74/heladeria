import React, { useEffect, useMemo, useState } from 'react';
import { AddIcon, DeleteIcon, EditIcon } from '../assets/icons';
import AuditLogButton from './AuditLogButton';
import PaginatedTable from './PaginatedTable';
import { showAlert } from './DialogHost';
import { productExtraAdminService } from '../services/adminConfigService';
import { getProducts } from '../services/productService';
import { matchesText } from '../utils/tableFilters';
import { useAuth } from '../context/AuthContext';
import { useLoading, useLoadingEffect } from '../context/LoadingContext';
import ButtonSpinner from './ButtonSpinner';
import useSubmitLock from '../utils/useSubmitLock';

const blankEntry = {
  iceCreamProductId: '',
  extraProductId: '',
  quantity: 1
};

const auditType = 'AdminConfigurationController:api-admin-product-extras';

export default function ProductExtrasSettings() {
  const { hasPermission } = useAuth();
  const { runWithLoading } = useLoading();
  const canCreate = hasPermission('settings.product-extras.create');
  const canUpdate = hasPermission('settings.product-extras.update');
  const canDelete = hasPermission('settings.product-extras.delete');
  const [extras, setExtras] = useState([]);
  const [products, setProducts] = useState([]);
  const [entry, setEntry] = useState(blankEntry);
  const [editingId, setEditingId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, runLockedSave] = useSubmitLock(editingId ? 'Editando...' : 'Guardando...');
  const [isDeleting, runLockedDelete] = useSubmitLock();
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [filters, setFilters] = useState({ iceCream: '', extra: '' });
  useLoadingEffect(isLoading, 'Cargando productos extras...');

  useEffect(() => {
    const loadData = async () => {
      setError('');
      try {
        const [extraData, productData] = await Promise.all([
          productExtraAdminService.list(),
          getProducts()
        ]);
        setExtras(extraData);
        setProducts(productData);
      } catch (requestError) {
        setError(
          requestError.response?.data?.message ||
          'No se pudo cargar la configuración de productos extras.'
        );
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, []);

  const refreshExtras = async () => {
    setExtras(await productExtraAdminService.list());
  };

  const iceCreamProducts = useMemo(
    () => products
      .filter((product) => Boolean(product.isIceCream))
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es', { sensitivity: 'base' })),
    [products]
  );

  const extraProducts = useMemo(
    () => products
      .filter((product) => !product.isIceCream)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es', { sensitivity: 'base' })),
    [products]
  );

  const filteredExtras = useMemo(
    () => extras.filter((item) =>
      matchesText(`${item.iceCreamName || ''} ${item.iceCreamCode || ''}`, filters.iceCream)
      && matchesText(`${item.extraName || ''} ${item.extraCode || ''}`, filters.extra)
    ),
    [extras, filters]
  );

  const resetForm = () => {
    setEditingId(null);
    setEntry(blankEntry);
    setError('');
  };

  const beginEdit = (item) => {
    setEditingId(item.id);
    setEntry({
      iceCreamProductId: String(item.iceCreamProductId || ''),
      extraProductId: String(item.extraProductId || ''),
      quantity: item.quantity ?? 1
    });
    setError('');
    setSuccess('');
  };

  const saveEntry = (event) => {
    event.preventDefault();
    return runLockedSave(async () => {
      setError('');
      setSuccess('');

      if (!entry.iceCreamProductId || !entry.extraProductId) {
        setError('Selecciona el helado y el producto extra.');
        return;
      }

      const quantity = Number(entry.quantity);
      if (!Number.isInteger(quantity) || quantity < 1) {
        setError('La cantidad debe ser un número entero mayor a 0.');
        return;
      }

      const payload = {
        iceCreamProductId: Number(entry.iceCreamProductId),
        extraProductId: Number(entry.extraProductId),
        quantity
      };

      try {
        if (editingId) {
          await productExtraAdminService.update(editingId, payload);
          setSuccess('Configuración actualizada.');
        } else {
          await productExtraAdminService.create(payload);
          setSuccess('Producto extra agregado.');
        }
        setEditingId(null);
        setEntry(blankEntry);
        await refreshExtras();
      } catch (requestError) {
        setError(
          requestError.response?.data?.message ||
          'No se pudo guardar. Revisa si el helado ya tiene configurado ese producto extra.'
        );
      }
    });
  };

  const removeEntry = (item) => runLockedDelete(async () => {
    const confirmed = await showAlert({
      title: 'Confirmar eliminación',
      message: `¿Eliminar "${item.extraName}" como producto extra de "${item.iceCreamName}"?`,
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
        await productExtraAdminService.remove(item.id);
        setSuccess('Producto extra eliminado.');
        if (editingId === item.id) resetForm();
        await refreshExtras();
      } catch (requestError) {
        setError(
          requestError.response?.data?.message ||
          'No se pudo eliminar la configuración.'
        );
      }
    });
  });

  return (
    <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
      <section className="min-w-0">
        <h2 className="mb-3 text-lg font-semibold">Productos extras</h2>
        <p className="mb-4 text-sm text-base-content/65">
          Define qué productos adicionales se descuentan automáticamente al registrar la venta de cada helado.
        </p>

        {error && <div className="alert alert-error mb-4" role="alert">{error}</div>}
        {success && <div className="alert alert-success mb-4" role="status">{success}</div>}

        {isLoading ? <p className="py-8 text-center">Cargando...</p> : (
          <PaginatedTable
            auditType={auditType}
            data={filteredExtras}
            filterTitle="Filtrar productos extras"
            filterFields={[
              { key: 'iceCream', label: 'Helado', type: 'text', placeholder: 'Buscar helado o código...' },
              { key: 'extra', label: 'Producto extra', type: 'text', placeholder: 'Buscar extra o código...' }
            ]}
            filterValues={filters}
            onFilterApply={(nextFilters) => setFilters({
              iceCream: nextFilters.iceCream || '',
              extra: nextFilters.extra || ''
            })}
            onFilterClear={() => setFilters({ iceCream: '', extra: '' })}
            columns={['ID', 'HELADO', 'PRODUCTO EXTRA', 'CANTIDAD', 'ACCIONES']}
            sortConfig={[
              { label: 'ID', key: 'id', type: 'number' },
              { label: 'HELADO', key: 'iceCreamName', type: 'string' },
              { label: 'PRODUCTO EXTRA', key: 'extraName', type: 'string' },
              { label: 'CANTIDAD', key: 'quantity', type: 'number' }
            ]}
            defaultSort={{ key: 'id', direction: 'asc' }}
            filasPorPagina={10}
            emptyMessage="No hay productos extras configurados."
            containerClassName="w-full min-w-0 max-w-none p-0"
            tableClassName="table table-zebra w-full min-w-[520px] text-sm"
            renderRow={(item) => (
              <tr key={item.id} className="hover:bg-base-300">
                <td className="whitespace-nowrap text-center">{item.id}</td>
                <td className="break-words text-center">
                  <span className="block font-medium">{item.iceCreamName}</span>
                  <span className="block text-xs text-base-content/60">{item.iceCreamCode}</span>
                </td>
                <td className="break-words text-center">
                  <span className="block font-medium">{item.extraName}</span>
                  <span className="block text-xs text-base-content/60">{item.extraCode}</span>
                </td>
                <td className="whitespace-nowrap text-center">{item.quantity}</td>
                <td>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {canUpdate && (
                      <button
                        type="button"
                        className="btn btn-outline btn-warning btn-sm"
                        title="Editar"
                        aria-label="Editar producto extra"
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
                        aria-label="Eliminar producto extra"
                        onClick={() => removeEntry(item)}
                        disabled={isDeleting}
                      >
                        <DeleteIcon className="h-5 w-5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )}
            mobileRender={(item) => (
              <article key={item.id} className="min-w-0 rounded-xl border border-base-300 bg-base-100 p-4 shadow-sm">
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="break-words font-semibold">{item.iceCreamName}</h3>
                    <p className="mt-1 text-xs text-base-content/65">
                      {item.iceCreamCode} · ID #{item.id}
                    </p>
                  </div>
                  <span className="badge badge-ghost badge-sm shrink-0 whitespace-nowrap">Cantidad: {item.quantity}</span>
                </div>

                <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-xs text-base-content/60">Producto extra</dt>
                    <dd className="break-words">{item.extraName}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-base-content/60">Código</dt>
                    <dd className="break-words">{item.extraCode}</dd>
                  </div>
                </dl>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-base-300 pt-3">
                  <AuditLogButton
                    targetType={auditType}
                    targetId={item.id}
                    targetLabel={`${item.iceCreamName} - ${item.extraName}`}
                  />
                  {canUpdate && (
                    <button
                      type="button"
                      className="btn btn-outline btn-warning btn-sm"
                      title="Editar"
                      aria-label="Editar producto extra"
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
                      aria-label="Eliminar producto extra"
                      onClick={() => removeEntry(item)}
                      disabled={isDeleting}
                    >
                      <DeleteIcon className="h-5 w-5" />
                    </button>
                  )}
                </div>
              </article>
            )}
          />
        )}
      </section>

      {(editingId ? canUpdate : canCreate) && <form className="h-fit min-w-0 border-t border-base-300 pt-6 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0" onSubmit={saveEntry}>
        <h2 className="text-lg font-semibold">
          {editingId ? 'Editar producto extra' : 'Agregar producto extra'}
        </h2>

        <label className="form-control mt-4">
          <span className="label-text mb-1">Helado</span>
          <select
            className="select select-bordered w-full"
            required
            value={entry.iceCreamProductId}
            onChange={(event) => setEntry({ ...entry, iceCreamProductId: event.target.value })}
          >
            <option value="">Selecciona un helado</option>
            {iceCreamProducts.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name} ({product.code})
              </option>
            ))}
          </select>
        </label>

        <label className="form-control mt-3">
          <span className="label-text mb-1">Producto extra</span>
          <select
            className="select select-bordered w-full"
            required
            value={entry.extraProductId}
            onChange={(event) => setEntry({ ...entry, extraProductId: event.target.value })}
          >
            <option value="">Selecciona un producto extra</option>
            {extraProducts.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name} ({product.code})
              </option>
            ))}
          </select>
        </label>

        <label className="form-control mt-3">
          <span className="label-text mb-1">Cantidad por unidad vendida</span>
          <input
            className="input input-bordered w-full"
            type="number"
            min="1"
            step="1"
            required
            value={entry.quantity}
            onChange={(event) => setEntry({ ...entry, quantity: event.target.value })}
          />
        </label>

        <p className="mt-3 text-xs text-base-content/60">
          Esta cantidad se descontará del inventario por cada unidad del helado vendida.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary" disabled={isSaving} aria-busy={isSaving}>
            {isSaving ? <ButtonSpinner /> : !editingId && <AddIcon className="h-4 w-4" />}
            {isSaving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Agregar'}
          </button>
          {editingId && (
            <button type="button" className="btn" onClick={resetForm}>
              Cancelar
            </button>
          )}
        </div>
      </form>}
    </div>
  );
}
