import { DEFAULT_LOGO_URL, brandImageSource } from './branding';

const rasterizeImageSource = (source) => new Promise((resolve, reject) => {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.onload = () => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth || image.width;
      canvas.height = image.naturalHeight || image.height;
      if (!canvas.width || !canvas.height) {
        reject(new Error('La imagen no tiene dimensiones válidas.'));
        return;
      }
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    } catch (error) {
      reject(error);
    }
  };
  image.onerror = () => reject(new Error('No se pudo interpretar la imagen.'));
  image.src = source;
});

const readBlobAsDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error || new Error('No se pudo leer la imagen.'));
  reader.readAsDataURL(blob);
});

export const imageSourceToDataUrl = async (src) => {
  if (!src) throw new Error('No hay imagen para cargar.');
  const textSource = String(src);
  const isNativePdfFormat = /^data:image\/(png|jpe?g);/i.test(textSource);
  if (textSource.startsWith('data:')) {
    return isNativePdfFormat ? textSource : rasterizeImageSource(textSource);
  }
  const absoluteUrl = new URL(textSource, window.location.origin).href;
  try {
    const response = await fetch(absoluteUrl, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`No se pudo cargar la imagen (${response.status}).`);
    const blob = await response.blob();
    const dataUrl = await readBlobAsDataUrl(blob);
    return /^data:image\/(png|jpe?g);/i.test(dataUrl)
      ? dataUrl
      : rasterizeImageSource(dataUrl);
  } catch (fetchError) {
    try {
      return await rasterizeImageSource(absoluteUrl);
    } catch {
      throw fetchError;
    }
  }
};

export const loadBrandingLogo = async (branding) => {
  const candidates = [
    brandImageSource(branding?.sidebarIcon, DEFAULT_LOGO_URL),
    branding?.favicon,
    DEFAULT_LOGO_URL
  ].filter(Boolean);
  const uniqueCandidates = [...new Set(candidates)];
  for (const candidate of uniqueCandidates) {
    try {
      return await imageSourceToDataUrl(candidate);
    } catch {
      // Se intenta con el siguiente origen de imagen.
    }
  }
  return null;
};

const imageFormatFromDataUrl = (dataUrl) => {
  const value = String(dataUrl || '').toLowerCase();
  if (value.startsWith('data:image/jpeg') || value.startsWith('data:image/jpg')) return 'JPEG';
  return 'PNG';
};

export const drawReportHeader = async (doc, {
  branding,
  title,
  subtitleLines = [],
  margin = 14,
  logoSize = 18
} = {}) => {
  const pageWidth = doc.internal.pageSize.getWidth();
  const top = 10;
  const logo = await loadBrandingLogo(branding);

  if (logo) {
    try {
      doc.addImage(
        logo,
        imageFormatFromDataUrl(logo),
        margin,
        top,
        logoSize,
        logoSize
      );
    } catch {
      // El reporte continúa sin logo si la imagen no es compatible con jsPDF.
    }
  }

  const centerX = pageWidth / 2;
  const systemName = branding?.systemName || 'El Sin Rival';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(30, 41, 59);
  doc.text(systemName, centerX, top + 5, { align: 'center' });

  if (title) {
    doc.setFontSize(12);
    doc.text(title, centerX, top + 12, { align: 'center' });
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  let textY = top + 18;
  subtitleLines
    .filter((line) => line !== null && line !== undefined && String(line).trim() !== '')
    .forEach((line) => {
      doc.text(String(line), centerX, textY, { align: 'center' });
      textY += 5;
    });

  const lineY = Math.max(textY + 1, top + logoSize + 3);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(margin, lineY, pageWidth - margin, lineY);
  doc.setTextColor(0, 0, 0);
  doc.setLineWidth(0.2);
  return lineY + 5;
};

export const drawReportFooter = (doc, text, margin = 14) => {
  const pageCount = doc.internal.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const footerText = text || 'Generado automáticamente por el sistema';
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(footerText, margin, pageHeight - 8);
    doc.text(`Página ${page} de ${pageCount}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
  }
  doc.setTextColor(0, 0, 0);
};

export const buildPdfTable = (columns, selectedKeys, rows) => {
  const selected = new Set(selectedKeys || []);
  const visibleColumns = columns.filter((column) => selected.has(column.key));
  return {
    visibleColumns,
    head: [visibleColumns.map((column) => column.label)],
    body: rows.map((row) => visibleColumns.map((column) => (
      typeof column.value === 'function' ? column.value(row) : (row?.[column.key] ?? '')
    )))
  };
};

export const toPdfSelectionGroups = (columns) => [{ title: '', columns }];

export const drawPdfSections = (doc, {
  sections = [],
  columns = [],
  selectedKeys = [],
  startY,
  margin = 14,
  gap = 5,
  sectionTitleSize = 10,
  tableStyles = {},
  headStyles = {}
} = {}) => {
  const leftMargin = typeof margin === 'number' ? margin : margin.left;
  const pageHeight = doc.internal.pageSize.getHeight();
  const tableMargin = typeof margin === 'number'
    ? { left: margin, right: margin }
    : margin;
  let currentY = startY;
  let rendered = false;

  sections.forEach((section) => {
    const rows = section.rows || [];
    if (!rows.length) return;
    const { head, body } = buildPdfTable(columns, selectedKeys, rows);
    if (!head[0]?.length || !body.length) return;

    if (rendered) currentY += gap;
    if (currentY + 15 > pageHeight - 12) {
      doc.addPage();
      currentY = 18;
    }

    if (section.title) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(sectionTitleSize);
      doc.setTextColor(29, 106, 91);
      doc.text(section.title, leftMargin, currentY);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(0, 0, 0);
      currentY += 2.5;
    }

    doc.autoTable({
      startY: currentY,
      head,
      body,
      styles: tableStyles,
      headStyles,
      margin: tableMargin
    });
    currentY = doc.lastAutoTable.finalY;
    rendered = true;
  });

  return currentY;
};
