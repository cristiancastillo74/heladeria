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
  { key: 'date', label: 'Fecha', value: (row) => row.date },
  { key: 'product', label: 'Producto', value: (row) => row.product },
  { key: 'quantity', label: 'Cantidad', value: (row) => row.quantity },
  { key: 'branch', label: 'Sucursal', value: (row) => row.branch },
  { key: 'user', label: 'Usuario', value: (row) => row.user },
  { key: 'total', label: 'Total', value: (row) => `$${Number(row.total || 0).toFixed(2)}` }
];
const DEFAULT_PDF_COLUMNS = PDF_COLUMNS.map((column) => column.key);

export default function SalesReport() {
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

  const [data, setData] = useState([]);
  const [totalAmount, setTotalAmount] = useState(0);
  const [startDate, setStartDate] = useState(formatForInput(firstDayOfMonth));
  const [endDate, setEndDate] = useState(formatForInput(today));
  const [branchId, setBranchId] = useState('');
  const [pdfDialogOpen, setPdfDialogOpen] = useState(false);
  const [pdfColumns, setPdfColumns] = useState(DEFAULT_PDF_COLUMNS);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  useLoadingEffect(loading, 'Cargando reporte de ventas...');

  // Paginación
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Función para calcular los elementos visibles en la página actual
  const getCurrentData = () => {
    return data.content || []; // Devuelve el contenido paginado
  };

  // Cambiar de página
  const goToNextPage = () => {
    if (currentPage < totalPages) setCurrentPage(currentPage + 1);
  };

  const goToPreviousPage = () => {
    if (currentPage > 1) setCurrentPage(currentPage - 1);
  };

  const totalPages = Math.ceil(data.totalElements / itemsPerPage);  // Total de páginas

  const fetchReport = async () => {
  setLoading(true);
  try {
    // Obtener ventas paginadas
    const res = await axios.get(`${API_URL}/api/reports/sales`, {
      params: {
        startDate,
        endDate,
        branchId: branchId || undefined,
        page: currentPage - 1,
        size: itemsPerPage
      },
    });

    setData(res.data);

    // Obtener total del período
    const totalRes = await axios.get(`${API_URL}/api/reports/sales/total`, {
      params: {
        startDate: `${startDate}T00:00:00`,
        endDate: `${endDate}T23:59:59`,
        branchId: branchId || undefined,
      },
    });

    setTotalAmount(totalRes.data);
  } catch (err) {
    console.error("Error fetching report", err);
  } finally {
    setLoading(false);
  }
};

  useEffect(() => {
    fetchReport();
  }, [currentPage, branchId]);



const openPdfDialog = () => {
  if (!data.totalElements || data.totalElements === 0) {
    showAlert({ title: 'Sin datos', message: 'No hay datos para exportar.', variant: 'info' });
    return;
  }
  setPdfDialogOpen(true);
};

const generatePDF = async () => {
  if (!data.totalElements || data.totalElements === 0) {
    showAlert({ title: 'Sin datos', message: 'No hay datos para exportar.', variant: 'info' });
    return;
  }
  setPdfBusy(true);

  try {
    const doc = new jsPDF("p", "mm", "a4");
    const firstBranch = data.content && data.content.length > 0 ? data.content[0].branch : "Sucursal no especificada";
    const headerStartY = await drawReportHeader(doc, {
      branding,
      title: 'Reporte de Ventas',
      subtitleLines: [`Sucursal: ${firstBranch}`, `Periodo: ${startDate} a ${endDate}`]
    });

    // === Datos ===
    let totalAmountSum = 0;
    const totalPages = Math.ceil(data.totalElements / itemsPerPage);

    const requests = Array.from({ length: totalPages }, (_, page) =>
      axios.get(`${API_URL}/api/reports/sales`, {
        params: { startDate, endDate, branchId: branchId || undefined, page, size: itemsPerPage },
      })
    );

    const responses = await Promise.all(requests);
    const rows = [];
    responses.forEach((res) => {
      res.data.content.forEach((row) => {
        rows.push(row);
        totalAmountSum += Number(row.total || 0);
      });
    });

    rows.sort((a, b) => new Date(a.date) - new Date(b.date));
    const { visibleColumns, head, body } = buildPdfTable(PDF_COLUMNS, pdfColumns, rows);
    if (visibleColumns.length) {
      body.push(visibleColumns.map((column, index) => {
        if (column.key === 'total') return `$${totalAmountSum.toFixed(2)}`;
        return index === 0 ? 'TOTAL' : '';
      }));
    }

    doc.autoTable({
      startY: headerStartY,
      head,
      body,
      styles: { fontSize: 9, halign: "center", valign: "middle" },
      headStyles: { fillColor: [41, 128, 185], textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [245, 245, 245] },
      theme: "grid",
    });

    drawReportFooter(doc, 'Generado automáticamente por el sistema de ventas');
    doc.save(`reporte_ventas_${startDate}_a_${endDate}.pdf`);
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
  const allData = [];
  const totalPages = Math.ceil(data.totalElements / itemsPerPage);

  for (let page = 0; page < totalPages; page++) {
    axios.get(`${API_URL}/api/reports/sales`, {
      params: {
        startDate,
        endDate,
        branchId: branchId || undefined,
        page,
        size: itemsPerPage,
      }
    }).then(res => {
      const pageData = res.data.content.map((r) => ({
        Fecha: r.date,
        Producto: r.product,
        Cantidad: r.quantity,
        Total: r.total.toFixed(2),
        Sucursal: r.branch,
        Usuario: r.user,
      }));

      allData.push(...pageData);

      if (allData.length >= data.totalElements) {
        // Ordenamos los datos por la fecha (de forma ascendente)
        allData.sort((a, b) => new Date(a.Fecha) - new Date(b.Fecha));  // Asegúrate de que "Fecha" esté en el formato correcto

        const ws = XLSX.utils.json_to_sheet(allData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Sales Report");

        // Descargar el archivo Excel con todos los datos ordenados
        XLSX.writeFile(wb, "sales_report.xlsx");
      }
    }).catch(err => console.error('Error fetching data for page ' + page, err));
  }
};


  return (
    <div className="p-6">
      <h1 className="text-3xl font-bold text-center mb-6 text-primary">📊 Reporte de Ventas</h1>

      {/* Filtro de fechas */}
      <div className="card shadow-lg p-4 mb-6 rounded-xl bg-base-100">
        <h2 className="text-xl font-semibold text-center mb-4">Filtro de Fechas</h2>
        <div className="flex justify-between gap-4">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="input input-bordered w-full rounded-lg border-2 border-primary focus:ring-2 focus:ring-primary transition-all"
          />
          <BranchFilter value={branchId} onChange={(value) => { setBranchId(value); setCurrentPage(1); }} />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="input input-bordered w-full rounded-lg border-2 border-primary focus:ring-2 focus:ring-primary transition-all"
          />
          <button 
            onClick={fetchReport} 
            className="btn btn-primary w-auto rounded-lg shadow-md hover:shadow-lg transition-all"
          >
            Filtrar
          </button>
        </div>
      </div>

      {/* Tabla de ventas */}
      <div className="overflow-x-auto rounded-xl border border-base-300 bg-base-100 shadow-sm">
        <table className="table table-zebra w-full">
          <thead>
            <tr className="bg-primary text-white">
              <th className="text-center">Fecha</th>
              <th className="text-center">Producto</th>
              <th className="text-center">Cantidad</th>
              <th className="text-center">Total ($)</th>
              <th className="text-center">Sucursal</th>
              <th className="text-center">Usuario</th>
            </tr>
          </thead>
          <tbody>
            {getCurrentData().map((r, idx) => (
              <tr key={idx}>
                <td className="text-center">{r.date}</td>
                <td className="text-center">{r.product}</td>
                <td className="text-center">{r.quantity}</td>
                <td className="text-center">${r.total.toFixed(2)}</td>
                <td className="text-center">{r.branch}</td>
                <td className="text-center">{r.user}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Total del período */}
      {data.content && data.content.length > 0 && (
        <div className="text-right text-lg font-bold mt-6 text-accent">
          <span className="text-primary">Total del período (todas las ventas):</span> ${parseFloat(totalAmount).toFixed(2)}
        </div>
      )}

      {/* Paginación */}
      {data.content && data.content.length > 0 && (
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
        title="Reporte de ventas"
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
