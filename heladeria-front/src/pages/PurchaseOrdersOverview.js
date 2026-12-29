import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { PdfIcon } from '../assets/icons';
import PdfExportDialog from '../component/PdfExportDialog';
import { API_URL } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import { drawPdfSections, drawReportFooter, drawReportHeader } from '../utils/pdfReport';
import { formatQuantity, formatUnitOfMeasure } from '../utils/reportFormatters';
import {
  buildOrderReportSections,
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
  const { activeBranchId, activeBranch } = useAuth();
  const { branding } = useBranding();
  const [orders, setOrders] = useState([]);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [selectedOrderKeys, setSelectedOrderKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pdfDialogOpen, setPdfDialogOpen] = useState(false);
  const [pdfRequest, setPdfRequest] = useState(null);
  const [pdfColumns, setPdfColumns] = useState(DEFAULT_PDF_COLUMNS);
  const [pdfIncludeFooter, setPdfIncludeFooter] = useState(true);
  const [pdfBusy, setPdfBusy] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [productOrders, iceCreamOrders] = await Promise.all([
          axios.get(`${API_URL}/api/purchase-orders/PRODUCT`),
          axios.get(`${API_URL}/api/purchase-orders/ICE_CREAM`)
        ]);
        setOrders([
          ...productOrders.data.map((order) => ({ ...order, type: 'PRODUCT' })),
          ...iceCreamOrders.data.map((order) => ({ ...order, type: 'ICE_CREAM' }))
        ].sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt)));
      } catch (requestError) {
        setError(requestError.response?.data?.message || 'No se pudieron cargar los pedidos guardados.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  useEffect(() => {
    setSelectedOrderKeys([]);
  }, [activeBranchId]);

  const branchOrders = useMemo(() => orders.filter((order) =>
    !activeBranchId || String(order.branchId) === String(activeBranchId)
  ), [orders, activeBranchId]);

  const filteredOrders = useMemo(() => branchOrders.filter((order) => {
    const matchesType = typeFilter === 'ALL' || order.type === typeFilter;
    return matchesType;
  }), [branchOrders, typeFilter]);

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

  const pricedOrdersTotals = filteredOrders.reduce((totals, order) => {
    const orderTotals = getOrderTotals(order);
    if (!orderTotals) return totals;
    return {
      subtotal: totals.subtotal + orderTotals.subtotal,
      vat: totals.vat + orderTotals.vat,
      total: totals.total + orderTotals.total
    };
  }, { subtotal: 0, vat: 0, total: 0 });

  const selectedOrderSections = useMemo(() => (
    selectedOrder
      ? buildOrderReportSections(selectedOrder.items, selectedOrder.type)
      : []
  ), [selectedOrder]);

  const selectedOrders = branchOrders.filter((order) =>
    selectedOrderKeys.includes(orderKey(order))
  );
  const combinedTotals = combineTotals(selectedOrders);
  const combinedSubtotal = combinedTotals?.subtotal || 0;
  const combinedVat = combinedTotals?.vat || 0;
  const combinedTotal = combinedTotals?.total || 0;

  const toggleOrderSelection = (order) => {
    const keysToToggle = [orderKey(order)];
    if (order.linkedOrderId) {
      const counterpart = branchOrders.find((candidate) =>
        candidate.id === order.linkedOrderId && candidate.type === order.linkedOrderType
      );
      if (counterpart && counterpart.includePrices) keysToToggle.push(orderKey(counterpart));
    }
    setSelectedOrderKeys((current) => {
      if (current.includes(orderKey(order))) {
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

  return (
    <main className="mx-auto min-w-0 max-w-7xl p-4 md:p-8">
      <header className="mb-6 border-b border-base-300 pb-4">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Pedidos · consulta</p>
        <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">Pedidos de productos y helados</h1>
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
            <option value="ALL">Todos</option>
            <option value="PRODUCT">Productos</option>
            <option value="ICE_CREAM">Helados</option>
          </select>
        </label>
      </section>

      {!loading && filteredOrders.some((order) => order.includePrices) && (
        <dl className="mb-5 grid grid-cols-1 gap-3 border-b border-base-300 pb-5 sm:grid-cols-3">
          <div><dt className="text-sm text-base-content/65">Subtotal de pedidos con precios</dt><dd className="text-lg font-semibold">{money(pricedOrdersTotals.subtotal)}</dd></div>
          <div><dt className="text-sm text-base-content/65">IVA incluido (13%)</dt><dd className="text-lg font-semibold">{money(pricedOrdersTotals.vat)}</dd></div>
          <div><dt className="text-sm text-base-content/65">Total con IVA</dt><dd className="text-lg font-semibold text-primary">{money(pricedOrdersTotals.total)}</dd></div>
        </dl>
      )}

      {linkedPairs.length > 0 && (
        <section className="mb-5 border-b border-base-300 pb-5">
          <h2 className="mb-3 font-semibold">Pedidos vinculados</h2>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {linkedPairs.map((pair) => (
              <article key={pair.key} className="min-w-0 rounded-lg border border-base-300 p-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    {pair.orders.map((order) => (
                      <p key={orderKey(order)} className="break-words text-sm">
                        <span className="badge badge-outline badge-sm mr-2">{typeLabels[order.type]}</span>
                        <span className="font-medium">{order.title}</span>
                        <span className="text-base-content/65"> · Código: {order.code || '—'}</span>
                      </p>
                    ))}
                  </div>
                  {pair.totals && (
                    <button className="btn btn-outline btn-primary btn-sm" onClick={() => openLinkedPairPdfDialog(pair)}>
                      <PdfIcon className="h-4 w-4" />
                      PDF combinado
                    </button>
                  )}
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
            ))}
          </div>
        </section>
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

      {loading ? <p className="py-10 text-center">Cargando pedidos...</p> : filteredOrders.length === 0 ? (
        <p className="py-10 text-center text-sm text-base-content/65">No hay pedidos guardados para estos filtros.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-base-300 bg-base-100">
          <table className="table table-zebra min-w-[980px]">
            <thead><tr><th>Seleccionar</th><th>Tipo</th><th>Pedido</th><th>Código</th><th>Sucursal</th><th>Vínculo</th><th>Creado</th><th>Actualizado</th><th>Artículos</th><th>Total</th><th /></tr></thead>
            <tbody>
              {filteredOrders.map((order) => {
                const totals = getOrderTotals(order);
                return (
                  <tr key={orderKey(order)}>
                    <td>
                      <input
                        type="checkbox"
                        className="checkbox checkbox-primary checkbox-sm"
                        aria-label={`Seleccionar ${order.title}`}
                        checked={selectedOrderKeys.includes(orderKey(order))}
                        disabled={!order.includePrices}
                        title={order.includePrices
                          ? (order.linkedOrderId ? 'Agregar al total combinado junto con su pedido vinculado' : 'Agregar al total combinado')
                          : 'Este pedido se guardó sin precios'}
                        onChange={() => toggleOrderSelection(order)}
                      />
                    </td>
                    <td>{typeLabels[order.type]}</td>
                    <td className="font-medium">{order.title}</td>
                    <td>{order.code || '—'}</td>
                    <td>{order.branchName}</td>
                    <td className="max-w-[220px]">
                      {order.linkedOrderId ? (
                        <span className="badge badge-outline whitespace-normal text-left text-xs">
                          {linkedOrderLabel(order)}
                        </span>
                      ) : '—'}
                    </td>
                    <td className="whitespace-nowrap">{dateTime(order.createdAt)}</td>
                    <td className="whitespace-nowrap">{dateTime(order.updatedAt)}</td>
                    <td>{order.items.length}</td>
                    <td className="whitespace-nowrap">{totals ? money(totals.total) : 'Sin precios'}</td>
                    <td><button className="btn btn-sm btn-outline" onClick={() => setSelectedOrder(order)}>Ver detalle</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selectedOrder && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="presentation" onClick={() => setSelectedOrder(null)}>
          <section className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-lg bg-base-100 p-4 shadow-xl sm:p-6" role="dialog" aria-modal="true" aria-labelledby="purchase-order-detail-title" onClick={(event) => event.stopPropagation()}>
            <header className="mb-4 flex items-start justify-between gap-3 border-b border-base-300 pb-3">
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-wide text-primary">{typeLabels[selectedOrder.type]} · {selectedOrder.branchName}</p>
                <h2 id="purchase-order-detail-title" className="break-words text-xl font-semibold">{selectedOrder.title}</h2>
              </div>
              <button className="btn btn-ghost btn-sm shrink-0" aria-label="Cerrar detalle" onClick={() => setSelectedOrder(null)}>×</button>
            </header>
            <p className="mb-2 text-sm text-base-content/65">Código: {selectedOrder.code || '—'} · Creado por {selectedOrder.createdBy} · {dateTime(selectedOrder.createdAt)}</p>
            {selectedOrder.linkedOrderId && (
              <p className="mb-4 text-sm">
                <span className="text-base-content/65">Vinculado con:</span>{' '}
                <span className="font-medium">{linkedOrderLabel(selectedOrder)}</span>
              </p>
            )}
            <div className="space-y-4">
              {selectedOrderSections.map((section) => (
                <section key={section.key}>
                  <h3 className="mb-2 text-base font-semibold text-primary">{section.title}</h3>
                  <div className="overflow-x-auto rounded-xl border border-base-300 bg-base-100">
                    <table className="table table-zebra min-w-[520px]">
                      <thead><tr><th>Artículo</th><th>Existencia</th><th>Cantidad a pedir</th><th>Unidad de medida</th>{selectedOrder.includePrices && <><th>Precio unitario</th><th>Subtotal</th></>}</tr></thead>
                      <tbody>
                        {section.rows.map((item, index) => (
                          <tr key={`${item.itemId}-${item.name}-${section.key}-${index}`}>
                            <td>{item.name}</td>
                            <td>{Number(item.currentStock).toFixed(selectedOrder.type === 'ICE_CREAM' ? 2 : 0)}</td>
                            <td>{formatQuantity(item.quantity)}</td>
                            <td>{formatUnitOfMeasure(item.unit, selectedOrder.type === 'ICE_CREAM' ? 'cilindro' : 'unidad')}</td>
                            {selectedOrder.includePrices && <>
                              <td>{money(item.unitPrice)}</td>
                              <td>{money(Number(item.unitPrice || 0) * Number(item.quantity || 0))}</td>
                            </>}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              ))}
            </div>
            {(() => {
              const totals = getOrderTotals(selectedOrder);
              return totals && (
                <dl className="ml-auto mt-4 grid max-w-sm grid-cols-2 gap-y-2 text-right">
                  <dt className="text-base-content/65">Subtotal</dt><dd>{money(totals.subtotal)}</dd>
                  <dt className="text-base-content/65">IVA (13%)</dt><dd>{money(totals.vat)}</dd>
                  <dt className="font-semibold">Total con IVA</dt><dd className="font-semibold">{money(totals.total)}</dd>
                </dl>
              );
            })()}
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
