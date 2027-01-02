import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { DeleteIcon, EditIcon, ExcelIcon, PdfIcon } from '../assets/icons';
import { API_URL } from '../config/api';
import AuditLogButton from '../component/AuditLogButton';
import PdfExportDialog from '../component/PdfExportDialog';
import ButtonSpinner from '../component/ButtonSpinner';
import useSubmitLock from '../utils/useSubmitLock';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import { useLoadingEffect } from '../context/LoadingContext';
import { drawPdfSections, drawReportFooter, drawReportHeader } from '../utils/pdfReport';
import { formatQuantity, formatUnitOfMeasure } from '../utils/reportFormatters';
import { buildOrderReportSections } from '../utils/orderReportSections';

const money = (value) => `$${Number(value || 0).toFixed(2)}`;
const dateLabel = (value) => value ? new Date(value).toLocaleString('es-SV') : '';
const VAT_RATE = 0.13;
const calculateVat = (subtotal) => Math.round((subtotal * VAT_RATE + Number.EPSILON) * 100) / 100;

const compareValues = (a, b, type) => {
  if (type === 'number') {
    const numA = Number(a);
    const numB = Number(b);
    if (Number.isNaN(numA) && Number.isNaN(numB)) return 0;
    if (Number.isNaN(numA)) return 1;
    if (Number.isNaN(numB)) return -1;
    return numA - numB;
  }
  if (type === 'date') {
    const dateA = new Date(a).getTime();
    const dateB = new Date(b).getTime();
    const safeA = Number.isNaN(dateA) ? 0 : dateA;
    const safeB = Number.isNaN(dateB) ? 0 : dateB;
    return safeA - safeB;
  }
  return String(a).localeCompare(String(b), 'es', { numeric: true, sensitivity: 'base' });
};

const sortRows = (rows, sort, accessors) => {
  if (!sort?.key || !accessors[sort.key]) return rows;
  const accessor = accessors[sort.key];
  return [...rows].sort((a, b) => {
    const valueA = accessor.value(a);
    const valueB = accessor.value(b);
    const emptyA = valueA == null || valueA === '';
    const emptyB = valueB == null || valueB === '';
    if (emptyA && emptyB) return 0;
    if (emptyA) return 1;
    if (emptyB) return -1;
    const result = compareValues(valueA, valueB, accessor.type);
    return sort.direction === 'asc' ? result : -result;
  });
};

const toggleSort = (setSort, key) => {
  setSort((current) => ({
    key,
    direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc'
  }));
};

function SortableTh({ label, sortKey, sort, onSort, className = '' }) {
  const active = sort.key === sortKey;
  return (
    <th
      className={`cursor-pointer select-none ${className}`}
      onClick={() => onSort(sortKey)}
      aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      {label}
      <span className="ml-2" aria-hidden="true">
        {active ? (sort.direction === 'asc' ? '▲' : '▼') : '↕'}
      </span>
    </th>
  );
}

const formatLinkOption = (option) => (
  `${option.code && option.code.trim() ? option.code.trim() : 'Sin código'} - ${option.title || 'Sin nombre'}`
);

export default function PurchaseOrderReport({ type }) {
  const isIceCream = type === 'ICE_CREAM';
  const title = isIceCream ? 'Pedido de helados' : 'Pedido de productos';
  const linkedTypeName = isIceCream ? 'productos' : 'helados';
  const linkedTypeTitle = isIceCream ? 'pedido de productos' : 'pedido de helados';
  const { activeBranchId, activeBranch, availableBranches, hasPermission } = useAuth();
  const { branding } = useBranding();
  const typeKey = isIceCream ? 'ice-creams' : 'products';
  const canViewOrders = hasPermission(`purchase-orders.${typeKey}.view`)
    || hasPermission('purchase-orders.overview.view');
  const canCreateOrders = hasPermission(`purchase-orders.${typeKey}.create`);
  const canUpdateOrders = hasPermission(`purchase-orders.${typeKey}.update`);
  const canLoadCandidates = hasPermission(`purchase-orders.${typeKey}.view`)
    || canCreateOrders || canUpdateOrders;
  const [branchId, setBranchId] = useState(activeBranchId || '');
  const [candidates, setCandidates] = useState([]);
  const [selectedItems, setSelectedItems] = useState([]);
  const [savedOrders, setSavedOrders] = useState([]);
  const [currentOrderId, setCurrentOrderId] = useState(null);
  const [orderTitle, setOrderTitle] = useState('');
  const [orderCode, setOrderCode] = useState('');
  const [linkOptions, setLinkOptions] = useState([]);
  const [linkedOrderId, setLinkedOrderId] = useState('');
  const [linkedOrderFallback, setLinkedOrderFallback] = useState(null);
  const [includePrices, setIncludePrices] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, runLockedSaveOrder] = useSubmitLock(currentOrderId ? 'Editando...' : 'Guardando...');
  useLoadingEffect(loading, 'Cargando pedidos...');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [candidateSort, setCandidateSort] = useState({ key: 'currentStock', direction: 'asc' });
  const [detailSort, setDetailSort] = useState({ key: null, direction: 'asc' });
  const [savedSort, setSavedSort] = useState({ key: 'updatedAt', direction: 'desc' });
  const [pdfDialogOpen, setPdfDialogOpen] = useState(false);
  const [pdfColumns, setPdfColumns] = useState(['name', 'currentStock', 'quantity', 'unit', 'unitPrice', 'subtotal']);
  const [pdfIncludeFooter, setPdfIncludeFooter] = useState(true);
  const [pdfBusy, setPdfBusy] = useState(false);
  const canEditCurrentOrder = currentOrderId ? canUpdateOrders : canCreateOrders;
  const canSaveCurrentOrder = currentOrderId ? canUpdateOrders : canCreateOrders;

  const total = useMemo(() => selectedItems.reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.quantity || 0), 0
  ), [selectedItems]);
  const vat = includePrices ? calculateVat(total) : 0;
  const totalWithVat = total + vat;

  const visibleSavedOrders = useMemo(() => savedOrders.filter((order) =>
    String(order.branchId) === String(branchId)
  ), [savedOrders, branchId]);

  const sortedCandidates = useMemo(() => sortRows(candidates, candidateSort, {
    name: { type: 'string', value: (candidate) => candidate.name },
    currentStock: { type: 'number', value: (candidate) => Number(candidate.currentStock) },
    unitPrice: { type: 'number', value: (candidate) => candidate.unitPrice == null ? null : Number(candidate.unitPrice) }
  }), [candidates, candidateSort]);

  const sortedSelectedItems = useMemo(() => sortRows(selectedItems, detailSort, {
    name: { type: 'string', value: (item) => item.name },
    currentStock: { type: 'number', value: (item) => Number(item.currentStock) },
    quantity: { type: 'number', value: (item) => Number(item.quantity) },
    unitPrice: { type: 'number', value: (item) => item.unitPrice === '' || item.unitPrice == null ? null : Number(item.unitPrice) },
    subtotal: { type: 'number', value: (item) => Number(item.unitPrice || 0) * Number(item.quantity || 0) }
  }), [selectedItems, detailSort]);

  const sortedSavedOrders = useMemo(() => sortRows(visibleSavedOrders, savedSort, {
    title: { type: 'string', value: (order) => order.title },
    code: { type: 'string', value: (order) => order.code },
    branchName: { type: 'string', value: (order) => order.branchName },
    updatedAt: { type: 'date', value: (order) => order.updatedAt || order.createdAt },
    lines: { type: 'number', value: (order) => (order.items || []).length },
    includePrices: { type: 'string', value: (order) => order.includePrices ? 'Incluidos' : 'Ocultos' },
    link: {
      type: 'string',
      value: (order) => order.linkedOrderId
        ? `${order.linkedOrderType === 'PRODUCT' ? 'Productos' : 'Helados'}: ${order.linkedOrderTitle}${order.linkedOrderCode ? ` (${order.linkedOrderCode})` : ''}`
        : ''
    }
  }), [visibleSavedOrders, savedSort]);

  const linkSelectOptions = useMemo(() => {
    const options = [...linkOptions];
    if (linkedOrderId && linkedOrderFallback
        && String(linkedOrderFallback.id) === String(linkedOrderId)
        && !options.some((option) => String(option.id) === String(linkedOrderId))) {
      options.push({ ...linkedOrderFallback, linkedOrderId: currentOrderId });
    }
    return options;
  }, [linkOptions, linkedOrderId, linkedOrderFallback, currentOrderId]);

  const selectedLinkedOrder = useMemo(() => (
    linkSelectOptions.find((option) => String(option.id) === String(linkedOrderId)) || null
  ), [linkSelectOptions, linkedOrderId]);

  const reportSections = useMemo(
    () => buildOrderReportSections(selectedItems, type),
    [selectedItems, type]
  );

  const orderPdfColumns = useMemo(() => {
    const columns = [
      { key: 'name', label: 'Artículo', value: (item) => item.name },
      {
        key: 'currentStock',
        label: 'Existencia',
        value: (item) => Number(item.currentStock || 0).toFixed(isIceCream ? 2 : 0)
      },
      { key: 'quantity', label: 'Cantidad a pedir', value: (item) => formatQuantity(item.quantity) },
      {
        key: 'unit',
        label: 'Unidad de medida',
        value: (item) => formatUnitOfMeasure(item.unit, isIceCream ? 'cilindro' : 'unidad')
      }
    ];
    if (includePrices) {
      columns.push(
        { key: 'unitPrice', label: 'Precio unitario', value: (item) => money(item.unitPrice) },
        {
          key: 'subtotal',
          label: 'Subtotal',
          value: (item) => money(Number(item.unitPrice || 0) * Number(item.quantity || 0))
        }
      );
    }
    return columns;
  }, [includePrices, isIceCream]);

  const loadOrders = async () => {
    const response = await axios.get(`${API_URL}/api/purchase-orders/${type}`);
    setSavedOrders(response.data);
  };

  const loadCandidates = async (selectedBranchId) => {
    if (!selectedBranchId) {
      setCandidates([]);
      return [];
    }
    const response = await axios.get(`${API_URL}/api/purchase-orders/${type}/candidates`, {
      params: { branchId: selectedBranchId }
    });
    setCandidates(response.data);
    return response.data;
  };

  const loadLinkOptions = async (selectedBranchId) => {
    if (!selectedBranchId) {
      setLinkOptions([]);
      return [];
    }
    const response = await axios.get(`${API_URL}/api/purchase-orders/${type}/link-options`, {
      params: { branchId: selectedBranchId }
    });
    setLinkOptions(response.data);
    return response.data;
  };

  useEffect(() => {
    if (!canViewOrders) {
      setLoading(false);
      return;
    }
    loadOrders()
      .catch((requestError) => {
        setError(requestError.response?.data?.message || 'No se pudo cargar el módulo de pedidos.');
      })
      .finally(() => setLoading(false));
  }, [type, canViewOrders]);

  useEffect(() => {
    if (!branchId || !canLoadCandidates) {
      setCandidates([]);
      return;
    }
    loadCandidates(branchId).catch((requestError) => {
      setError(requestError.response?.data?.message || 'No se pudo cargar el inventario de la sucursal.');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId, type, canLoadCandidates]);

  useEffect(() => {
    if (!branchId || !canLoadCandidates) {
      setLinkOptions([]);
      return;
    }
    let ignore = false;
    axios.get(`${API_URL}/api/purchase-orders/${type}/link-options`, {
      params: { branchId }
    }).then((response) => {
      if (!ignore) setLinkOptions(response.data);
    }).catch((requestError) => {
      if (!ignore) {
        setError(requestError.response?.data?.message || 'No se pudieron cargar los pedidos para vincular.');
      }
    });
    return () => { ignore = true; };
  }, [branchId, type, canLoadCandidates]);

  useEffect(() => {
    if (!currentOrderId && selectedItems.length === 0) {
      setBranchId(activeBranchId || '');
    }
  }, [activeBranchId, currentOrderId, selectedItems.length]);

  const startNewOrder = () => {
    setCurrentOrderId(null);
    setBranchId(activeBranchId || '');
    setSelectedItems([]);
    setOrderTitle('');
    setOrderCode('');
    setLinkedOrderId('');
    setLinkedOrderFallback(null);
    setIncludePrices(true);
    setError('');
    setNotice('');
  };

  const addItem = (candidate) => {
    setSelectedItems((current) => {
      if (current.some((item) => item.itemId === candidate.id)) return current;
      return [...current, {
        itemId: candidate.id,
        name: candidate.name,
        currentStock: candidate.currentStock,
        unit: candidate.unit,
        quantity: 1,
        unitPrice: candidate.unitPrice == null ? '' : String(candidate.unitPrice)
      }];
    });
  };

  const updateLine = (itemId, key, value) => {
    setSelectedItems((current) => current.map((item) => item.itemId === itemId
      ? { ...item, [key]: value }
      : item));
  };

  const removeLine = (itemId) => {
    setSelectedItems((current) => current.filter((item) => item.itemId !== itemId));
  };

  const editSavedOrder = async (order) => {
    setError('');
    setNotice('');
    try {
      const response = await axios.get(`${API_URL}/api/purchase-orders/${type}/${order.id}`);
      const saved = response.data;
      setCurrentOrderId(saved.id);
      setBranchId(String(saved.branchId));
      setOrderTitle(saved.title || '');
      setOrderCode(saved.code || '');
      setLinkedOrderId(saved.linkedOrderId ? String(saved.linkedOrderId) : '');
      setLinkedOrderFallback(saved.linkedOrderId ? {
        id: saved.linkedOrderId,
        title: saved.linkedOrderTitle || '',
        code: saved.linkedOrderCode || ''
      } : null);
      setIncludePrices(saved.includePrices);
      setCandidates(canLoadCandidates ? await loadCandidates(saved.branchId) : []);
      if (canLoadCandidates) loadLinkOptions(saved.branchId).catch(() => {});
      setSelectedItems(saved.items.map((item) => ({
        itemId: item.itemId,
        name: item.name,
        currentStock: item.currentStock,
        unit: item.unit,
        quantity: item.quantity,
        unitPrice: item.unitPrice == null ? '' : String(item.unitPrice)
      })));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'No se pudo abrir el reporte guardado.');
    }
  };

  const saveOrder = () => runLockedSaveOrder(async () => {
    setError('');
    setNotice('');
    if (!canSaveCurrentOrder) {
      setError('No tienes permiso para guardar este pedido.');
      return;
    }
    if (!branchId) {
      setError('Selecciona una sucursal.');
      return;
    }
    if (selectedItems.length === 0) {
      setError('Agrega por lo menos un artículo al pedido.');
      return;
    }
    if (includePrices && selectedItems.some((item) => item.unitPrice === '' || !Number.isFinite(Number(item.unitPrice)) || Number(item.unitPrice) < 0)) {
      setError('Completa un precio unitario válido para cada artículo.');
      return;
    }

    const payload = {
      branchId: Number(branchId),
      title: orderTitle.trim(),
      code: orderCode.trim() || null,
      includePrices,
      items: selectedItems.map((item) => ({
        itemId: item.itemId,
        quantity: Number(item.quantity),
        unitPrice: includePrices ? Number(item.unitPrice) : null
      })),
      linkedOrderId: linkedOrderId ? Number(linkedOrderId) : null
    };

    try {
      const response = currentOrderId
        ? await axios.put(`${API_URL}/api/purchase-orders/${type}/${currentOrderId}`, payload)
        : await axios.post(`${API_URL}/api/purchase-orders/${type}`, payload);
      const saved = response.data;
      setCurrentOrderId(saved.id);
      setOrderTitle(saved.title || '');
      setOrderCode(saved.code || '');
      setLinkedOrderId(saved.linkedOrderId ? String(saved.linkedOrderId) : '');
      setLinkedOrderFallback(saved.linkedOrderId ? {
        id: saved.linkedOrderId,
        title: saved.linkedOrderTitle || '',
        code: saved.linkedOrderCode || ''
      } : null);
      setNotice(currentOrderId ? 'Reporte actualizado.' : 'Reporte guardado.');
      await loadOrders();
      if (canLoadCandidates) loadLinkOptions(branchId).catch(() => {});
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'No se pudo guardar el reporte.');
    }
  });

  const exportRows = () => {
    const headers = ['Artículo', 'Existencia', 'Cantidad a pedir', 'Unidad de medida'];
    if (includePrices) headers.push('Precio unitario', 'Subtotal');
    const rows = [headers];
    const emptyRow = () => Array(headers.length).fill('');

    reportSections.forEach((section, sectionIndex) => {
      if (sectionIndex > 0) rows.push(emptyRow());
      rows.push([section.title, ...Array(headers.length - 1).fill('')]);
      section.rows.forEach((item) => {
        const row = [
          item.name,
          Number(item.currentStock || 0).toFixed(isIceCream ? 2 : 0),
          formatQuantity(item.quantity),
          formatUnitOfMeasure(item.unit, isIceCream ? 'cilindro' : 'unidad')
        ];
        if (includePrices) {
          row.push(
            Number(item.unitPrice || 0),
            Number(item.unitPrice || 0) * Number(item.quantity || 0)
          );
        }
        rows.push(row);
      });
    });

    if (includePrices) {
      const totalRow = (label, value) => {
        const row = emptyRow();
        row[0] = label;
        row[headers.length - 1] = value;
        return row;
      };
      rows.push(emptyRow());
      rows.push(totalRow('Subtotal', total));
      rows.push(totalRow('IVA (13%)', vat));
      rows.push(totalRow('Total con IVA', totalWithVat));
    }
    return rows;
  };

  const exportSuffix = [branchId, orderCode.trim()].filter(Boolean).join('_').replace(/[^\w.-]+/g, '-');

  const exportExcel = () => {
    if (!selectedItems.length) return setError('Agrega artículos antes de exportar.');
    const sheet = XLSX.utils.aoa_to_sheet(exportRows());
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, isIceCream ? 'Pedido de helados' : 'Pedido de productos');
    XLSX.writeFile(workbook, `${isIceCream ? 'pedido_helados' : 'pedido_productos'}_${exportSuffix}.xlsx`);
  };

  const openPdfDialog = () => {
    if (!selectedItems.length) return setError('Agrega artículos antes de exportar.');
    const availableKeys = orderPdfColumns.map((column) => column.key);
    setPdfColumns((current) => {
      const next = current.filter((key) => availableKeys.includes(key));
      return next.length ? next : availableKeys;
    });
    setPdfDialogOpen(true);
  };

  const exportPdf = async () => {
    if (!selectedItems.length) {
      setError('Agrega artículos antes de exportar.');
      setPdfDialogOpen(false);
      return;
    }
    setPdfBusy(true);
    try {
      const doc = new jsPDF('p', 'mm', 'a4');
      const branchName = availableBranches.find((branch) =>
        String(branch.id) === String(branchId)
      )?.name || activeBranch?.name || '';
      const subtitleLines = [
        `Sucursal: ${branchName}`,
        `Código: ${orderCode.trim() || '—'}`,
        `Fecha: ${new Date().toLocaleDateString('es-SV')}`
      ];
      if (selectedLinkedOrder) {
        subtitleLines.push(`Vinculado con ${linkedTypeTitle}: ${formatLinkOption(selectedLinkedOrder)}`);
      }
      const headerStartY = await drawReportHeader(doc, {
        branding,
        title: orderTitle.trim() || title,
        subtitleLines
      });

      const finalY = drawPdfSections(doc, {
        sections: reportSections,
        columns: orderPdfColumns,
        selectedKeys: pdfColumns,
        startY: headerStartY,
        margin: 14,
        gap: 6,
        sectionTitleSize: 10.5,
        tableStyles: { fontSize: 9 },
        headStyles: { fillColor: [29, 106, 91] }
      });
      if (includePrices && pdfIncludeFooter) {
        let summaryY = finalY + 9;
        if (summaryY + 18 > doc.internal.pageSize.getHeight() - 10) {
          doc.addPage();
          summaryY = 20;
        }
        doc.text(`Subtotal: ${money(total)}`, 14, summaryY);
        doc.text(`IVA (13%): ${money(vat)}`, 14, summaryY + 7);
        doc.setFont(undefined, 'bold');
        doc.text(`Total con IVA: ${money(totalWithVat)}`, 14, summaryY + 14);
        doc.setFont(undefined, 'normal');
      }
      drawReportFooter(doc, `Generado automáticamente por ${branding?.systemName || 'el sistema'} · Pedidos`);
      doc.save(`${isIceCream ? 'pedido_helados' : 'pedido_productos'}_${exportSuffix}.pdf`);
      setPdfDialogOpen(false);
    } catch (exportError) {
      setError('No se pudo generar el PDF del pedido.');
    } finally {
      setPdfBusy(false);
    }
  };

  if (loading) return <p className="p-8 text-center">Cargando pedidos...</p>;

  return (
    <main className="mx-auto max-w-7xl p-4 md:p-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-base-300 pb-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-primary">Pedidos · reposición</p>
          <h1 className="mt-1 text-3xl font-semibold">{title}</h1>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-outline btn-error" onClick={openPdfDialog}><PdfIcon className="h-5 w-5" />PDF</button>
          <button className="btn btn-outline btn-success" onClick={exportExcel}><ExcelIcon className="h-5 w-5" />Excel</button>
          {canSaveCurrentOrder && (
            <button className="btn btn-primary" onClick={saveOrder} disabled={saving} aria-busy={saving}>
              {saving && <ButtonSpinner />}
              {saving ? 'Guardando...' : currentOrderId ? 'Guardar cambios' : 'Guardar reporte'}
            </button>
          )}
        </div>
      </header>

      {error && <div className="alert alert-error mb-4" role="alert">{error}</div>}
      {notice && <div className="alert alert-success mb-4" role="status">{notice}</div>}

      <section className="mb-6 grid grid-cols-1 gap-4 border-b border-base-300 pb-6 sm:grid-cols-2 lg:grid-cols-6">
        <div className="form-control min-w-0 lg:col-span-2">
          <span className="label-text mb-1">Sucursal del pedido</span>
          <p className="flex min-h-12 items-center rounded border border-base-300 px-3">
            {availableBranches.find((branch) => String(branch.id) === String(branchId))?.name || activeBranch?.name || 'Selecciona una sucursal arriba'}
          </p>
          {branchId && activeBranchId && String(branchId) !== String(activeBranchId) && (
            <span className="mt-1 text-xs text-warning">Este borrador conserva la sucursal donde se inició.</span>
          )}
        </div>
        <label className="form-control min-w-0 lg:col-span-2">
          <span className="label-text mb-1">Nombre del pedido</span>
          <input className="input input-bordered w-full" disabled={!canEditCurrentOrder} value={orderTitle} placeholder={title} onChange={(event) => setOrderTitle(event.target.value)} />
        </label>
        <label className="form-control min-w-0 lg:col-span-2">
          <span className="label-text mb-1">Código del pedido</span>
          <input className="input input-bordered w-full" disabled={!canEditCurrentOrder} value={orderCode} maxLength={100} placeholder="Ej. PED-001" onChange={(event) => setOrderCode(event.target.value)} />
        </label>
        <div className="min-w-0 rounded-lg border border-base-300 bg-base-200/40 p-3 sm:col-span-2 lg:col-span-6">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">Vincular con {linkedTypeTitle}</p>
            {linkedOrderId && (
              <span className="badge badge-outline badge-primary">Vínculo configurado</span>
            )}
          </div>
          <p className="text-xs text-base-content/65">
            Selecciona un pedido existente de la misma sucursal; los pedidos vinculados se combinarán en los reportes.
          </p>
          <label className="form-control mt-3 min-w-0">
            <span className="label-text mb-1">Pedido de {linkedTypeName} a vincular (código - nombre)</span>
            <select
              className="select select-bordered w-full"
              disabled={!canEditCurrentOrder}
              value={linkedOrderId}
              onChange={(event) => setLinkedOrderId(event.target.value)}
            >
              <option value="">Sin vínculo</option>
              {linkSelectOptions.map((option) => {
                const unavailable = option.linkedOrderId != null
                  && String(option.linkedOrderId) !== String(currentOrderId);
                return (
                  <option key={option.id} value={String(option.id)} disabled={unavailable}>
                    {formatLinkOption(option)}{unavailable ? ' (vinculado)' : ''}
                  </option>
                );
              })}
            </select>
          </label>
          {branchId && canLoadCandidates && linkSelectOptions.length === 0 && (
            <p className="mt-2 text-xs text-base-content/60">No hay pedidos de {linkedTypeName} guardados en esta sucursal.</p>
          )}
        </div>
        <label className="label cursor-pointer justify-start gap-3 sm:col-span-2 lg:col-span-6">
          <input type="checkbox" className="toggle toggle-primary" disabled={!canEditCurrentOrder} checked={includePrices} onChange={(event) => setIncludePrices(event.target.checked)} />
          <span className="label-text">Incluir precios en el reporte</span>
        </label>
      </section>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Artículos disponibles</h2>
            <span className="text-sm text-base-content/60">Haz clic en los encabezados para ordenar</span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-base-300 bg-base-100">
            <table className="table table-zebra">
              <thead>
                <tr>
                  <SortableTh label="Artículo" sortKey="name" sort={candidateSort} onSort={(key) => toggleSort(setCandidateSort, key)} />
                  <SortableTh label="Existencia" sortKey="currentStock" sort={candidateSort} onSort={(key) => toggleSort(setCandidateSort, key)} />
                  <SortableTh label="Precio compra" sortKey="unitPrice" sort={candidateSort} onSort={(key) => toggleSort(setCandidateSort, key)} />
                  <th />
                </tr>
              </thead>
              <tbody>
                {sortedCandidates.map((candidate) => {
                  const selected = selectedItems.some((item) => item.itemId === candidate.id);
                  return <tr key={candidate.id}>
                    <td>{candidate.name}</td>
                    <td>{Number(candidate.currentStock).toFixed(isIceCream ? 2 : 0)} {candidate.unit}</td>
                    <td>{candidate.unitPrice == null ? '—' : money(candidate.unitPrice)}</td>
                    <td><button className="btn btn-sm" disabled={!branchId || selected || !canEditCurrentOrder} onClick={() => addItem(candidate)}>{selected ? 'Agregado' : 'Agregar'}</button></td>
                  </tr>;
                })}
                {branchId && sortedCandidates.length === 0 && <tr><td colSpan="4" className="py-8 text-center text-base-content/60">No hay artículos para mostrar.</td></tr>}
                {!branchId && <tr><td colSpan="4" className="py-8 text-center text-base-content/60">Selecciona una sucursal para consultar existencias.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Detalle del pedido</h2>
            {currentOrderId && <button className="btn btn-ghost btn-sm" onClick={startNewOrder}>Nuevo reporte</button>}
          </div>
          <div className="overflow-x-auto rounded-xl border border-base-300 bg-base-100">
            <table className="table">
              <thead>
                <tr>
                  <SortableTh label="Artículo" sortKey="name" sort={detailSort} onSort={(key) => toggleSort(setDetailSort, key)} />
                  <SortableTh label="Existencia" sortKey="currentStock" sort={detailSort} onSort={(key) => toggleSort(setDetailSort, key)} />
                  <SortableTh label="Cantidad" sortKey="quantity" sort={detailSort} onSort={(key) => toggleSort(setDetailSort, key)} />
                  <th>Unidad de medida</th>
                  {includePrices && <>
                    <SortableTh label="Precio unit." sortKey="unitPrice" sort={detailSort} onSort={(key) => toggleSort(setDetailSort, key)} />
                    <SortableTh label="Subtotal" sortKey="subtotal" sort={detailSort} onSort={(key) => toggleSort(setDetailSort, key)} />
                  </>}
                  <th />
                </tr>
              </thead>
              <tbody>
                {sortedSelectedItems.map((item) => <tr key={item.itemId}>
                  <td>{item.name}</td>
                  <td>{Number(item.currentStock).toFixed(isIceCream ? 2 : 0)}</td>
                  <td>
                    <input aria-label={`Cantidad ${item.name}`} type="number" min="0.5" step="0.5" disabled={!canEditCurrentOrder} className="input input-bordered input-sm w-24" value={item.quantity} onChange={(event) => updateLine(item.itemId, 'quantity', event.target.value)} />
                    {String(item.quantity) !== '' && Number(item.quantity) % 1 !== 0 && (
                      <span className="mt-1 block text-xs text-base-content/60">{formatQuantity(item.quantity)}</span>
                    )}
                  </td>
                  <td>{formatUnitOfMeasure(item.unit, isIceCream ? 'cilindro' : 'unidad')}</td>
                  {includePrices && <>
                    <td><input aria-label={`Precio ${item.name}`} type="number" min="0" step="0.01" disabled={!canEditCurrentOrder} className="input input-bordered input-sm w-28" value={item.unitPrice} onChange={(event) => updateLine(item.itemId, 'unitPrice', event.target.value)} /></td>
                    <td className="whitespace-nowrap">{money(Number(item.unitPrice || 0) * Number(item.quantity || 0))}</td>
                  </>}
                  <td><button className="btn btn-ghost btn-sm text-error" title="Quitar del pedido" disabled={!canEditCurrentOrder} onClick={() => removeLine(item.itemId)}><DeleteIcon className="h-4 w-4" /></button></td>
                </tr>)}
                {selectedItems.length === 0 && <tr><td colSpan={includePrices ? 7 : 5} className="py-8 text-center text-base-content/60">Aún no agregas artículos.</td></tr>}
              </tbody>
            </table>
          </div>
          {includePrices && (
            <dl className="mt-4 ml-auto grid w-full max-w-sm grid-cols-2 gap-y-2 border-t border-base-300 pt-3 text-right">
              <dt className="text-base-content/70">Subtotal</dt><dd>{money(total)}</dd>
              <dt className="text-base-content/70">IVA (13%)</dt><dd>{money(vat)}</dd>
              <dt className="font-semibold">Total con IVA</dt><dd className="font-semibold">{money(totalWithVat)}</dd>
            </dl>
          )}
        </section>
      </div>

      {canViewOrders && <section className="mt-10 border-t border-base-300 pt-5">
        <h2 className="mb-3 text-lg font-semibold">Reportes guardados</h2>
        {sortedSavedOrders.length ? <div className="overflow-x-auto rounded-xl border border-base-300 bg-base-100">
          <table className="table table-zebra">
            <thead>
              <tr>
                <SortableTh label="Reporte" sortKey="title" sort={savedSort} onSort={(key) => toggleSort(setSavedSort, key)} />
                <SortableTh label="Código" sortKey="code" sort={savedSort} onSort={(key) => toggleSort(setSavedSort, key)} />
                <SortableTh label="Sucursal" sortKey="branchName" sort={savedSort} onSort={(key) => toggleSort(setSavedSort, key)} />
                <SortableTh label="Actualizado" sortKey="updatedAt" sort={savedSort} onSort={(key) => toggleSort(setSavedSort, key)} />
                <SortableTh label="Líneas" sortKey="lines" sort={savedSort} onSort={(key) => toggleSort(setSavedSort, key)} />
                <SortableTh label="Precios" sortKey="includePrices" sort={savedSort} onSort={(key) => toggleSort(setSavedSort, key)} />
                <SortableTh label="Vínculo" sortKey="link" sort={savedSort} onSort={(key) => toggleSort(setSavedSort, key)} />
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>{sortedSavedOrders.map((order) => <tr key={order.id}>
              <td>{order.title}</td><td>{order.code || '—'}</td><td>{order.branchName}</td><td>{dateLabel(order.updatedAt)}</td>
              <td>{order.items.length}</td><td>{order.includePrices ? 'Incluidos' : 'Ocultos'}</td>
              <td className="min-w-[200px]">
                {order.linkedOrderId ? (
                  <div className="space-y-1 py-1 text-left">
                    <span className="inline-block rounded-md bg-base-200 px-2 py-0.5 text-xs font-medium text-base-content/75">
                      {order.linkedOrderType === 'PRODUCT' ? 'Productos' : 'Helados'}
                    </span>
                    <p className="break-words text-sm leading-5">
                      {order.linkedOrderTitle}
                      {order.linkedOrderCode && (
                        <span className="block text-xs leading-4 text-base-content/60">
                          Código: {order.linkedOrderCode}
                        </span>
                      )}
                    </p>
                  </div>
                ) : '—'}
              </td>
              <td className="whitespace-nowrap">
                <AuditLogButton targetType={`PurchaseOrderController:api-purchase-orders-${type}`} targetId={order.id} targetLabel={order.title} />
                <button className="btn btn-sm btn-outline" title="Consultar o editar reporte" aria-label="Consultar o editar reporte" onClick={() => editSavedOrder(order)}><EditIcon className="h-4 w-4" /></button>
              </td>
            </tr>)}</tbody>
          </table>
        </div> : <p className="text-sm text-base-content/60">Todavía no hay reportes guardados.</p>}
      </section>}

      <PdfExportDialog
        open={pdfDialogOpen}
        title={orderTitle.trim() || title}
        description="Desmarca las columnas que no quieres que se muestren en el PDF del pedido."
        groups={[{ columns: orderPdfColumns }]}
        selected={pdfColumns}
        onChange={setPdfColumns}
        footerToggle={includePrices ? {
          label: 'Incluir pie de tabla (subtotal, IVA y total)',
          checked: pdfIncludeFooter,
          onChange: setPdfIncludeFooter
        } : null}
        onCancel={() => { if (!pdfBusy) setPdfDialogOpen(false); }}
        onConfirm={exportPdf}
        busy={pdfBusy}
      />
    </main>
  );
}
