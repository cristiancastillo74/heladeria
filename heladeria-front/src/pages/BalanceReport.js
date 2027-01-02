import React, { useEffect, useMemo, useState } from "react";
import Card from '../component/ui/Card';
import Button from '../component/ui/Button';
import Input from '../component/ui/Input';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell, Legend } from "recharts";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import { PdfIcon } from "../assets/icons";
import axios from "axios";
import BranchFilter from '../component/BranchFilter';
import { API_URL } from '../config/api';
import { showAlert } from "../component/DialogHost";
import { useBranding } from '../context/BrandingContext';
import { useLoadingEffect } from '../context/LoadingContext';
import { drawReportFooter, drawReportHeader } from '../utils/pdfReport';
import PaginatedTable from '../component/PaginatedTable';
import { matchesDate, matchesNumber, matchesOption, matchesText } from '../utils/tableFilters';
import { EXPENSE_CLASSIFICATIONS, expenseClassificationLabel } from '../utils/expenseClassifications';
import {
  PAYMENT_METHOD_OPTIONS,
  getPaymentMethodBadgeClass,
  getPaymentMethodLabel,
  getSalePaymentMethod
} from '../utils/paymentMethods';

const currency = (value) => `$${Number(value || 0).toFixed(2)}`;
const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('es-SV');
};

export default function BalanceReport() {
  const { branding } = useBranding();

  // Obtener fecha actual
  const today = new Date();
  // Primer día del mes actual
  const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

  const formatForInput = (date) => {
  const month = String(date.getMonth() + 1).padStart(2, "0"); // Mes 0-11
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
  };


  const [startDate, setStartDate] = useState(formatForInput(firstDayOfMonth));
  const [endDate, setEndDate] = useState(formatForInput(today));
  const [branchId, setBranchId] = useState('');
  const [includeFixedExpenses, setIncludeFixedExpenses] = useState(true);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('sales');
  const [salesFilters, setSalesFilters] = useState({ date: '', username: '', paymentMethod: '' });
  const [expenseFilters, setExpenseFilters] = useState({ descripcion: '', amount: '', typeExpense: '', classification: '' });
  useLoadingEffect(loading, 'Cargando balance...');

  const fetchReport = async () => {
    if (!startDate || !endDate) {
      showAlert({
        title: 'Fechas requeridas',
        message: 'Por favor selecciona ambas fechas.',
        variant: 'warning'
      });
      return;
    }

    setLoading(true);
    try {
      const response = await axios.get(`${API_URL}/api/reports/balance`, {
        params: {
          startDate,
          endDate,
          branchId: branchId || undefined,
          includeFixedExpenses
        }
      });
      setReport({
        ...response.data,
        sales: response.data.sales || [],
        expenses: response.data.expenses || [],
        includeFixedExpenses
      });
      setSalesFilters({ date: '', username: '', paymentMethod: '' });
      setExpenseFilters({ descripcion: '', amount: '', typeExpense: '', classification: '' });
    } catch (error) {
      console.error("Error al obtener el reporte:", error.response?.data || error.message);
      showAlert({
        title: error.response?.status === 403 ? 'Acceso denegado' : 'Error al obtener el reporte',
        message: error.response?.status === 403
          ? "No tienes permisos para consultar este reporte."
          : "Error al obtener el reporte. Verifica las fechas y la conexión con el servidor.",
        variant: 'error'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (branchId) fetchReport();
  }, [branchId]);

  // 🧾 Función para exportar a PDF sin romper estilos originales
  const exportToPDF = async () => {
  const reportElement = document.getElementById("report-content");
  if (!reportElement) return;

  const pdf = new jsPDF("p", "mm", "a4");
  const yPosition = await drawReportHeader(pdf, {
    branding,
    title: 'Reporte de Balance',
    subtitleLines: [
      `Desde: ${startDate}  Hasta: ${endDate}`,
      `Gastos fijos: ${report.includeFixedExpenses ? "Incluidos" : "Excluidos"}`
    ],
    margin: 15
  });

  try {
    // 1️⃣ Guardar los estilos originales
    const originalStyles = [];
    document.querySelectorAll("*").forEach(el => {
      const computed = getComputedStyle(el);
      ["color", "backgroundColor", "borderColor"].forEach(prop => {
        if (computed[prop].includes("oklch")) {
          originalStyles.push({ el, prop, value: el.style[prop] });
          el.style[prop] = prop.includes("background") ? "#ffffff" : "#000000";
        }
      });
    });

    // 2️⃣ Reemplazar colores en SVGs (charts)
    document.querySelectorAll("svg *").forEach(el => {
      ["fill", "stroke"].forEach(attr => {
        if (el.getAttribute(attr)?.includes("oklch")) {
          el.setAttribute(attr, "#000000");
        }
      });
    });

    // 3️⃣ Generar canvas
    const canvas = await html2canvas(reportElement, {
      scale: 2,
      backgroundColor: "#ffffff",
    });

    const imgData = canvas.toDataURL("image/png");
    const imgWidth = 180;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    pdf.addImage(imgData, "PNG", 15, yPosition, imgWidth, imgHeight);
    drawReportFooter(pdf, `Generado automáticamente por ${branding?.systemName || 'el sistema'} · Balance`, 15);
    pdf.save(`Balance_${startDate}_a_${endDate}.pdf`);

    // 4️⃣ Restaurar estilos originales
    originalStyles.forEach(item => {
      item.el.style[item.prop] = item.value;
    });

  } catch (error) {
    console.error("Error al generar PDF:", error);
    showAlert({
      title: 'Error al generar PDF',
      message: 'Error al generar PDF. Revisa la consola.',
      variant: 'error'
    });
  }
};


  const COLORS = ["#00C49F", "#FF8042"];

  const salesRows = useMemo(() => (report?.sales || []).map((sale) => ({
    ...sale,
    itemCount: Number(sale.itemCount || 0),
    cardPayment: Boolean(sale.cardPayment),
    transferPayment: Boolean(sale.transferPayment),
    paymentMethod: getSalePaymentMethod(sale)
  })), [report]);

  const expenseRows = useMemo(() => report?.expenses || [], [report]);

  const filteredSales = useMemo(() => salesRows.filter((sale) =>
    matchesDate(sale.createdAt, salesFilters.date)
    && matchesText(sale.username, salesFilters.username)
    && (salesFilters.paymentMethod === ''
      || sale.paymentMethod === salesFilters.paymentMethod)
  ), [salesRows, salesFilters]);

  const expenseTypeOptions = useMemo(() => Array.from(new Set(
    expenseRows.map((expense) => expense.typeExpense).filter(Boolean)
  )).sort((a, b) => String(a).localeCompare(String(b), 'es', { sensitivity: 'base' })), [expenseRows]);

  const filteredExpenses = useMemo(() => expenseRows.filter((expense) =>
    matchesText(expense.descripcion, expenseFilters.descripcion)
    && matchesNumber(expense.amount, expenseFilters.amount)
    && matchesOption(expense.typeExpense, expenseFilters.typeExpense)
    && matchesOption(expense.classification, expenseFilters.classification)
  ), [expenseRows, expenseFilters]);

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-2xl font-bold text-gray-800">📊 Balance del Mes</h1>

      <Card className="p-4 shadow-md">
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="text-sm text-gray-600">Fecha inicio</label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div>
            <label className="text-sm text-gray-600">Fecha fin</label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <BranchFilter value={branchId} onChange={setBranchId} />
            <label className="label cursor-pointer justify-start gap-2">
              <input
                type="checkbox"
                className="checkbox checkbox-primary"
                checked={includeFixedExpenses}
                onChange={(event) => setIncludeFixedExpenses(event.target.checked)}
              />
              <span className="label-text">Incluir gastos fijos</span>
            </label>
          <button  className="btn btn-outline btn-primary" onClick={fetchReport} disabled={loading}>
            {loading ? "Cargando..." : "Generar reporte"}
          </button>

          {report && (
            
            <button className="btn btn-outline btn-error" onClick={exportToPDF}>
          <PdfIcon className="w-5 h-5 text-current " />
          Exportar a PDF</button>
          )}
        </div>
      </Card>

      {report && (
        <div id="report-content" className="space-y-6">
          {/* Tarjetas de resumen */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <Card className="p-4 text-center">
              <h2 className="text-gray-500 text-sm">Ventas Totales</h2>
              <p className="text-xl font-bold text-primary">${report.totalSale.toFixed(2)}</p>
            </Card>
            <Card className="p-4 text-center">
              <h2 className="text-gray-500 text-sm">Ventas con Tarjeta</h2>
              <p className="text-xl font-bold text-primary">${(report.cardSales ?? 0).toFixed(2)}</p>
            </Card>
            <Card className="p-4 text-center">
              <h2 className="text-gray-500 text-sm">Ventas por Transferencia</h2>
              <p className="text-xl font-bold text-secondary">${(report.transferSales ?? 0).toFixed(2)}</p>
            </Card>
            <Card className="p-4 text-center">
              <h2 className="text-gray-500 text-sm">Ventas en Efectivo</h2>
              <p className="text-xl font-bold text-green-700">${(report.cashSales ?? 0).toFixed(2)}</p>
            </Card>
            <Card className="p-4 text-center">
              <h2 className="text-gray-500 text-sm">Gastos Totales</h2>
              <p className="text-xl font-bold text-orange-600">${report.totalExpenses.toFixed(2)}</p>
            </Card>
            <Card className="p-4 text-center">
              <h2 className="text-gray-500 text-sm">
                Gastos Fijos{report.includeFixedExpenses ? '' : ' (no incluidos)'}
              </h2>
              <p className="text-lg font-semibold text-yellow-600">${report.fixedExpenses.toFixed(2)}</p>
            </Card>
            <Card className="p-4 text-center">
              <h2 className="text-gray-500 text-sm">Gastos Variables</h2>
              <p className="text-lg font-semibold text-orange-600">${report.variableExpenses.toFixed(2)}</p>
            </Card>

            <Card className="col-span-1 w-full p-4 text-center sm:col-span-2 lg:col-span-3 xl:col-span-4">
              <h2 className="text-black-500 font-bold text-sm">RESUMEN DEL MES</h2>
              {report.netBalance >= 0 ? (
                <p className="text-lg font-semibold text-green-600">${report.netBalance.toFixed(2)}</p>
              ) : (
                <p className="text-lg font-semibold text-red-600">${report.netBalance.toFixed(2)}</p>
              )}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 border-t border-gray-200 pt-3 text-sm">
                <p>
                  <span className="text-gray-500">Tarjeta: </span>
                  <strong className="text-primary">${(report.cardSales ?? 0).toFixed(2)}</strong>
                </p>
                <p>
                  <span className="text-gray-500">Transferencia: </span>
                  <strong className="text-secondary">${(report.transferSales ?? 0).toFixed(2)}</strong>
                </p>
                <p>
                  <span className="text-gray-500">Efectivo: </span>
                  <strong className="text-green-700">${(report.cashSales ?? 0).toFixed(2)}</strong>
                </p>
              </div>
            </Card>
          </div>

          {/* Gráficos */}
          <div className="flex flex-col md:flex-row gap-6">
            <Card className="flex-1 p-6">
    <h2 className="text-lg font-semibold mb-3 text-gray-700">Comparación de Ingresos y Egresos</h2>
    <BarChart width={700} height={300} data={[
      { name: "Ventas", valor: report.totalSale },
      { name: "Gastos", valor: report.totalExpenses },
      { name: "Balance", valor: report.netBalance },
    ]}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="name" />
      <YAxis />
      <Tooltip />
      <Bar dataKey="valor">
        {[
          { name: "Ventas", valor: report.totalSale },
          { name: "Gastos", valor: report.totalExpenses },
          { name: "Balance", valor: report.netBalance },
        ].map((entry, index) => {
          let color = "#4F46E5";
          if (entry.name === "Balance") color = entry.valor >= 0 ? "#16A34A" : "#DC2626";
          return <Cell key={`cell-${index}`} fill={color} />;
        })}
      </Bar>
    </BarChart>
  </Card>

  <Card className="flex-1 p-6">
    <h2 className="text-lg font-semibold mb-3 text-gray-700">Distribución de Gastos</h2>
    <PieChart width={300} height={300}>
      <Pie
        data={[
          { name: "Fijos", value: report.fixedExpenses },
          { name: "Variables", value: report.variableExpenses },
        ]}
        dataKey="value"
        cx="50%"
        cy="50%"
        outerRadius={100}
        fill="#8884d8"
        label
      >
        {COLORS.map((color, index) => (
          <Cell key={`cell-${index}`} fill={color} />
        ))}
      </Pie>
      <Tooltip />
      <Legend />
    </PieChart>
  </Card>

          </div>

          {/* Detalle del periodo */}
          <Card className="p-4 shadow-md">
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-gray-700">Detalle del periodo</h2>
              <p className="mt-1 text-sm text-gray-500">
                Ventas y gastos registrados entre {startDate} y {endDate}.
              </p>
            </div>

            <div role="tablist" className="tabs tabs-bordered mb-4 flex-wrap" aria-label="Detalle del balance">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'sales'}
                className={`tab ${activeTab === 'sales' ? 'tab-active' : ''}`}
                onClick={() => setActiveTab('sales')}
              >
                <span>Ventas</span>
                <span aria-hidden="true" className="badge badge-sm ml-2">{salesRows.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'expenses'}
                className={`tab ${activeTab === 'expenses' ? 'tab-active' : ''}`}
                onClick={() => setActiveTab('expenses')}
              >
                <span>Gastos</span>
                <span aria-hidden="true" className="badge badge-sm ml-2">{expenseRows.length}</span>
              </button>
            </div>

            {activeTab === 'sales' ? (
              <div role="tabpanel" aria-label="Ventas">
                <PaginatedTable
                  containerClassName="w-full min-w-0 max-w-none p-0"
                  tableClassName="table table-zebra w-full min-w-[980px] border text-sm"
                  columns={['VENTA', 'FECHA', 'USUARIO', 'ARTÍCULOS', 'TOTAL', 'PAGÓ', 'VUELTO', 'MÉTODO']}
                  data={filteredSales}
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
                  filterValues={salesFilters}
                  onFilterApply={(nextFilters) => setSalesFilters({
                    date: nextFilters.date || '',
                    username: (nextFilters.username || '').trim(),
                    paymentMethod: nextFilters.paymentMethod || ''
                  })}
                  onFilterClear={() => setSalesFilters({ date: '', username: '', paymentMethod: '' })}
                  filasPorPagina={10}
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
                  emptyMessage="No hay ventas en el periodo seleccionado."
                  renderRow={(sale) => (
                    <tr key={sale.id} className="hover:bg-base-300">
                      <td className="text-center font-semibold">#{sale.id}</td>
                      <td className="whitespace-nowrap text-center">{formatDateTime(sale.createdAt)}</td>
                      <td className="text-center">{sale.username || '—'}</td>
                      <td className="text-center">{sale.itemCount}</td>
                      <td className="text-center">{currency(sale.totalAmount)}</td>
                      <td className="text-center">{currency(sale.paymentAmount)}</td>
                      <td className="text-center font-medium text-success">{currency(sale.changeAmount)}</td>
                      <td className="text-center">
                        <span className={`badge badge-sm ${getPaymentMethodBadgeClass(sale)}`}>
                          {getPaymentMethodLabel(sale)}
                        </span>
                      </td>
                    </tr>
                  )}
                  mobileRender={(sale) => (
                    <article key={sale.id} className="min-w-0 rounded-md border border-base-300 bg-base-100 p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="font-semibold">Venta #{sale.id}</h2>
                          <p className="mt-1 text-xs text-base-content/65">{formatDateTime(sale.createdAt)}</p>
                          <p className="mt-1 truncate text-sm">{sale.username || '—'}</p>
                        </div>
                        <p className="shrink-0 text-lg font-semibold">{currency(sale.totalAmount)}</p>
                      </div>
                      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                        <div><dt className="text-xs text-base-content/60">Artículos</dt><dd>{sale.itemCount}</dd></div>
                        <div><dt className="text-xs text-base-content/60">Pagó</dt><dd>{currency(sale.paymentAmount)}</dd></div>
                        <div><dt className="text-xs text-base-content/60">Vuelto</dt><dd className="text-success">{currency(sale.changeAmount)}</dd></div>
                        <div>
                          <dt className="text-xs text-base-content/60">Método</dt>
                          <dd>
                            <span className={`badge badge-sm ${getPaymentMethodBadgeClass(sale)}`}>
                              {getPaymentMethodLabel(sale)}
                            </span>
                          </dd>
                        </div>
                      </dl>
                    </article>
                  )}
                />
              </div>
            ) : (
              <div role="tabpanel" aria-label="Gastos">
                <PaginatedTable
                  containerClassName="w-full min-w-0 max-w-none p-0"
                  tableClassName="table table-zebra w-full min-w-[900px] border text-sm"
                  columns={['ID', 'GASTO', 'MONTO', 'TIPO', 'CLASIFICACIÓN', 'FECHA DEL GASTO', 'SUCURSAL']}
                  data={filteredExpenses}
                  filterTitle="Filtrar gastos"
                  filterFields={[
                    { key: 'descripcion', label: 'Gasto', type: 'text', placeholder: 'Buscar descripción...' },
                    { key: 'amount', label: 'Monto', type: 'number', step: '0.01', placeholder: 'Ej. 15.25' },
                    { key: 'typeExpense', label: 'Tipo', type: 'select', options: expenseTypeOptions, allLabel: 'Todos los tipos' },
                    { key: 'classification', label: 'Clasificación', type: 'select', options: EXPENSE_CLASSIFICATIONS, allLabel: 'Todas las clasificaciones' }
                  ]}
                  filterValues={expenseFilters}
                  onFilterApply={(nextFilters) => setExpenseFilters({
                    descripcion: nextFilters.descripcion || '',
                    amount: nextFilters.amount || '',
                    typeExpense: nextFilters.typeExpense || '',
                    classification: nextFilters.classification || ''
                  })}
                  onFilterClear={() => setExpenseFilters({ descripcion: '', amount: '', typeExpense: '', classification: '' })}
                  filasPorPagina={10}
                  defaultSort={{ key: 'createdAt', direction: 'desc' }}
                  sortConfig={[
                    { label: 'ID', key: 'id', type: 'number' },
                    { label: 'GASTO', key: 'descripcion', type: 'string' },
                    { label: 'MONTO', key: 'amount', type: 'number' },
                    { label: 'TIPO', key: 'typeExpense', type: 'string' },
                    { label: 'CLASIFICACIÓN', key: 'classification', type: 'string' },
                    { label: 'FECHA DEL GASTO', key: 'expenseDate', type: 'date' },
                    { label: 'SUCURSAL', key: 'branchName', type: 'string' }
                  ]}
                  emptyMessage="No hay gastos en el periodo seleccionado."
                  renderRow={(expense) => (
                    <tr key={expense.id} className="hover:bg-base-300">
                      <td className="text-center">{expense.id}</td>
                      <td className="text-center">{expense.descripcion}</td>
                      <td className="text-center">{currency(expense.amount)}</td>
                      <td className="text-center">{expense.typeExpense || '—'}</td>
                      <td className="text-center">{expenseClassificationLabel(expense.classification)}</td>
                      <td className="text-center">{expense.expenseDate || '—'}</td>
                      <td className="text-center">{expense.branchName || 'Sin sucursal'}</td>
                    </tr>
                  )}
                  mobileRender={(expense) => (
                    <article key={expense.id} className="min-w-0 rounded-md border border-base-300 bg-base-100 p-4 shadow-sm">
                      <div className="flex min-w-0 items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="break-words font-semibold">{expense.descripcion}</h2>
                          <p className="mt-1 text-xs text-base-content/65">{expense.typeExpense || '—'}</p>
                        </div>
                        <p className="shrink-0 text-lg font-semibold">{currency(expense.amount)}</p>
                      </div>
                      <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
                        <div className="min-w-0">
                          <dt className="text-xs text-base-content/60">Clasificación</dt>
                          <dd className="break-words">{expenseClassificationLabel(expense.classification)}</dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-xs text-base-content/60">Fecha del gasto</dt>
                          <dd className="break-words">{expense.expenseDate || '—'}</dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-xs text-base-content/60">Sucursal</dt>
                          <dd className="break-words">{expense.branchName || 'Sin sucursal'}</dd>
                        </div>
                      </dl>
                    </article>
                  )}
                />
              </div>
            )}
          </Card>
        </div>
        
      )}
    </div>
  );
}
