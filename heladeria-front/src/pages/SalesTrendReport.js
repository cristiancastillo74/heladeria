import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import BranchFilter from '../component/BranchFilter';
import PdfExportDialog from '../component/PdfExportDialog';
import { API_URL } from '../config/api';
import { PdfIcon } from '../assets/icons';
import { useBranding } from '../context/BrandingContext';
import { useLoadingEffect } from '../context/LoadingContext';
import { buildPdfTable, drawReportFooter, drawReportHeader } from '../utils/pdfReport';

const PDF_GROUPS = [
  {
    title: 'Resumen',
    columns: [
      { key: 'indicator', label: 'Indicador', value: (row) => row.indicator },
      { key: 'result', label: 'Resultado', value: (row) => row.result }
    ]
  },
  {
    title: 'Ventas por intervalo',
    columns: [
      { key: 'interval', label: 'Intervalo', value: (row) => row.interval },
      { key: 'intervalSales', label: 'Ventas', value: (row) => row.intervalSales },
      { key: 'transactions', label: 'Transacciones', value: (row) => row.transactions }
    ]
  },
  {
    title: 'Estadísticas por día de la semana',
    columns: [
      { key: 'weekday', label: 'Día de semana', value: (row) => row.weekday },
      { key: 'average', label: 'Promedio diario', value: (row) => row.average },
      { key: 'total', label: 'Total acumulado', value: (row) => row.total },
      { key: 'weekdaySales', label: 'Ventas', value: (row) => row.weekdaySales }
    ]
  }
];
const ALL_PDF_COLUMNS = PDF_GROUPS.flatMap((group) => group.columns.map((column) => column.key));

const WEEKDAYS = [
  { index: 1, label: 'Lunes' },
  { index: 2, label: 'Martes' },
  { index: 3, label: 'Miércoles' },
  { index: 4, label: 'Jueves' },
  { index: 5, label: 'Viernes' },
  { index: 6, label: 'Sábado' },
  { index: 0, label: 'Domingo' }
];
const GRANULARITIES = [
  { value: 'day', label: 'Diaria' },
  { value: 'week', label: 'Semanal' },
  { value: 'month', label: 'Mensual' },
  { value: 'year', label: 'Anual' }
];
const money = (value) => `$${Number(value || 0).toFixed(2)}`;
const toInputDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const parseLocalDate = (value) => {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};
const dateKey = (date) => toInputDate(date);
const addDays = (date, days) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};
const startOfWeek = (date) => addDays(date, -((date.getDay() + 6) % 7));
const startOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1);
const startOfYear = (date) => new Date(date.getFullYear(), 0, 1);
const bucketStart = (date, granularity) => {
  if (granularity === 'week') return startOfWeek(date);
  if (granularity === 'month') return startOfMonth(date);
  if (granularity === 'year') return startOfYear(date);
  return date;
};
const bucketKey = (date, granularity) => {
  const start = bucketStart(date, granularity);
  return granularity === 'year' ? String(start.getFullYear()) : dateKey(start);
};
const bucketLabel = (date, granularity) => {
  if (granularity === 'year') return String(date.getFullYear());
  if (granularity === 'month') return date.toLocaleDateString('es-SV', { month: 'short', year: 'numeric' });
  if (granularity === 'week') return `Semana ${date.toLocaleDateString('es-SV', { day: 'numeric', month: 'short' })}`;
  return date.toLocaleDateString('es-SV', { day: 'numeric', month: 'short' });
};

const buildBuckets = (dailySales, startValue, endValue, granularity) => {
  const totalsByDate = new Map(dailySales.map((point) => [point.date, point]));
  const startDate = parseLocalDate(startValue);
  const endDate = parseLocalDate(endValue);
  const firstBucket = bucketStart(startDate, granularity);
  const lastBucket = bucketStart(endDate, granularity);
  const bucketTotals = new Map();

  dailySales.forEach((point) => {
    const key = bucketKey(parseLocalDate(point.date), granularity);
    const current = bucketTotals.get(key) || { total: 0, salesCount: 0 };
    current.total += Number(point.total || 0);
    current.salesCount += Number(point.salesCount || 0);
    bucketTotals.set(key, current);
  });

  const buckets = [];
  let cursor = firstBucket;
  while (cursor <= lastBucket) {
    const key = bucketKey(cursor, granularity);
    const value = bucketTotals.get(key) || { total: 0, salesCount: 0 };
    buckets.push({
      key,
      label: bucketLabel(cursor, granularity),
      total: Math.round((value.total + Number.EPSILON) * 100) / 100,
      salesCount: value.salesCount
    });
    if (granularity === 'week') cursor = addDays(cursor, 7);
    else if (granularity === 'month') cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    else if (granularity === 'year') cursor = new Date(cursor.getFullYear() + 1, 0, 1);
    else cursor = addDays(cursor, 1);
  }

  const weekdayStats = WEEKDAYS.map((weekday) => ({
    ...weekday,
    total: 0,
    saleCount: 0,
    daysCount: 0
  }));
  for (let date = startDate; date <= endDate; date = addDays(date, 1)) {
    const dayStat = weekdayStats.find((weekday) => weekday.index === date.getDay());
    const point = totalsByDate.get(dateKey(date));
    dayStat.daysCount += 1;
    dayStat.total += Number(point?.total || 0);
    dayStat.saleCount += Number(point?.salesCount || 0);
  }

  return {
    buckets,
    weekdayStats: weekdayStats.map((weekday) => ({
      ...weekday,
      total: Math.round((weekday.total + Number.EPSILON) * 100) / 100,
      average: weekday.daysCount ? weekday.total / weekday.daysCount : 0
    }))
  };
};

export default function SalesTrendReport() {
  const { branding } = useBranding();
  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const [startDate, setStartDate] = useState(toInputDate(monthStart));
  const [endDate, setEndDate] = useState(toInputDate(today));
  const [branchId, setBranchId] = useState('');
  const [granularity, setGranularity] = useState('day');
  const [dailySales, setDailySales] = useState([]);
  const [totalSales, setTotalSales] = useState(0);
  const [saleCount, setSaleCount] = useState(0);
  const [hasReport, setHasReport] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pdfDialogOpen, setPdfDialogOpen] = useState(false);
  const [pdfColumns, setPdfColumns] = useState(ALL_PDF_COLUMNS);
  const [pdfBusy, setPdfBusy] = useState(false);
  useLoadingEffect(loading, 'Cargando tendencia de ventas...');

  const report = useMemo(() => {
    if (!hasReport || !startDate || !endDate || endDate < startDate) {
      return { buckets: [], weekdayStats: [] };
    }
    return buildBuckets(dailySales, startDate, endDate, granularity);
  }, [dailySales, startDate, endDate, granularity, hasReport]);

  const bestWeekday = report.weekdayStats.reduce((best, current) =>
    current.average > (best?.average ?? -1) ? current : best, null);
  const bestByTotal = report.weekdayStats.reduce((best, current) =>
    current.total > (best?.total ?? -1) ? current : best, null);

  const fetchReport = async (event) => {
    event?.preventDefault();
    if (!startDate || !endDate || endDate < startDate) {
      setError('La fecha final debe ser igual o posterior a la fecha inicial.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const response = await axios.get(`${API_URL}/api/reports/sales/trend`, {
        params: { startDate, endDate, branchId: branchId || undefined }
      });
      setDailySales(response.data.dailySales || []);
      setTotalSales(Number(response.data.totalSales || 0));
      setSaleCount(Number(response.data.salesCount || 0));
      setHasReport(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'No se pudo generar el informe de tendencia.');
      setHasReport(false);
    } finally {
      setLoading(false);
    }
  };

  const openPdfDialog = () => {
    if (!hasReport) return;
    setPdfDialogOpen(true);
  };

  const exportToPdf = async () => {
    if (!hasReport) return;
    setPdfBusy(true);

    try {
      const doc = new jsPDF('p', 'mm', 'a4');
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 14;

      let cursorY = await drawReportHeader(doc, {
        branding,
        title: 'Tendencia de ventas',
        subtitleLines: [
          `Período: ${startDate} a ${endDate}`,
          `Intervalo: ${GRANULARITIES.find((item) => item.value === granularity)?.label || ''}`,
          `Sucursal: ${branchId || 'Todas'}`
        ],
        margin
      });

      const summaryRows = [
        { indicator: 'Ventas del período', result: money(totalSales) },
        { indicator: 'Transacciones', result: String(saleCount) },
        { indicator: 'Promedio por venta', result: money(saleCount ? totalSales / saleCount : 0) },
        { indicator: 'Día con mayor promedio', result: `${bestWeekday?.label || '—'} (${money(bestWeekday?.average || 0)} por día)` },
        { indicator: 'Mayor venta acumulada', result: `${bestByTotal?.label || '—'} (${money(bestByTotal?.total || 0)})` }
      ];
      const summaryTable = buildPdfTable(PDF_GROUPS[0].columns, pdfColumns, summaryRows);
      if (summaryTable.visibleColumns.length) {
        doc.autoTable({
          startY: cursorY,
          head: summaryTable.head,
          body: summaryTable.body,
          styles: { fontSize: 9 },
          headStyles: { fillColor: [8, 127, 140] },
          margin: { left: margin, right: margin }
        });
        cursorY = doc.lastAutoTable.finalY;
      }

      let chartTop = cursorY + 10;
      const chartWidth = pageWidth - margin * 2;
      const chartHeight = 76;
      if (chartTop + chartHeight + 20 > pageHeight - margin) {
        doc.addPage();
        chartTop = margin;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(25, 45, 55);
      doc.text(`Avance de ventas · ${GRANULARITIES.find((item) => item.value === granularity)?.label.toLowerCase() || ''}`, margin, chartTop);

      const plotLeft = margin + 18;
      const plotRight = margin + chartWidth - 4;
      const plotTop = chartTop + 8;
      const plotBottom = chartTop + chartHeight - 8;
      const plotWidth = plotRight - plotLeft;
      const plotHeight = plotBottom - plotTop;
      const maxValue = Math.max(1, ...report.buckets.map((bucket) => Number(bucket.total) || 0));

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      for (let gridIndex = 0; gridIndex <= 4; gridIndex += 1) {
        const ratio = gridIndex / 4;
        const y = plotTop + plotHeight * ratio;
        const value = maxValue * (1 - ratio);
        doc.setDrawColor(220, 226, 230);
        doc.setLineWidth(0.2);
        doc.line(plotLeft, y, plotRight, y);
        doc.setTextColor(90, 103, 112);
        doc.text(money(value), plotLeft - 2, y - 1, { align: 'right' });
      }

      doc.setDrawColor(8, 127, 140);
      doc.setFillColor(8, 127, 140);
      doc.setLineWidth(0.8);
      const points = report.buckets.map((bucket, index) => ({
        x: report.buckets.length === 1
          ? plotLeft + plotWidth / 2
          : plotLeft + (index / (report.buckets.length - 1)) * plotWidth,
        y: plotTop + (1 - Number(bucket.total || 0) / maxValue) * plotHeight
      }));
      for (let index = 1; index < points.length; index += 1) {
        doc.line(points[index - 1].x, points[index - 1].y, points[index].x, points[index].y);
      }
      if (points.length === 1) doc.circle(points[0].x, points[0].y, 1.2, 'F');

      const labelIndexes = [...new Set([0, Math.floor((report.buckets.length - 1) / 2), report.buckets.length - 1])];
      doc.setTextColor(75, 85, 95);
      doc.setFontSize(7);
      labelIndexes.forEach((index) => {
        if (index < 0 || !report.buckets[index]) return;
        const x = points[index].x;
        const align = index === 0 ? 'left' : index === report.buckets.length - 1 ? 'right' : 'center';
        doc.text(String(report.buckets[index].label), x, plotBottom + 5, { align });
      });

      const intervalTableStart = plotBottom + 13;
      let nextTableStart = intervalTableStart;
      doc.setTextColor(25, 45, 55);

      const intervalRows = report.buckets.map((bucket) => ({
        interval: bucket.label,
        intervalSales: money(bucket.total),
        transactions: String(bucket.salesCount)
      }));
      const intervalTable = buildPdfTable(PDF_GROUPS[1].columns, pdfColumns, intervalRows);
      if (intervalTable.visibleColumns.length) {
        doc.autoTable({
          startY: nextTableStart,
          head: intervalTable.head,
          body: intervalTable.body,
          styles: { fontSize: 8 },
          headStyles: { fillColor: [8, 127, 140] },
          margin: { left: margin, right: margin }
        });
        nextTableStart = doc.lastAutoTable.finalY + 6;
      }

      const weekdayRows = report.weekdayStats.map((weekday) => ({
        weekday: weekday.label,
        average: money(weekday.average),
        total: money(weekday.total),
        weekdaySales: String(weekday.saleCount)
      }));
      const weekdayTable = buildPdfTable(PDF_GROUPS[2].columns, pdfColumns, weekdayRows);
      if (weekdayTable.visibleColumns.length) {
        doc.autoTable({
          startY: nextTableStart,
          head: weekdayTable.head,
          body: weekdayTable.body,
          styles: { fontSize: 8 },
          headStyles: { fillColor: [217, 119, 50] },
          margin: { left: margin, right: margin }
        });
      }

      drawReportFooter(doc, `Generado automáticamente por ${branding?.systemName || 'el sistema'} · Tendencia de ventas`, margin);
      doc.save(`tendencia_ventas_${startDate}_a_${endDate}.pdf`);
      setPdfDialogOpen(false);
    } catch (exportError) {
      console.error('Error al exportar el informe de tendencia:', exportError);
      setError('No se pudo generar el PDF del informe.');
    } finally {
      setPdfBusy(false);
    }
  };

  useEffect(() => {
    if (branchId) fetchReport();
  }, [branchId]);

  return (
    <main className="mx-auto min-w-0 max-w-7xl p-4 md:p-8">
      <header className="mb-6 border-b border-base-300 pb-4">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Reportería · análisis temporal</p>
        <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">Tendencia de ventas</h1>
      </header>

      <form className="mb-6 grid grid-cols-1 items-end gap-3 border-b border-base-300 pb-5 sm:grid-cols-2 lg:grid-cols-6" onSubmit={fetchReport}>
        <label className="form-control min-w-0">
          <span className="label-text mb-1">Desde</span>
          <input className="input input-bordered w-full" type="date" required value={startDate} onChange={(event) => setStartDate(event.target.value)} />
        </label>
        <label className="form-control min-w-0">
          <span className="label-text mb-1">Hasta</span>
          <input className="input input-bordered w-full" type="date" required value={endDate} onChange={(event) => setEndDate(event.target.value)} />
        </label>
        <div className="min-w-0">
          <BranchFilter value={branchId} onChange={setBranchId} />
        </div>
        <label className="form-control min-w-0">
          <span className="label-text mb-1">Intervalo</span>
          <select className="select select-bordered w-full" value={granularity} onChange={(event) => setGranularity(event.target.value)}>
            {GRANULARITIES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <button className="btn btn-primary w-full" type="submit" disabled={loading}>
          {loading ? 'Consultando...' : 'Generar informe'}
        </button>
        {hasReport && (
          <button className="btn btn-outline btn-error w-full" type="button" onClick={openPdfDialog}>
            <PdfIcon className="h-5 w-5" />
            Exportar PDF
          </button>
        )}
      </form>

      {error && <div className="alert alert-error mb-5" role="alert">{error}</div>}

      {hasReport && (
        <>
          <section className="mb-6 grid grid-cols-1 gap-3 border-b border-base-300 pb-6 sm:grid-cols-2 lg:grid-cols-4">
            <div><p className="text-sm text-base-content/65">Ventas del período</p><p className="text-xl font-semibold">{money(totalSales)}</p></div>
            <div><p className="text-sm text-base-content/65">Transacciones</p><p className="text-xl font-semibold">{saleCount}</p></div>
            <div><p className="text-sm text-base-content/65">Promedio por venta</p><p className="text-xl font-semibold">{money(saleCount ? totalSales / saleCount : 0)}</p></div>
            <div><p className="text-sm text-base-content/65">Día con mayor promedio</p><p className="text-xl font-semibold text-primary">{bestWeekday?.label || '—'}</p><p className="text-xs text-base-content/60">{money(bestWeekday?.average)} por día</p></div>
          </section>

          <section className="mb-8 border-b border-base-300 bg-base-100 pb-8">
            <h2 className="mb-3 text-lg font-semibold">Avance por {GRANULARITIES.find((item) => item.value === granularity)?.label.toLowerCase()}</h2>
            {report.buckets.length === 0 ? <p className="py-10 text-center text-base-content/60">No hay datos para el período seleccionado.</p> : (
              <div className="h-72 w-full sm:h-96">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={report.buckets} margin={{ top: 12, right: 12, left: 4, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#d7dee5" />
                    <XAxis dataKey="label" minTickGap={24} tick={{ fontSize: 12 }} />
                    <YAxis width={72} tickFormatter={(value) => `$${Number(value).toFixed(0)}`} tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(value) => [money(value), 'Ventas']} />
                    <Line type="monotone" dataKey="total" name="Ventas" stroke="#087f8c" strokeWidth={3} dot={report.buckets.length < 50} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
            <div className="min-w-0">
              <h2 className="mb-3 text-lg font-semibold">Comparación por día de la semana</h2>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.weekdayStats} margin={{ top: 10, right: 8, left: 0, bottom: 6 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#d7dee5" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis width={72} tickFormatter={(value) => `$${Number(value).toFixed(0)}`} tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(value, name) => [money(value), name === 'average' ? 'Promedio diario' : 'Total acumulado']} />
                    <Bar dataKey="average" name="Promedio diario" fill="#d97732" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="min-w-0">
              <h2 className="mb-3 text-lg font-semibold">Estadísticas por día</h2>
              <div className="overflow-x-auto rounded-xl border border-base-300 bg-base-100">
              <table className="table table-sm table-zebra">
                <thead><tr><th>Día</th><th>Promedio</th><th>Total</th><th>Ventas</th></tr></thead>
                <tbody>{report.weekdayStats.map((weekday) => (
                  <tr key={weekday.index} className={weekday.index === bestWeekday?.index ? 'font-semibold text-primary' : ''}>
                    <td>{weekday.label}</td><td>{money(weekday.average)}</td><td>{money(weekday.total)}</td><td>{weekday.saleCount}</td>
                  </tr>
                ))}</tbody>
              </table>
              </div>
              {bestByTotal && <p className="mt-3 text-sm text-base-content/65">Mayor venta acumulada: <strong>{bestByTotal.label}</strong> · {money(bestByTotal.total)}</p>}
            </div>
          </section>
        </>
      )}

      <PdfExportDialog
        open={pdfDialogOpen}
        title="Tendencia de ventas"
        description="Desmarca las columnas que no quieres que se muestren en las tablas del PDF."
        groups={PDF_GROUPS}
        selected={pdfColumns}
        onChange={setPdfColumns}
        onCancel={() => { if (!pdfBusy) setPdfDialogOpen(false); }}
        onConfirm={exportToPdf}
        busy={pdfBusy}
      />
    </main>
  );
}
