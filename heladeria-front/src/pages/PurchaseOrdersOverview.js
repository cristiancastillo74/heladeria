import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { PdfIcon } from '../assets/icons';
import { API_URL } from '../config/api';
import { getUserBranches } from '../services/userService';

const VAT_RATE = 0.13;
const money = (value) => `$${Number(value || 0).toFixed(2)}`;
const dateTime = (value) => value ? new Date(value).toLocaleString('es-SV') : '—';
const typeLabels = { PRODUCT: 'Productos', ICE_CREAM: 'Helados' };
const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

const getOrderTotals = (order) => {
  if (!order.includePrices) return null;
  const subtotal = (order.items || []).reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.quantity || 0),
    0
  );
  const vat = roundMoney(subtotal * VAT_RATE);
  return { subtotal, vat, total: subtotal + vat };
};

export default function PurchaseOrdersOverview() {
  const [branches, setBranches] = useState([]);
  const [orders, setOrders] = useState([]);
  const [branchId, setBranchId] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [selectedOrderKeys, setSelectedOrderKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [branchList, productOrders, iceCreamOrders] = await Promise.all([
          getUserBranches(),
          axios.get(`${API_URL}/api/purchase-orders/PRODUCT`),
          axios.get(`${API_URL}/api/purchase-orders/ICE_CREAM`)
        ]);
        setBranches(branchList);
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

  const filteredOrders = useMemo(() => orders.filter((order) => {
    const matchesBranch = !branchId || String(order.branchId) === branchId;
    const matchesType = typeFilter === 'ALL' || order.type === typeFilter;
    return matchesBranch && matchesType;
  }), [orders, branchId, typeFilter]);

  const pricedOrdersTotals = filteredOrders.reduce((totals, order) => {
    const orderTotals = getOrderTotals(order);
    if (!orderTotals) return totals;
    return {
      subtotal: totals.subtotal + orderTotals.subtotal,
      vat: totals.vat + orderTotals.vat,
      total: totals.total + orderTotals.total
    };
  }, { subtotal: 0, vat: 0, total: 0 });

  const selectedOrders = orders.filter((order) =>
    selectedOrderKeys.includes(`${order.type}-${order.id}`)
  );
  const combinedSubtotal = selectedOrders.reduce((sum, order) =>
    sum + getOrderTotals(order).subtotal, 0);
  const combinedVat = roundMoney(combinedSubtotal * VAT_RATE);
  const combinedTotal = combinedSubtotal + combinedVat;

  const toggleOrderSelection = (order) => {
    const key = `${order.type}-${order.id}`;
    setSelectedOrderKeys((current) => current.includes(key)
      ? current.filter((selectedKey) => selectedKey !== key)
      : [...current, key]);
  };

  const exportCombinedPdf = () => {
    if (selectedOrders.length === 0) return;

    const doc = new jsPDF('p', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    const generatedAt = new Date();

    doc.setFontSize(18);
    doc.text('Pedidos combinados', 14, 18);
    doc.setFontSize(10);
    doc.text(`Generado: ${generatedAt.toLocaleString('es-SV')}`, 14, 25);
    doc.text(`Pedidos incluidos: ${selectedOrders.length}`, 14, 31);

    const body = selectedOrders.flatMap((order) => order.items.map((item) => [
      typeLabels[order.type],
      `${order.title} (#${order.id})`,
      order.branchName,
      item.name,
      `${Number(item.currentStock).toFixed(order.type === 'ICE_CREAM' ? 2 : 0)} ${item.unit}`,
      String(Number(item.quantity)),
      money(item.unitPrice),
      money(Number(item.unitPrice || 0) * Number(item.quantity || 0))
    ]));

    doc.autoTable({
      startY: 37,
      head: [['Tipo', 'Pedido', 'Sucursal', 'Artículo', 'Existencia', 'Cantidad', 'Precio unitario', 'Subtotal']],
      body,
      styles: { fontSize: 7, cellPadding: 2 },
      headStyles: { fillColor: [29, 106, 91] },
      margin: { left: 10, right: 10 }
    });

    let summaryY = doc.lastAutoTable.finalY + 10;
    if (summaryY + 20 > doc.internal.pageSize.getHeight() - 10) {
      doc.addPage();
      summaryY = 20;
    }
    doc.setFontSize(10);
    doc.text(`Subtotal combinado: ${money(combinedSubtotal)}`, pageWidth - 14, summaryY, { align: 'right' });
    doc.text(`IVA (13%): ${money(combinedVat)}`, pageWidth - 14, summaryY + 7, { align: 'right' });
    doc.setFont(undefined, 'bold');
    doc.text(`Total combinado: ${money(combinedTotal)}`, pageWidth - 14, summaryY + 14, { align: 'right' });
    doc.setFont(undefined, 'normal');

    doc.save(`pedidos_combinados_${generatedAt.toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <main className="mx-auto min-w-0 max-w-7xl p-4 md:p-8">
      <header className="mb-6 border-b border-base-300 pb-4">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Reportería · consulta</p>
        <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">Pedidos de productos y helados</h1>
      </header>

      {error && <div className="alert alert-error mb-4" role="alert">{error}</div>}

      <section className="mb-5 grid grid-cols-1 gap-3 border-b border-base-300 pb-5 sm:grid-cols-2">
        <label className="form-control min-w-0">
          <span className="label-text mb-1">Sucursal</span>
          <select className="select select-bordered w-full" value={branchId} onChange={(event) => setBranchId(event.target.value)}>
            <option value="">Todas las sucursales</option>
            {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
        </label>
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
              <button className="btn btn-outline btn-primary btn-sm" onClick={exportCombinedPdf}>
                <PdfIcon className="h-4 w-4" />
                PDF combinado
              </button>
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
        <div className="overflow-x-auto rounded-md border border-base-300">
          <table className="table table-zebra min-w-[800px]">
            <thead><tr><th>Seleccionar</th><th>Tipo</th><th>Pedido</th><th>Sucursal</th><th>Creado</th><th>Actualizado</th><th>Artículos</th><th>Total</th><th /></tr></thead>
            <tbody>
              {filteredOrders.map((order) => {
                const totals = getOrderTotals(order);
                return (
                  <tr key={`${order.type}-${order.id}`}>
                    <td>
                      <input
                        type="checkbox"
                        className="checkbox checkbox-primary checkbox-sm"
                        aria-label={`Seleccionar ${order.title}`}
                        checked={selectedOrderKeys.includes(`${order.type}-${order.id}`)}
                        disabled={!order.includePrices}
                        title={order.includePrices ? 'Agregar al total combinado' : 'Este pedido se guardó sin precios'}
                        onChange={() => toggleOrderSelection(order)}
                      />
                    </td>
                    <td>{typeLabels[order.type]}</td>
                    <td className="font-medium">{order.title}</td>
                    <td>{order.branchName}</td>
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
            <p className="mb-4 text-sm text-base-content/65">Creado por {selectedOrder.createdBy} · {dateTime(selectedOrder.createdAt)}</p>
            <div className="overflow-x-auto rounded border border-base-300">
              <table className="table table-zebra min-w-[520px]">
                <thead><tr><th>Artículo</th><th>Existencia</th><th>Cantidad a pedir</th>{selectedOrder.includePrices && <><th>Precio unitario</th><th>Subtotal</th></>}</tr></thead>
                <tbody>
                  {selectedOrder.items.map((item) => (
                    <tr key={`${item.itemId}-${item.name}`}>
                      <td>{item.name}</td>
                      <td>{Number(item.currentStock).toFixed(selectedOrder.type === 'ICE_CREAM' ? 2 : 0)} {item.unit}</td>
                      <td>{Number(item.quantity)}</td>
                      {selectedOrder.includePrices && <>
                        <td>{money(item.unitPrice)}</td>
                        <td>{money(Number(item.unitPrice || 0) * Number(item.quantity || 0))}</td>
                      </>}
                    </tr>
                  ))}
                </tbody>
              </table>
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
    </main>
  );
}
