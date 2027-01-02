import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import "jspdf-autotable";
import { ExcelIcon, PdfIcon } from "../assets/icons";
import BranchFilter from "../component/BranchFilter";
import PdfExportDialog from "../component/PdfExportDialog";
import { API_URL } from "../config/api";
import { showAlert } from "../component/DialogHost";
import { useBranding } from "../context/BrandingContext";
import { useLoadingEffect } from "../context/LoadingContext";
import { buildPdfTable, drawReportFooter, drawReportHeader } from "../utils/pdfReport";

const formatNumber = (value, digits = 1) => Number(value || 0).toLocaleString("es-SV", {
  minimumFractionDigits: digits,
  maximumFractionDigits: digits
});

const formatPercent = (fraction) => `${(Number(fraction || 0) * 100).toFixed(1)}%`;

const statusLabel = (status) => {
  switch (status) {
    case "CYLINDER_LLENO":
      return "Lleno";
    case "CYLINDER_EN_USO":
      return "En uso";
    case "CYLINDER_VACIO":
      return "Vacío";
    case "CILINDRO_OTRO":
      return "Otro";
    default:
      return status || "—";
  }
};

const statusBadgeClass = (status) => {
  switch (status) {
    case "CYLINDER_LLENO":
      return "badge-success";
    case "CYLINDER_EN_USO":
      return "badge-warning";
    case "CYLINDER_VACIO":
      return "badge-ghost";
    case "CILINDRO_OTRO":
      return "badge-info";
    default:
      return "badge-ghost";
  }
};

const SUMMARY_COLUMNS = [
  { key: "sFlavor", label: "Sabor", value: (row) => row.flavor },
  { key: "sBranch", label: "Sucursal", value: (row) => row.branch },
  { key: "sCylinders", label: "Cilindros", value: (row) => row.cylinders },
  { key: "sEmpty", label: "Vacíos", value: (row) => row.emptyCylinders },
  { key: "sBallsSold", label: "Bolas vendidas (periodo)", value: (row) => row.ballsSold },
  {
    key: "sEstimated",
    label: "Estimado por cilindro",
    value: (row) => formatNumber(row.estimatedBalls, 0)
  },
  {
    key: "sAverage",
    label: "Promedio real (cilindros vacíos)",
    value: (row) => row.averageBallsPerEmptyCylinder == null
      ? "—"
      : formatNumber(row.averageBallsPerEmptyCylinder, 2)
  },
  {
    key: "sRemaining",
    label: "Restante actual estimado",
    value: (row) => formatNumber(row.remainingBalls, 1)
  }
];

const DETAIL_COLUMNS = [
  { key: "dFlavor", label: "Sabor", value: (row) => row.flavor },
  { key: "dBranch", label: "Sucursal", value: (row) => row.branch },
  { key: "dCylinder", label: "Cilindro", value: (row) => `#${row.inventoryId}` },
  { key: "dStatus", label: "Estado", value: (row) => statusLabel(row.status) },
  { key: "dFraction", label: "Fracción actual", value: (row) => formatPercent(row.fraction) },
  {
    key: "dBallsSold",
    label: "Bolas vendidas (periodo)",
    value: (row) => row.ballsSold
  },
  { key: "dSalesCount", label: "Ventas", value: (row) => row.salesCount },
  {
    key: "dEstimated",
    label: "Estimado del cilindro",
    value: (row) => formatNumber(row.estimatedBalls, 0)
  },
  {
    key: "dRemaining",
    label: "Restante actual estimado",
    value: (row) => formatNumber(row.remainingBalls, 1)
  }
];

const DEFAULT_PDF_COLUMNS = [
  ...SUMMARY_COLUMNS.map((column) => column.key),
  ...DETAIL_COLUMNS.map((column) => column.key)
];

const PDF_GROUPS = [
  { title: "Resumen por sabor y sucursal", columns: SUMMARY_COLUMNS },
  { title: "Detalle por cilindro", columns: DETAIL_COLUMNS }
];

const ITEMS_PER_PAGE = 10;

export default function CylinderBallsReport() {
  const { branding } = useBranding();
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pdfDialogOpen, setPdfDialogOpen] = useState(false);
  const [pdfColumns, setPdfColumns] = useState(DEFAULT_PDF_COLUMNS);
  const [pdfBusy, setPdfBusy] = useState(false);
  useLoadingEffect(loading, 'Cargando reporte de bolas por cilindro...');

  const fetchReport = async () => {
    if (startDate && endDate && endDate < startDate) {
      setError("La fecha final debe ser igual o posterior a la fecha inicial.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const response = await axios.get(`${API_URL}/api/reports/cylinder-balls`, {
        params: {
          ...(branchId ? { branchId } : {}),
          ...(startDate ? { startDate } : {}),
          ...(endDate ? { endDate } : {})
        }
      });
      setRows(Array.isArray(response.data?.rows) ? response.data.rows : []);
      setSummary(Array.isArray(response.data?.summary) ? response.data.summary : []);
      setCurrentPage(1);
    } catch (requestError) {
      console.error("Error al obtener reporte de bolas por cilindro:", requestError);
      setRows([]);
      setSummary([]);
      setError(
        requestError.response?.data?.message
        || "No se pudo cargar el reporte de bolas por cilindro."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId, startDate, endDate]);

  const totalBallsSold = useMemo(
    () => rows.reduce((sum, row) => sum + Number(row.ballsSold || 0), 0),
    [rows]
  );
  const totalEmptyCylinders = useMemo(
    () => rows.filter((row) => row.empty).length,
    [rows]
  );
  const totalFlavors = useMemo(
    () => new Set(rows.map((row) => row.flavor)).size,
    [rows]
  );

  const totalPages = Math.max(1, Math.ceil(rows.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const visibleRows = rows.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const periodLabel = startDate || endDate
    ? `${startDate || "Inicio"} a ${endDate || "Hoy"}`
    : "Todo el historial";
  const branchLabel = branchId
    ? (rows[0]?.branch || `Sucursal ${branchId}`)
    : "Todas las sucursales";

  const openPdfDialog = () => {
    if (!rows.length && !summary.length) {
      showAlert({
        title: "Sin datos",
        message: "No hay datos para exportar.",
        variant: "info"
      });
      return;
    }
    setPdfDialogOpen(true);
  };

  const exportToExcel = () => {
    if (!rows.length && !summary.length) {
      showAlert({
        title: "Sin datos",
        message: "No hay datos para exportar.",
        variant: "info"
      });
      return;
    }

    const summaryData = summary.map((row) => ({
      Sabor: row.flavor,
      Sucursal: row.branch,
      Cilindros: row.cylinders,
      "Cilindros vacíos": row.emptyCylinders,
      "Bolas vendidas (periodo)": row.ballsSold,
      "Estimado por cilindro": row.estimatedBalls,
      "Promedio real (cilindros vacíos)": row.averageBallsPerEmptyCylinder ?? "",
      "Restante actual estimado": row.remainingBalls
    }));

    const detailData = rows.map((row) => ({
      Sabor: row.flavor,
      Sucursal: row.branch,
      Cilindro: row.inventoryId,
      Estado: statusLabel(row.status),
      "Fracción actual (%)": Number((Number(row.fraction || 0) * 100).toFixed(2)),
      "Bolas vendidas (periodo)": row.ballsSold,
      Ventas: row.salesCount,
      "Estimado del cilindro": row.estimatedBalls,
      "Restante actual estimado": row.remainingBalls
    }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(summaryData),
      "Resumen"
    );
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(detailData),
      "Detalle"
    );
    XLSX.writeFile(workbook, "reporte_bolas_por_cilindro.xlsx");
  };

  const generatePDF = async () => {
    if (!rows.length && !summary.length) {
      showAlert({
        title: "Sin datos",
        message: "No hay datos para exportar.",
        variant: "info"
      });
      return;
    }

    setPdfBusy(true);
    try {
      const doc = new jsPDF("p", "mm", "a4");
      const today = new Date().toLocaleDateString("es-ES", {
        day: "numeric",
        month: "long",
        year: "numeric"
      });
      let currentY = await drawReportHeader(doc, {
        branding,
        title: "Reporte de Bolas Vendidas por Cilindro y Sabor",
        subtitleLines: [
          `Sucursal: ${branchLabel}`,
          `Periodo: ${periodLabel}`,
          `Emitido: ${today}`
        ]
      });

      const tableStyles = {
        fontSize: 8,
        halign: "center",
        valign: "middle"
      };
      const headStyles = {
        fillColor: [41, 128, 185],
        textColor: 255,
        fontStyle: "bold"
      };
      const pageHeight = doc.internal.pageSize.getHeight();

      if (summary.length) {
        const { head, body } = buildPdfTable(SUMMARY_COLUMNS, pdfColumns, summary);
        if (head[0].length && body.length) {
          if (currentY + 18 > pageHeight - 12) {
            doc.addPage();
            currentY = 18;
          }
          doc.setFont("helvetica", "bold");
          doc.setFontSize(10);
          doc.setTextColor(29, 106, 91);
          doc.text("Resumen por sabor y sucursal", 14, currentY);
          doc.setFont("helvetica", "normal");
          doc.setTextColor(0, 0, 0);
          doc.autoTable({
            startY: currentY + 3,
            head,
            body,
            styles: tableStyles,
            headStyles,
            alternateRowStyles: { fillColor: [245, 245, 245] },
            theme: "grid",
            margin: { left: 14, right: 14 }
          });
          currentY = doc.lastAutoTable.finalY + 7;
        }
      }

      if (rows.length) {
        const { head, body } = buildPdfTable(DETAIL_COLUMNS, pdfColumns, rows);
        if (head[0].length && body.length) {
          if (currentY + 18 > pageHeight - 12) {
            doc.addPage();
            currentY = 18;
          }
          doc.setFont("helvetica", "bold");
          doc.setFontSize(10);
          doc.setTextColor(29, 106, 91);
          doc.text("Detalle por cilindro", 14, currentY);
          doc.setFont("helvetica", "normal");
          doc.setTextColor(0, 0, 0);
          doc.autoTable({
            startY: currentY + 3,
            head,
            body,
            styles: tableStyles,
            headStyles,
            alternateRowStyles: { fillColor: [245, 245, 245] },
            theme: "grid",
            margin: { left: 14, right: 14 }
          });
        }
      }

      drawReportFooter(doc, "Generado automáticamente por el sistema de inventarios");
      doc.save("reporte_bolas_por_cilindro.pdf");
      setPdfDialogOpen(false);
    } catch (pdfError) {
      console.error("Error al generar PDF:", pdfError);
      showAlert({
        title: "Error al generar PDF",
        message: "Ocurrió un error al generar el PDF.",
        variant: "error"
      });
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1600px] px-3 py-5 sm:px-5 sm:py-6 lg:px-8 lg:py-8">
      <header className="mb-5">
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
          Reporte de bolas vendidas por cilindro y sabor
        </h1>
        <p className="mt-1 text-sm text-base-content/65">
          Consulta cuántas bolas se han vendido de cada cilindro para estimar mejor el rendimiento real por sabor.
        </p>
      </header>

      <section className="app-card mb-5 p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4 md:items-end">
          <BranchFilter
            value={branchId}
            onChange={(value) => {
              setBranchId(value);
              setCurrentPage(1);
            }}
          />
          <label className="form-control min-w-0">
            <span className="label-text mb-1">Desde</span>
            <input
              type="date"
              className="input input-bordered input-sm w-full"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              aria-label="Fecha inicio del reporte"
            />
          </label>
          <label className="form-control min-w-0">
            <span className="label-text mb-1">Hasta</span>
            <input
              type="date"
              className="input input-bordered input-sm w-full"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              aria-label="Fecha fin del reporte"
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              className="btn btn-outline btn-sm w-full sm:w-auto"
              onClick={() => {
                setStartDate("");
                setEndDate("");
              }}
              disabled={!startDate && !endDate}
            >
              Limpiar fechas
            </button>
          </div>
        </div>
        <p className="mt-3 text-xs text-base-content/60">
          Si dejas las fechas vacías se muestra todo el historial de ventas. Las bolas vendidas se agrupan por el cilindro físico donde se descontaron.
        </p>
      </section>

      {error && (
        <div className="alert alert-error mb-4" role="alert">
          <span>{error}</span>
        </div>
      )}

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <article className="app-kpi-card">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-base-content/55">Sabores</p>
            <p className="mt-1 text-2xl font-bold">{totalFlavors}</p>
          </div>
        </article>
        <article className="app-kpi-card">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-base-content/55">Cilindros registrados</p>
            <p className="mt-1 text-2xl font-bold">{rows.length}</p>
          </div>
        </article>
        <article className="app-kpi-card">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-base-content/55">Bolas vendidas</p>
            <p className="mt-1 text-2xl font-bold">{formatNumber(totalBallsSold, 0)}</p>
          </div>
        </article>
        <article className="app-kpi-card">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-base-content/55">Cilindros vacíos</p>
            <p className="mt-1 text-2xl font-bold">{totalEmptyCylinders}</p>
          </div>
        </article>
      </div>

      <section className="mb-6">
        <h2 className="mb-3 text-lg font-semibold">Resumen por sabor y sucursal</h2>
        <div className="overflow-x-auto rounded-xl border border-base-300 bg-base-100 shadow-sm">
          <table className="table table-zebra w-full text-sm">
            <thead>
              <tr className="bg-primary text-primary-content text-center">
                <th>Sabor</th>
                <th>Sucursal</th>
                <th>Cilindros</th>
                <th>Vacíos</th>
                <th>Bolas vendidas (periodo)</th>
                <th>Estimado por cilindro</th>
                <th>Promedio real (cilindros vacíos)</th>
                <th>Restante actual estimado</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-base-content/60">Cargando reporte...</td>
                </tr>
              ) : summary.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-base-content/60">No hay datos para mostrar.</td>
                </tr>
              ) : summary.map((row) => (
                <tr key={`${row.flavor}-${row.branch}`} className="text-center">
                  <td className="font-medium">{row.flavor}</td>
                  <td>{row.branch}</td>
                  <td>{row.cylinders}</td>
                  <td>{row.emptyCylinders}</td>
                  <td className="font-semibold">{row.ballsSold}</td>
                  <td>{formatNumber(row.estimatedBalls, 0)}</td>
                  <td>
                    {row.averageBallsPerEmptyCylinder == null
                      ? "—"
                      : formatNumber(row.averageBallsPerEmptyCylinder, 2)}
                  </td>
                  <td>{formatNumber(row.remainingBalls, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Detalle por cilindro</h2>
        <div className="overflow-x-auto rounded-xl border border-base-300 bg-base-100 shadow-sm">
          <table className="table table-zebra w-full text-sm">
            <thead>
              <tr className="bg-primary text-primary-content text-center">
                <th>Cilindro</th>
                <th>Sabor</th>
                <th>Sucursal</th>
                <th>Estado</th>
                <th>Fracción actual</th>
                <th>Bolas vendidas (periodo)</th>
                <th>Ventas</th>
                <th>Estimado del cilindro</th>
                <th>Restante estimado</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-base-content/60">Cargando reporte...</td>
                </tr>
              ) : visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-base-content/60">No hay datos para mostrar.</td>
                </tr>
              ) : visibleRows.map((row) => (
                <tr key={row.inventoryId} className="text-center">
                  <td className="font-semibold">#{row.inventoryId}</td>
                  <td className="font-medium">{row.flavor}</td>
                  <td>{row.branch}</td>
                  <td>
                    <span className={`badge badge-sm ${statusBadgeClass(row.status)}`}>
                      {statusLabel(row.status)}
                    </span>
                  </td>
                  <td>{formatPercent(row.fraction)}</td>
                  <td className="font-semibold">{row.ballsSold}</td>
                  <td>{row.salesCount}</td>
                  <td>{formatNumber(row.estimatedBalls, 0)}</td>
                  <td>{formatNumber(row.remainingBalls, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {rows.length > ITEMS_PER_PAGE && (
        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            className="btn btn-secondary w-auto rounded-lg disabled:opacity-50"
            onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
            disabled={safePage === 1}
          >
            Anterior
          </button>
          <span className="text-sm sm:text-base">
            Página {safePage} de {totalPages}
          </span>
          <button
            type="button"
            className="btn btn-secondary w-auto rounded-lg disabled:opacity-50"
            onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
            disabled={safePage === totalPages}
          >
            Siguiente
          </button>
        </div>
      )}

      <div className="mt-6 flex flex-wrap justify-between gap-3">
        <button type="button" className="btn btn-outline btn-error" onClick={openPdfDialog}>
          <PdfIcon className="h-5 w-5 text-current" />
          Exportar a PDF
        </button>
        <button type="button" className="btn btn-outline btn-success" onClick={exportToExcel}>
          <ExcelIcon className="h-5 w-5 text-current" />
          Exportar a Excel
        </button>
      </div>

      <PdfExportDialog
        open={pdfDialogOpen}
        title="Bolas por cilindro"
        groups={PDF_GROUPS}
        selected={pdfColumns}
        onChange={setPdfColumns}
        onCancel={() => {
          if (!pdfBusy) setPdfDialogOpen(false);
        }}
        onConfirm={generatePDF}
        busy={pdfBusy}
      />
    </div>
  );
}
