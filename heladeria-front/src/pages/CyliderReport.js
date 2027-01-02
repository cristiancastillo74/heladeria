import { useEffect, useState } from "react";
import axios from "axios";
import * as XLSX from "xlsx"; // Importa xlsx
import { jsPDF } from 'jspdf';  // Importar jsPDF correctamente
import 'jspdf-autotable';       // Importar autoTable
import { ExcelIcon, PdfIcon } from "../assets/icons";
import BranchFilter from '../component/BranchFilter';
import PdfExportDialog from '../component/PdfExportDialog';
import { API_URL } from '../config/api';
import { showAlert } from "../component/DialogHost";
import { useBranding } from '../context/BrandingContext';
import { useLoadingEffect } from '../context/LoadingContext';
import { buildPdfTable, drawReportFooter, drawReportHeader } from '../utils/pdfReport';

const PDF_COLUMNS = [
  { key: 'flavor', label: 'Producto', value: (row) => row.flavor },
  { key: 'status', label: 'Categoría', value: (row) => row.status },
  { key: 'fraction', label: 'Stock', value: (row) => `${row.fraction * 100}%` },
  { key: 'branch', label: 'Sucursal', value: (row) => row.branch }
];
const DEFAULT_PDF_COLUMNS = PDF_COLUMNS.map((column) => column.key);

export default function CylinderReport() {
  const { branding } = useBranding();
  const [data, setData]                 = useState([]);
  const [totalAmount, setTotalAmount]   = useState(0);
  const [branchId, setBranchId]         = useState('');
  const [pdfDialogOpen, setPdfDialogOpen] = useState(false);
  const [pdfColumns, setPdfColumns]     = useState(DEFAULT_PDF_COLUMNS);
  const [pdfBusy, setPdfBusy]           = useState(false);
  const [loading, setLoading]           = useState(true);
  useLoadingEffect(loading, 'Cargando reporte de cilindros...');
  //const [startDate, setStartDate]       = useState("2025-10-01");
  //const [endDate, setEndDate]           = useState("2025-10-21");
  // Paginación
  const [currentPage, setCurrentPage]   = useState(1);
  const itemsPerPage                    = 10;

  // Función para calcular los elementos visibles en la página actual
  const getCurrentData = () => {
  const start = (currentPage - 1) * itemsPerPage;
  const end = start + itemsPerPage;
  return Array.isArray(data) ? data.slice(start, end) : data.content || [];
};



  // Cambiar de página
  const goToNextPage = () => {
    if (currentPage < totalPages) setCurrentPage(currentPage + 1);
  };

  const goToPreviousPage = () => {
    if (currentPage > 1) setCurrentPage(currentPage - 1);
  };

  const totalPages = Math.ceil((data.length || 0) / itemsPerPage);

  const fetchReport = async () => {
  setLoading(true);
  try {
    const res = await axios.get(`${API_URL}/api/reports/inventory/cylinders`, {
      params: { branchId: branchId || undefined }
    });
    console.log("✅ Datos recibidos:", res.data);
    setData(res.data); // res.data es un array
  } catch (err) {
    console.error("Error fetching report", err);
  } finally {
    setLoading(false);
  }
};


  useEffect(() => {
    fetchReport();
  }, [branchId]);



const openPdfDialog = () => {
  const rows = Array.isArray(data) ? data : data.content || [];
  if (!rows.length) {
    showAlert({ title: 'Sin datos', message: 'No hay datos para exportar.', variant: 'info' });
    return;
  }
  setPdfDialogOpen(true);
};

const generatePDF = async () => {
  const rows = Array.isArray(data) ? data : data.content || [];
  if (!rows.length) {
    showAlert({ title: 'Sin datos', message: 'No hay datos para exportar.', variant: 'info' });
    return;
  }
  setPdfBusy(true);

  try {
    const doc = new jsPDF("p", "mm", "a4");
    const firstBranch = rows.length > 0 ? rows[0].branch : "Sucursal no especificada";
    const today = new Date().toLocaleDateString("es-ES", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    const headerStartY = await drawReportHeader(doc, {
      branding,
      title: 'Reporte de Inventario de Helados',
      subtitleLines: [`Sucursal: ${firstBranch}`, `Emitido: ${today}`]
    });

    // === Datos ===
    const { head, body } = buildPdfTable(PDF_COLUMNS, pdfColumns, rows);

    doc.autoTable({
      startY: headerStartY,
      head,
      body,
      styles: { fontSize: 9, halign: "center", valign: "middle" },
      headStyles: { fillColor: [41, 128, 185], textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [245, 245, 245] },
      theme: "grid",
    });

    drawReportFooter(doc, 'Generado automáticamente por el sistema de inventarios');
    doc.save(`reporte_inventario_cylinders.pdf`);
    setPdfDialogOpen(false);
  } catch (err) {
    console.error("❌ Error al generar PDF:", err);
    showAlert({
      title: 'Error al generar PDF',
      message: 'Ocurrió un error al generar el PDF. Revisa la consola para más detalles.',
      variant: 'error'
    });
  } finally {
    setPdfBusy(false);
  }
};







  // Función para exportar a Excel
  const exportToExcel = () => {
  // Normalizamos los datos (por si luego cambias la estructura)
  const rows = Array.isArray(data) ? data : data.content || [];

  if (!rows.length) {
    showAlert({ title: 'Sin datos', message: 'No hay datos para exportar.', variant: 'info' });
    return;
  }

  // Prepara los datos para Excel
  const excelData = rows.map((r) => ({
    Producto: r.flavor,
    Categoria: r.status,
    Stock: r.fraction,
    Sucursal: r.branch,
  }));

  // Crea hoja y libro
  const ws = XLSX.utils.json_to_sheet(excelData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Inventario");

  // Guarda el archivo
  XLSX.writeFile(wb, "reporte_inventario_cylinders.xlsx");

  console.log("✅ Excel generado correctamente.");
};



  return (
    <div className="p-6">
      <h1 className="text-3xl font-bold text-center mb-6 text-primary">📊 Reporte de Inventario de Helados</h1>

      {/* Filtro de fechas */}
      <div className="card shadow-lg p-4 mb-6 rounded-xl bg-base-100">
        <h2 className="text-xl font-semibold text-center mb-4">Inventario de Helados</h2>
        <BranchFilter value={branchId} onChange={(value) => { setBranchId(value); setCurrentPage(1); }} />
      </div>

      {/* Tabla de inventario */}
      <div className="overflow-x-auto rounded-xl border border-base-300 bg-base-100 shadow-sm">
        <table className="table table-zebra w-full">
          <thead>
            <tr className="bg-primary text-white">
              <th className="text-center">Helado</th>
              <th className="text-center">Estado</th>
              <th className="text-center">cantidad (%)</th>
              <th className="text-center">Sucursal</th>
            </tr>
          </thead>
          <tbody>
            {getCurrentData().map((r, idx) => (
              <tr key={idx}>
                <td className="text-center">{r.flavor}</td>
                <td className="text-center">{r.status}</td>
                <td className="text-center">{r.fraction * 100} %</td>
                <td className="text-center">{r.branch}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>


      {/* Paginación */}
      {data.length > itemsPerPage && (
        <div className="flex justify-between items-center mt-6">
          <button 
            onClick={goToPreviousPage} 
            className="btn btn-secondary w-auto rounded-lg disabled:opacity-50"
            disabled={currentPage === 1}
          >
            Anterior
          </button>
          <span className="text-lg">
            Página {currentPage} de {totalPages}
          </span>
          <button 
            onClick={goToNextPage} 
            className="btn btn-secondary w-auto rounded-lg disabled:opacity-50"
            disabled={currentPage === totalPages}
          >
            Siguiente
          </button>
        </div>
      )}

      {/* Botones de exportación */}
      <div className="flex justify-between mt-6">
        <button className="btn btn-outline btn-error" onClick={openPdfDialog}>
          <PdfIcon className="w-5 h-5 text-current " />
          Exportar a PDF</button>
        <button className='btn btn-outline btn-success' onClick={exportToExcel}>
          <ExcelIcon className="w-5 h-5 text-current " />
         Exportar a Excel </button>
      </div>

      <PdfExportDialog
        open={pdfDialogOpen}
        title="Inventario de helados"
        groups={[{ columns: PDF_COLUMNS }]}
        selected={pdfColumns}
        onChange={setPdfColumns}
        onCancel={() => { if (!pdfBusy) setPdfDialogOpen(false); }}
        onConfirm={generatePDF}
        busy={pdfBusy}
      />
    </div>
  );
}
