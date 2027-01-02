import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { PdfIcon } from '../assets/icons';
import PdfExportDialog from '../component/PdfExportDialog';
import ButtonSpinner from '../component/ButtonSpinner';
import { showAlert } from '../component/DialogHost';
import useSubmitLock from '../utils/useSubmitLock';
import { API_URL } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import { useLoading, useLoadingEffect } from '../context/LoadingContext';
import { drawPdfSections, drawReportFooter, drawReportHeader } from '../utils/pdfReport';
import { formatQuantity, formatUnitOfMeasure } from '../utils/reportFormatters';
import {
  groupOrderReportSections,
  splitOrderItem
} from '../utils/orderReportSections';

const PDF_COLUMNS = [
  { key: 'type', label: 'Tipo', value: (row) => row.type },
  { key: 'order', label: 'Pedido', value: (row) => row.order },
  { key: 'code', label: 'Código', value: (row) => row.code },
  { key: 'link', label: 'Vínculo', value: (row) => row.link },
  { key: 'branch', label: 'Sucursal', value: (row) => row.branch },
  { key: 'item', label: 'Artículo', value: (row) => row.item },
  { key: 'stock', label: 'Existencia', value: (row) => row.stock },
  { key: 'quantity', label: 'Cantidad', value: (row) => row.quantity },
  { key: 'unit', label: 'Unidad de medida', value: (row) => row.unit },
  { key: 'unitPrice', label: 'Precio unitario', value: (row) => row.unitPrice },
  { key: 'subtotal', label: 'Subtotal', value: (row) => row.subtotal }
];
const DEFAULT_PDF_COLUMNS = PDF_COLUMNS.map((column) => column.key);

const VAT_RATE = 0.13;
const money = (value) => `$${Number(value || 0).toFixed(2)}`;
const dateTime = (value) => value ? new Date(value).toLocaleString('es-SV') : '—';
const formatStock = (value, orderType) => (
  orderType === 'ICE_CREAM'
    ? Number(value || 0).toFixed(2)
    : String(Math.round(Number(value || 0)))
);
const typeLabels = { PRODUCT: 'Productos', ICE_CREAM: 'Helados' };
const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const orderKey = (order) => `${order.type}-${order.id}`;

const getOrderTotals = (order) => {
  if (!order.includePrices) return null;
  const subtotal = (order.items || []).reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.quantity || 0),
    0
  );
  const vat = roundMoney(subtotal * VAT_RATE);
  return { subtotal, vat, total: subtotal + vat };
};

const combineTotals = (list) => {
  if (!list.length || list.some((order) => !order.includePrices)) return null;
  const subtotal = list.reduce((sum, order) => sum + getOrderTotals(order).subtotal, 0);
  const vat = roundMoney(subtotal * VAT_RATE);
  return { subtotal, vat, total: subtotal + vat };
};

const linkedOrderLabel = (order) => {
  if (!order.linkedOrderId) return '';
  const linkedType = typeLabels[order.linkedOrderType] || 'Pedido';
  const code = order.linkedOrderCode ? ` (${order.linkedOrderCode})` : '';
  return `${linkedType}: ${order.linkedOrderTitle || 'Sin título'}${code}`;
};

export default function PurchaseOrdersOverview() {
  const { activeBranchId, activeBranch, hasPermission } = useAuth();
  const { branding } = useBranding();
  const { runWithLoading } = useLoading();
  const [orders, setOrders] = useState([]);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [selectedPairKey, setSelectedPairKey] = useState(null);
  const [selectedOrderKeys, setSelectedOrderKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [inventoryBusyKey, setInventoryBusyKey] = useState('');
  const [inventoryActionLocked, runLockedInventoryApply] = useSubmitLock();
  const [pdfDialogOpen, setPdfDialogOpen] = useState(false);
  const [pdfRequest, setPdfRequest] = useState(null);
  const [pdfColumns, setPdfColumns] = useState(DEFAULT_PDF_COLUMNS);
  const [pdfIncludeFooter, setPdfIncludeFooter] = useState(true);
  const [pdfBusy, setPdfBusy] = useState(false);
  useLoadingEffect(loading, 'Cargando pedidos...');

  const loadOrders = useCallback(async () => {
    const [productOrders, iceCreamOrders] = await Promise.all([
      axios.get(`${API_URL}/api/purchase-orders/PRODUCT`),
      axios.get(`${API_URL}/api/purchase-orders/ICE_CREAM`)
    ]);
    const nextOrders = [
      ...productOrders.data.map((order) => ({ ...order, type: 'PRODUCT' })),
      ...iceCreamOrders.data.map((order) => ({ ...order, type: 'ICE_CREAM' }))
    ].sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
    setOrders(nextOrders);
    return nextOrders;
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        await loadOrders();
      } catch (requestError) {
        setError(requestError.response?.data?.message || 'No se pudieron cargar los pedidos guardados.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [loadOrders]);

  useEffect(() => {
    setSelectedOrderKeys([]);
    setSelectedPairKey(null);
  }, [activeBranchId]);

  const branchOrders = useMemo(() => orders.filter((order) =>
    !activeBranchId || String(order.branchId) === String(activeBranchId)
  ), [orders, activeBranchId]);

  const linkedPairs = useMemo(() => {
    const seen = new Set();
    const pairs = [];
    for (const order of branchOrders) {
      if (!order.linkedOrderId) continue;
      const counterpart = branchOrders.find((candidate) =>
        candidate.id === order.linkedOrderId && candidate.type === order.linkedOrderType
      );
      if (!counterpart) continue;
      const ids = [order.id, counterpart.id].sort((a, b) => a - b);
      const key = `${ids[0]}-${ids[1]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const pairOrders = order.type === 'PRODUCT' ? [order, counterpart] : [counterpart, order];
      pairs.push({ key, orders: pairOrders, totals: combineTotals(pairOrders) });
    }
    return pairs;
  }, [branchOrders]);

  const filteredPairs = useMemo(() => linkedPairs.filter((pair) =>
    typeFilter === 'ALL' || pair.orders.some((order) => order.type === typeFilter)
  ), [linkedPairs, typeFilter]);

  const filteredOrders = useMemo(
    () => filteredPairs.flatMap((pair) => pair.orders),
    [filteredPairs]
  );

  const selectedPair = useMemo(
    () => linkedPairs.find((pair) => pair.key === selectedPairKey) || null,
    [linkedPairs, selectedPairKey]
  );

  const pricedOrdersTotals = filteredOrders.reduce((totals, order) => {
    const orderTotals = getOrderTotals(order);
    if (!orderTotals) return totals;
    return {
      subtotal: totals.subtotal + orderTotals.subtotal,
      vat: totals.vat + orderTotals.vat,
      total: totals.total + orderTotals.total
    };
  }, { subtotal: 0, vat: 0, total: 0 });

  const selectedOrders = branchOrders.filter((order) =>
    selectedOrderKeys.includes(orderKey(order))
  );
  const combinedTotals = combineTotals(selectedOrders);
  const combinedSubtotal = combinedTotals?.subtotal || 0;
  const combinedVat = combinedTotals?.vat || 0;
  const combinedTotal = combinedTotals?.total || 0;

  const togglePairSelection = (pair) => {
    const keysToToggle = pair.orders.map(orderKey);
    const allSelected = keysToToggle.every((key) => selectedOrderKeys.includes(key));
    setSelectedOrderKeys((current) => {
      if (allSelected) {
        return current.filter((selectedKey) => !keysToToggle.includes(selectedKey));
      }
      return [...new Set([...current, ...keysToToggle])];
    });
  };

  const exportOrdersPdf = async (ordersToExport, heading, filePrefix, includeFooter = true) => {
    const exportable = ordersToExport.filter((order) => order.includePrices);
    if (exportable.length === 0) return;

    const doc = new jsPDF('l', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    const generatedAt = new Date();
    const headerStartY = await drawReportHeader(doc, {
      branding,
      title: heading,
      subtitleLines: [
        `Sucursal: ${activeBranch?.name || 'Todas'}`,
        `Generado: ${generatedAt.toLocaleString('es-SV')}`,
        `Pedidos incluidos: ${exportable.length}`
      ],
      margin: 10
    });

    const rows = exportable.flatMap((order) => order.items.flatMap((item) => (
      splitOrderItem(item, order.type).map((splitItem) => ({
        section: splitItem.section,
        type: typeLabels[order.type],
        order: `${order.title} (#${order.id})`,
        code: order.code || '—',
        link: order.linkedOrderId ? linkedOrderLabel(order) : '—',
        branch: order.branchName,
        item: splitItem.name,
        stock: Number(splitItem.currentStock || 0).toFixed(order.type === 'ICE_CREAM' ? 2 : 0),
        quantity: formatQuantity(splitItem.quantity),
        unit: formatUnitOfMeasure(splitItem.unit, order.type === 'ICE_CREAM' ? 'cilindro' : 'unidad'),
        unitPrice: money(splitItem.unitPrice),
        subtotal: money(Number(splitItem.unitPrice || 0) * Number(splitItem.quantity || 0))
      }))
    )));
    const sections = groupOrderReportSections(rows);
    const finalY = drawPdfSections(doc, {
      sections,
      columns: PDF_COLUMNS,
      selectedKeys: pdfColumns,
      startY: headerStartY,
      margin: 10,
      gap: 4,
      sectionTitleSize: 9.5,
      tableStyles: { fontSize: 6.5, cellPadding: 1.5 },
      headStyles: { fillColor: [29, 106, 91] }
    });

    if (includeFooter) {
      let summaryY = finalY + 10;
      const includedKeys = new Set(exportable.map(orderKey));
      const includedPairs = linkedPairs.filter((pair) =>
        pair.totals && pair.orders.every((order) => includedKeys.has(orderKey(order)))
      );
      const summaryHeight = 20 + (includedPairs.length ? includedPairs.length * 9 + 4 : 0);
      if (summaryY + summaryHeight > doc.internal.pageSize.getHeight() - 12) {
        doc.addPage();
        summaryY = 20;
      }

      if (includedPairs.length) {
        doc.setFontSize(9);
        for (const pair of includedPairs) {
          const names = pair.orders
            .map((order) => `${typeLabels[order.type]}: ${order.title}${order.code ? ` (${order.code})` : ''}`)
            .join(' + ');
          doc.text(`Pedidos vinculados — ${names}`, 14, summaryY);
          doc.text(
            `Subtotal ${money(pair.totals.subtotal)} · IVA (13%) ${money(pair.totals.vat)} · Total ${money(pair.totals.total)}`,
            14,
            summaryY + 4.5
          );
          summaryY += 9;
        }
        summaryY += 4;
      }

      const totals = combineTotals(exportable);
      doc.setFontSize(10);
      doc.text(`Subtotal combinado: ${money(totals?.subtotal)}`, pageWidth - 14, summaryY, { align: 'right' });
      doc.text(`IVA (13%): ${money(totals?.vat)}`, pageWidth - 14, summaryY + 7, { align: 'right' });
      doc.setFont(undefined, 'bold');
      doc.text(`Total combinado: ${money(totals?.total)}`, pageWidth - 14, summaryY + 14, { align: 'right' });
      doc.setFont(undefined, 'normal');
    }

    drawReportFooter(doc, `Generado automáticamente por ${branding?.systemName || 'el sistema'} · Pedidos`, 10);
    doc.save(filePrefix);
  };

  const openCombinedPdfDialog = () => {
    if (selectedOrders.length === 0) return;
    setPdfRequest({ type: 'combined' });
    setPdfDialogOpen(true);
  };

  const openLinkedPairPdfDialog = (pair) => {
    if (!pair.totals) return;
    setPdfRequest({ type: 'pair', pair });
    setPdfDialogOpen(true);
  };

  const confirmPdfExport = async () => {
    if (!pdfRequest) return;
    setPdfBusy(true);
    try {
      if (pdfRequest.type === 'combined') {
        const date = new Date().toISOString().slice(0, 10);
        await exportOrdersPdf(selectedOrders, 'Pedidos combinados', `pedidos_combinados_${date}.pdf`, pdfIncludeFooter);
      } else if (pdfRequest.pair) {
        const suffix = pdfRequest.pair.orders
          .map((order) => order.code || order.id)
          .join('_')
          .replace(/[^\w.-]+/g, '-');
        await exportOrdersPdf(
          pdfRequest.pair.orders,
          'Pedido de productos y helados vinculado',
          `pedido_vinculado_${suffix}.pdf`,
          pdfIncludeFooter
        );
      }
      setPdfDialogOpen(false);
      setPdfRequest(null);
    } catch (exportError) {
      setError('No se pudo generar el PDF de pedidos.');
    } finally {
      setPdfBusy(false);
    }
  };

  const canApplyInventoryFor = (order) => Boolean(order) && hasPermission(
    order.type === 'PRODUCT' ? 'product-inventory.update' : 'cylinder-inventory.update'
  );

  const applyOrderToInventory = (order, item = null) => runLockedInventoryApply(async () => {
    if (!order || order.inventoryApplied) return;
    if (item && item.inventoryApplied) return;
    if (!canApplyInventoryFor(order)) {
      await showAlert({
        title: 'Sin permiso',
        message: 'No tienes permiso para actualizar el inventario.',
        variant: 'warning'
      });
      return;
    }
    const pendingItems = item ? [item] : (order.items || []).filter((line) => !line.inventoryApplied);
    if (pendingItems.length === 0) return;
    const message = item
      ? `Se agregará(n) ${formatQuantity(item.quantity)} de "${item.name}" al inventario de ${order.branchName}. Existencia actual: ${formatStock(item.liveStock, order.type)} → resultante: ${formatStock(item.resultingStock, order.type)}. Esta acción no se puede repetir para este artículo.`
      : `Se agregarán las cantidades pendientes del pedido "${order.title}" al inventario de ${order.branchName}. Esta acción no se puede repetir por artículo.`;
    const confirmed = await showAlert({
      title: item ? 'Agregar artículo al inventario' : 'Agregar pedido al inventario',
      message,
      variant: 'warning',
      showReject: true,
      acceptLabel: item ? 'Agregar artículo' : 'Agregar al inventario',
      rejectLabel: 'Cancelar'
    });
    if (!confirmed) return;
    const key = orderKey(order);
    setInventoryBusyKey(key);
    setError('');
    try {
      const payload = item?.lineId ? { itemIds: [item.lineId] } : {};
      const response = await runWithLoading(
        'Actualizando inventario...',
        () => axios.post(
          `${API_URL}/api/purchase-orders/${order.type}/${order.id}/inventory`,
          payload
        )
      );
      const updatedOrder = { ...response.data, type: order.type };
      setOrders((current) => current.map((orderItem) =>
        orderKey(orderItem) === key ? { ...orderItem, ...updatedOrder, type: orderItem.type } : orderItem
      ));
      await showAlert({
        title: 'Inventario actualizado',
        message: item
          ? `El artículo "${item.name}" se agregó al inventario correctamente.`
          : `Las cantidades pendientes del pedido "${order.title}" se agregaron al inventario correctamente.`,
        variant: 'success'
      });
    } catch (requestError) {
      const message = requestError.response?.data?.message
        || 'No se pudo agregar el pedido al inventario.';
      if (requestError.response?.status === 409) {
        try {
          await loadOrders();
        } catch (reloadError) {
          // mantener los datos actuales si falla la recarga
        }
      }
      await showAlert({
        title: 'No se pudo actualizar el inventario',
        message,
        variant: 'error'
      });
    } finally {
      setInventoryBusyKey('');
    }
  });

  return (
    <main className="mx-auto min-w-0 max-w-7xl p-4 md:p-8">
      <header className="mb-6 border-b border-base-300 pb-4">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Pedidos · consulta</p>
        <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">Pedidos vinculados de productos y helados</h1>
      </header>

      {error && <div className="alert alert-error mb-4" role="alert">{error}</div>}

      <section className="mb-5 grid grid-cols-1 gap-3 border-b border-base-300 pb-5 sm:grid-cols-2">
        <div className="form-control min-w-0">
          <span className="label-text mb-1">Sucursal de trabajo</span>
          <p className="flex min-h-12 items-center rounded border border-base-300 px-3">{activeBranch?.name || 'Selecciona una sucursal arriba'}</p>
        </div>
        <label className="form-control min-w-0">
          <span className="label-text mb-1">Tipo de pedido</span>
          <select className="select select-bordered w-full" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
            <option value="ALL">Todos los vinculados</option>
            <option value="PRODUCT">Vinculados con productos</option>
            <option value="ICE_CREAM">Vinculados con helados</option>
          </select>
        </label>
      </section>

      {!loading && filteredOrders.some((order) => order.includePrices) && (
        <dl className="mb-5 grid grid-cols-1 gap-3 border-b border-base-300 pb-5 sm:grid-cols-3">
          <div><dt className="text-sm text-base-content/65">Subtotal de pedidos vinculados con precios</dt><dd className="text-lg font-semibold">{money(pricedOrdersTotals.subtotal)}</dd></div>
          <div><dt className="text-sm text-base-content/65">IVA incluido (13%)</dt><dd className="text-lg font-semibold">{money(pricedOrdersTotals.vat)}</dd></div>
          <div><dt className="text-sm text-base-content/65">Total con IVA</dt><dd className="text-lg font-semibold text-primary">{money(pricedOrdersTotals.total)}</dd></div>
        </dl>
      )}

      {selectedOrders.length > 0 && (
        <section className="mb-5 border-b border-base-300 pb-5" aria-live="polite">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold">Total combinado</h2>
              <p className="text-sm text-base-content/65">
                {selectedOrders.length} pedido{selectedOrders.length === 1 ? '' : 's'} seleccionado{selectedOrders.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {combinedTotals && (
                <button className="btn btn-outline btn-primary btn-sm" onClick={openCombinedPdfDialog}>
                  <PdfIcon className="h-4 w-4" />
                  PDF combinado
                </button>
              )}
              <button className="btn btn-ghost btn-sm" onClick={() => setSelectedOrderKeys([])}>
                Limpiar selección
              </button>
            </div>
          </div>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div><dt className="text-sm text-base-content/65">Subtotal conjunto</dt><dd className="text-lg font-semibold">{money(combinedSubtotal)}</dd></div>
            <div><dt className="text-sm text-base-content/65">IVA (13%)</dt><dd className="text-lg font-semibold">{money(combinedVat)}</dd></div>
            <div><dt className="text-sm text-base-content/65">Total combinado</dt><dd className="text-lg font-semibold text-primary">{money(combinedTotal)}</dd></div>
          </dl>
        </section>
      )}

      {loading ? (
        <p className="py-10 text-center">Cargando pedidos...</p>
      ) : filteredPairs.length === 0 ? (
        <p className="py-10 text-center text-sm text-base-content/65">
          No hay pedidos vinculados para estos filtros.
        </p>
      ) : (
        <section className="mb-5">
          <h2 className="mb-3 font-semibold">Pedidos vinculados</h2>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {filteredPairs.map((pair) => {
              const pairSelected = pair.orders.every((order) =>
                selectedOrderKeys.includes(orderKey(order))
              );
              return (
                <article key={pair.key} className="min-w-0 rounded-xl border border-base-300 bg-base-100 p-4 shadow-sm">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-primary checkbox-sm mt-1 shrink-0"
                      aria-label={`Seleccionar pedido vinculado ${pair.orders.map((order) => order.title).join(' y ')}`}
                      checked={pairSelected}
                      disabled={!pair.totals}
                      title={pair.totals
                        ? 'Seleccionar ambos pedidos para el total y PDF combinado'
                        : 'Uno de los pedidos se guardó sin precios'}
                      onChange={() => togglePairSelection(pair)}
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      {pair.orders.map((order) => (
                        <div key={orderKey(order)} className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="badge badge-outline badge-sm">{typeLabels[order.type]}</span>
                          <span className="font-medium break-words">{order.title}</span>
                          <span className="text-base-content/65">· Código: {order.code || '—'}</span>
                          {order.inventoryApplied ? (
                            <span className="badge badge-success badge-outline badge-xs">Agregado</span>
                          ) : (order.items || []).some((item) => item.inventoryApplied) ? (
                            <span className="badge badge-warning badge-outline badge-xs">Parcial</span>
                          ) : (
                            <span className="badge badge-ghost badge-xs">Pendiente</span>
                          )}
                        </div>
                      ))}
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => setSelectedPairKey(pair.key)}
                        >
                          Ver detalle
                        </button>
                        {pair.totals && (
                          <button className="btn btn-outline btn-primary btn-sm" onClick={() => openLinkedPairPdfDialog(pair)}>
                            <PdfIcon className="h-4 w-4" />
                            PDF combinado
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  {pair.totals ? (
                    <dl className="mt-3 grid grid-cols-1 gap-2 border-t border-base-300 pt-3 text-sm sm:grid-cols-3">
                      <div><dt className="text-base-content/65">Subtotal</dt><dd className="font-semibold">{money(pair.totals.subtotal)}</dd></div>
                      <div><dt className="text-base-content/65">IVA (13%)</dt><dd className="font-semibold">{money(pair.totals.vat)}</dd></div>
                      <div><dt className="text-base-content/65">Total combinado</dt><dd className="font-semibold text-primary">{money(pair.totals.total)}</dd></div>
                    </dl>
                  ) : (
                    <p className="mt-3 border-t border-base-300 pt-3 text-xs text-base-content/65">
                      Uno de los pedidos vinculados se guardó sin precios; no se puede calcular el total combinado.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {selectedPair && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
          role="presentation"
          onClick={() => setSelectedPairKey(null)}
        >
          <section
            className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-xl bg-base-100 p-4 shadow-xl sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="purchase-order-pair-detail-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="mb-4 flex items-start justify-between gap-3 border-b border-base-300 pb-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-widest text-primary">Pedido vinculado · detalle</p>
                <h2 id="purchase-order-pair-detail-title" className="break-words text-xl font-semibold">
                  Pedido de productos y helados
                </h2>
                <p className="mt-1 text-sm text-base-content/65">
                  Sucursal: {selectedPair.orders[0]?.branchName || '—'}
                </p>
              </div>
              <button
                className="btn btn-ghost btn-sm shrink-0"
                aria-label="Cerrar detalle"
                onClick={() => setSelectedPairKey(null)}
              >
                ×
              </button>
            </header>

            <div className="space-y-6">
              {selectedPair.orders.map((order, index) => {
                const orderTotals = getOrderTotals(order);
                const pendingCount = (order.items || []).filter((item) => !item.inventoryApplied).length;
                const orderBusy = inventoryBusyKey === orderKey(order);
                return (
                  <section key={orderKey(order)} className="rounded-xl border border-base-300 p-4">
                    <header className="mb-3 border-b border-base-300 pb-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                        Sección {index + 1} de {selectedPair.orders.length} · {typeLabels[order.type]}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                        <h3 className="break-words text-lg font-semibold">{order.title}</h3>
                        {order.inventoryApplied ? (
                          <span className="badge badge-success badge-outline whitespace-nowrap">Pedido agregado</span>
                        ) : (order.items || []).some((item) => item.inventoryApplied) ? (
                          <span className="badge badge-warning badge-outline whitespace-nowrap">Parcial</span>
                        ) : (
                          <span className="badge badge-ghost whitespace-nowrap">Pendiente</span>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-base-content/65">
                        Código: {order.code || '—'} · Creado por {order.createdBy} · {dateTime(order.createdAt)}
                      </p>
                      {order.linkedOrderId && (
                        <p className="mt-1 text-sm">
                          <span className="text-base-content/65">Vinculado con:</span>{' '}
                          <span className="font-medium">{linkedOrderLabel(order)}</span>
                        </p>
                      )}
                    </header>

                    {order.inventoryApplied && (
                      <div className="alert alert-success mb-3 py-2 text-sm" role="status">
                        <span>
                          Este pedido ya fue agregado al inventario
                          {order.inventoryAppliedAt ? ` el ${dateTime(order.inventoryAppliedAt)}` : ''}
                          {order.inventoryAppliedBy ? ` por ${order.inventoryAppliedBy}` : ''}.
                        </span>
                      </div>
                    )}

                    <div className="overflow-x-auto rounded-xl border border-base-300 bg-base-100">
                      <table className="table table-zebra min-w-[860px]">
                        <thead>
                          <tr>
                            <th>Artículo</th>
                            <th>Existencia actual</th>
                            <th>Cantidad a agregar</th>
                            <th>Existencia resultante</th>
                            <th>Unidad de medida</th>
                            {order.includePrices && <><th>Precio unitario</th><th>Subtotal</th></>}
                            <th>Inventario</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(order.items || []).map((item) => (
                            <tr key={item.lineId || `${item.itemId}-${item.name}`}>
                              <td>{item.name}</td>
                              <td className="whitespace-nowrap">{formatStock(item.liveStock, order.type)}</td>
                              <td>{formatQuantity(item.quantity)}</td>
                              <td className="whitespace-nowrap font-medium">
                                {item.inventoryApplied
                                  ? formatStock(item.liveStock, order.type)
                                  : formatStock(item.resultingStock, order.type)}
                              </td>
                              <td>{formatUnitOfMeasure(item.unit, order.type === 'ICE_CREAM' ? 'cilindro' : 'unidad')}</td>
                              {order.includePrices && <>
                                <td>{money(item.unitPrice)}</td>
                                <td>{money(Number(item.unitPrice || 0) * Number(item.quantity || 0))}</td>
                              </>}
                              <td>
                                {item.inventoryApplied ? (
                                  <span className="badge badge-success badge-outline whitespace-nowrap">Agregado</span>
                                ) : (
                                  <button
                                    className="btn btn-xs btn-primary whitespace-nowrap"
                                    disabled={orderBusy || inventoryActionLocked || !canApplyInventoryFor(order)}
                                    title={canApplyInventoryFor(order)
                                      ? `Agregar ${item.name} al inventario`
                                      : 'No tienes permiso para actualizar el inventario'}
                                    onClick={() => applyOrderToInventory(order, item)}
                                  >
                                    {orderBusy && <ButtonSpinner />}
                                    {orderBusy ? 'Agregando...' : 'Agregar producto'}
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {orderTotals && (
                      <dl className="ml-auto mt-3 grid max-w-sm grid-cols-2 gap-y-2 text-right text-sm">
                        <dt className="text-base-content/65">Subtotal</dt><dd>{money(orderTotals.subtotal)}</dd>
                        <dt className="text-base-content/65">IVA (13%)</dt><dd>{money(orderTotals.vat)}</dd>
                        <dt className="font-semibold">Total con IVA</dt><dd className="font-semibold">{money(orderTotals.total)}</dd>
                      </dl>
                    )}

                    <footer className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-base-300 pt-3">
                      {order.inventoryApplied ? (
                        <button
                          className="btn btn-sm btn-outline btn-success"
                          disabled
                          title="Este pedido ya fue agregado al inventario"
                        >
                          Pedido agregado al inventario
                        </button>
                      ) : (
                        <button
                          className="btn btn-sm btn-primary"
                          disabled={orderBusy || inventoryActionLocked || !canApplyInventoryFor(order) || pendingCount === 0}
                          title={canApplyInventoryFor(order)
                            ? 'Agregar todas las líneas pendientes de este pedido al inventario'
                            : 'No tienes permiso para actualizar el inventario'}
                          onClick={() => applyOrderToInventory(order)}
                        >
                          {orderBusy && <ButtonSpinner />}
                          {orderBusy
                            ? 'Agregando...'
                            : pendingCount < (order.items || []).length
                              ? 'Agregar pendientes al inventario'
                              : 'Agregar todo al inventario'}
                        </button>
                      )}
                    </footer>
                  </section>
                );
              })}
            </div>

            <footer className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-base-300 pt-4">
              <div>
                {selectedPair.totals ? (
                  <dl className="grid grid-cols-3 gap-3 text-sm">
                    <div><dt className="text-base-content/65">Subtotal combinado</dt><dd className="font-semibold">{money(selectedPair.totals.subtotal)}</dd></div>
                    <div><dt className="text-base-content/65">IVA (13%)</dt><dd className="font-semibold">{money(selectedPair.totals.vat)}</dd></div>
                    <div><dt className="text-base-content/65">Total combinado</dt><dd className="font-semibold text-primary">{money(selectedPair.totals.total)}</dd></div>
                  </dl>
                ) : (
                  <p className="text-xs text-base-content/65">
                    Uno de los pedidos vinculados se guardó sin precios; no se puede calcular el total combinado.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedPair.totals && (
                  <button className="btn btn-outline btn-primary btn-sm" onClick={() => openLinkedPairPdfDialog(selectedPair)}>
                    <PdfIcon className="h-4 w-4" />
                    PDF combinado
                  </button>
                )}
                <button className="btn btn-sm btn-ghost" onClick={() => setSelectedPairKey(null)}>Cerrar</button>
              </div>
            </footer>
          </section>
        </div>
      )}

      <PdfExportDialog
        open={pdfDialogOpen}
        title={pdfRequest?.type === 'combined' ? 'Pedidos combinados' : 'Pedido vinculado'}
        description="Desmarca las columnas que no quieres que se muestren en el PDF de pedidos."
        groups={[{ columns: PDF_COLUMNS }]}
        selected={pdfColumns}
        onChange={setPdfColumns}
        footerToggle={{
          label: 'Incluir pie de tabla (totales y resumen de pedidos vinculados)',
          checked: pdfIncludeFooter,
          onChange: setPdfIncludeFooter
        }}
        onCancel={() => { if (!pdfBusy) { setPdfDialogOpen(false); setPdfRequest(null); } }}
        onConfirm={confirmPdfExport}
        busy={pdfBusy}
      />
    </main>
  );
}
