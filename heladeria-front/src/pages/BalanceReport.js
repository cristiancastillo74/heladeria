import React, { useEffect, useState } from "react";
import Card from '../component/ui/Card';
import Button from '../component/ui/Button';
import Input from '../component/ui/Input';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell, Legend } from "recharts";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import logo from "../assets/imagenes/logo.jpeg"; // ✅ tu import
import { PdfIcon } from "../assets/icons";
import axios from "axios";
import BranchFilter from '../component/BranchFilter';
import { API_URL } from '../config/api';
import { showAlert } from "../component/DialogHost";

export default function BalanceReport() {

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
      setReport({ ...response.data, includeFixedExpenses });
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
  const pageWidth = pdf.internal.pageSize.getWidth();
  let yPosition = 10;

  // Logo
  if (logo) {
    pdf.addImage(logo, "PNG", pageWidth / 2 - 20, yPosition, 35, 35);
    yPosition += 40;
  }

  pdf.setFontSize(18);
  pdf.text("Reporte de Balance", pageWidth / 2, yPosition, { align: "center" });
  yPosition += 10;

  pdf.setFontSize(12);
  pdf.text(`Desde: ${startDate}  Hasta: ${endDate}`, pageWidth / 2, yPosition, { align: "center" });
  pdf.text(`Gastos fijos: ${report.includeFixedExpenses ? "Incluidos" : "Excluidos"}`, pageWidth / 2, yPosition + 6, { align: "center" });
  yPosition += 16;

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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Card className="p-4 text-center">
              <h2 className="text-gray-500 text-sm">Ventas Totales</h2>
              <p className="text-xl font-bold text-primary">${report.totalSale.toFixed(2)}</p>
            </Card>
            <Card className="p-4 text-center">
              <h2 className="text-gray-500 text-sm">Ventas con Tarjeta</h2>
              <p className="text-xl font-bold text-primary">${(report.cardSales ?? 0).toFixed(2)}</p>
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

            <Card className="col-span-1 w-full p-4 text-center sm:col-span-2 lg:col-span-3 xl:col-span-6">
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
        </div>
        
      )}
    </div>
  );
}
