
import React, { useState, useMemo, useEffect } from 'react';
import AuditLogButton from './AuditLogButton';
import TableFilter from './TableFilter';
import { useAuth } from '../context/AuthContext';

const PaginatedTable = ({
  columns,
  data = [],
  renderRow,
  extraAction,
  filterFields,
  filterValues = {},
  onFilterApply,
  onFilterClear,
  filterTitle,
  filasPorPagina = 4,
  defaultSort = { key: 'created_at', direction: 'desc' },
  sortConfig = [],
  enableSorting = true,
  auditType,
  mobileRender,
  maxRows,
  showPagination = true,
  emptyMessage,
  emptyIcon = null,
  pageIndex,
  onPageIndexChange,
  totalItems,
  paginationBusy = false,
  containerClassName = 'max-w-7xl mx-auto p-4',
  tableWrapperClassName = '',
  tableClassName = 'table table-zebra max-w-7xl mx-auto border',
  theadClassName = 'bg-primary text-primary-content'
}) => {
  const { hasPermission } = useAuth();
  const hasActionsColumn = columns.some((column) => column.trim().toLowerCase() === 'acciones');
  const showAudit = Boolean(auditType && hasActionsColumn && hasPermission('audit.view'));
  const [paginaActual, setPaginaActual] = useState(0);
  const [orden, setOrden] = useState(defaultSort);
  const isControlledPage = pageIndex !== undefined && Boolean(onPageIndexChange);
  const activePage = isControlledPage ? pageIndex : paginaActual;

  // Reiniciar la página cuando cambien los datos
  useEffect(() => {
    if (!isControlledPage) setPaginaActual(0);
  }, [data, isControlledPage]);

  // Obtener el tipo de ordenamiento
  const obtenerTipo = (key, valor) => {
    const config = sortConfig.find(item => item.key === key);

    if (config?.type) return config.type;

    if (
      key.toLowerCase().includes('fecha') ||
      key.toLowerCase().includes('date') ||
      key.toLowerCase().includes('created') ||
      key.toLowerCase().includes('updated') ||
      key.toLowerCase().includes('at')
    ) {
      return 'date';
    }

    if (typeof valor === 'number') return 'number';

    return 'string';
  };

  // Ordenar los registros
  const datosOrdenados = useMemo(() => {
    if (!Array.isArray(data)) return [];

    if (!enableSorting || !orden?.key) return data;

    return [...data].sort((a, b) => {
      const valorA = a?.[orden.key];
      const valorB = b?.[orden.key];

      // Valores nulos al final
      if (valorA == null && valorB == null) return 0;
      if (valorA == null) return 1;
      if (valorB == null) return -1;

      const tipo = obtenerTipo(orden.key, valorA);

      let resultado = 0;

      if (tipo === 'date') {
        const fechaA = new Date(valorA).getTime();
        const fechaB = new Date(valorB).getTime();

        resultado = (Number.isNaN(fechaA) ? 0 : fechaA) -
                    (Number.isNaN(fechaB) ? 0 : fechaB);
      } else if (tipo === 'number') {
        resultado = Number(valorA) - Number(valorB);
      } else {
        resultado = String(valorA).localeCompare(
          String(valorB),
          'es',
          { numeric: true, sensitivity: 'base' }
        );
      }

      return orden.direction === 'asc' ? resultado : -resultado;
    });
  }, [data, orden, sortConfig, enableSorting]);

  const totalRegistros = totalItems ?? datosOrdenados.length;
  const totalPaginas = Math.ceil(totalRegistros / filasPorPagina);

  const inicio = activePage * filasPorPagina;
  const endIndex = maxRows == null
    ? inicio + filasPorPagina
    : Math.min(inicio + filasPorPagina, maxRows);
  const datosVisibles = datosOrdenados.slice(inicio, endIndex);

  // Cambiar orden
  const cambiarOrden = (key) => {
    setOrden(prev => ({
      key,
      direction:
        prev.key === key && prev.direction === 'asc'
          ? 'desc'
          : 'asc'
    }));

    if (isControlledPage) onPageIndexChange(0);
    else setPaginaActual(0);
  };

  const cambiarPagina = (nextPage) => {
    const boundedPage = Math.max(0, Math.min(nextPage, Math.max(totalPaginas - 1, 0)));
    if (isControlledPage) onPageIndexChange(boundedPage);
    else setPaginaActual(boundedPage);
  };

  return (
    <div className={containerClassName}>

      {(extraAction || (filterFields && filterFields.length > 0)) && (
        <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
          {extraAction}
          {filterFields && filterFields.length > 0 && (
            <TableFilter
              fields={filterFields}
              values={filterValues}
              onApply={onFilterApply}
              onClear={onFilterClear}
              title={filterTitle}
            />
          )}
        </div>
      )}

      {mobileRender && (
        <div className="space-y-3 md:hidden">
          {datosVisibles.map((item, index) => mobileRender(item, index))}
          {datosVisibles.length === 0 && emptyMessage && (
            <div className="pos-empty-state flex flex-col items-center justify-center gap-2 py-10 text-center text-base-content/60">
              {emptyIcon && <span className="text-base-content/35" aria-hidden="true">{emptyIcon}</span>}
              <p>{emptyMessage}</p>
            </div>
          )}
        </div>
      )}

      <div className={`${mobileRender ? 'hidden md:block ' : ''}overflow-x-auto rounded-xl ${tableWrapperClassName}`}>
      <table className={tableClassName}>
        <thead className={theadClassName}>
          <tr className="text-center">
            {columns.map((col, idx) => {
              const config = sortConfig.find(item => item.label === col);
              const ordenable = enableSorting && (
                sortConfig.length === 0 || Boolean(config)
              );

              const key = config?.key ?? col;

              return (
                <th
                  key={idx}
                  onClick={() => ordenable && cambiarOrden(key)}
                  className={ordenable ? 'cursor-pointer select-none' : ''}
                >
                  {col}

                  {ordenable && (
                    <span className="ml-2">
                      {orden.key === key
                        ? orden.direction === 'asc' ? '▲' : '▼'
                        : '↕'}
                    </span>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>

        <tbody>
          {datosVisibles.map((item, index) => {
            const row = renderRow(item, index);
            if (!showAudit || !React.isValidElement(row) || row.type === React.Fragment) return row;

            const children = React.Children.toArray(row.props.children);
            const actionCellIndex = children.map((child) => child.type).lastIndexOf('td');
            if (actionCellIndex < 0) return row;

            const actionCell = children[actionCellIndex];
            const auditButton = (
              <AuditLogButton
                key="audit"
                targetType={auditType}
                targetId={item.id ?? item.idUser}
                targetLabel={item.name || item.username || item.descripcion || item.product?.name}
              />
            );

            const cellContents = React.Children.toArray(actionCell.props.children);
            const actionGroupIndex = cellContents.findIndex((child) => child.type === 'div');
            if (actionGroupIndex >= 0) {
              const actionGroup = cellContents[actionGroupIndex];
              cellContents[actionGroupIndex] = React.cloneElement(
                actionGroup,
                {},
                ...React.Children.toArray(actionGroup.props.children),
                auditButton
              );
            } else {
              cellContents.push(auditButton);
            }
            children[actionCellIndex] = React.cloneElement(actionCell, {}, cellContents);
            return React.cloneElement(row, {}, children);
          })}
          {datosVisibles.length === 0 && emptyMessage && (
            <tr>
              <td colSpan={columns.length} className="py-12 text-center text-base-content/60">
                <div className="pos-empty-state flex flex-col items-center justify-center gap-2">
                  {emptyIcon && <span className="text-base-content/35" aria-hidden="true">{emptyIcon}</span>}
                  <span>{emptyMessage}</span>
                </div>
              </td>
            </tr>
          )}
        </tbody>
      </table>
      </div>

      {showPagination && <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          className="btn btn-sm"
          onClick={() => cambiarPagina(activePage - 1)}
          disabled={activePage === 0 || paginationBusy}
        >
          « Anterior
        </button>

        <span className="whitespace-nowrap text-sm">
          Página <strong>{totalPaginas === 0 ? 0 : activePage + 1}</strong> de{' '}
          <strong>{totalPaginas}</strong>
        </span>

        <button
          className="btn btn-sm"
          onClick={() => cambiarPagina(activePage + 1)}
          disabled={activePage >= totalPaginas - 1 || paginationBusy}
        >
          Siguiente »
        </button>
      </div>}
    </div>
  );
};

export default PaginatedTable;
