import { formatUnitOfMeasure } from './reportFormatters';

export const ORDER_REPORT_SECTIONS = [
  { key: 'cylinders', title: 'Cilindros' },
  { key: 'halfCylinders', title: 'Medios cilindros' },
  { key: 'others', title: 'Otros' }
];

const numericUnitPrice = (value) => {
  if (value === null || value === undefined || value === '') return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const splitOrderItem = (item, orderType) => {
  const quantity = Number(item?.quantity);
  const hasNumericQuantity = Number.isFinite(quantity) && quantity > 0;
  const unitPrice = numericUnitPrice(item?.unitPrice);

  if (orderType === 'ICE_CREAM') {
    if (!hasNumericQuantity) {
      return [{
        ...item,
        section: 'cylinders',
        unit: formatUnitOfMeasure(item?.unit, 'cilindro'),
        unitPrice,
        quantity: item?.quantity
      }];
    }

    const whole = Math.floor(quantity + 1e-9);
    const remainder = Math.max(0, quantity - whole);
    const rows = [];

    if (whole > 0) {
      rows.push({
        ...item,
        section: 'cylinders',
        unit: 'cilindro',
        quantity: whole,
        unitPrice
      });
    }

    if (remainder > 1e-9) {
      rows.push({
        ...item,
        section: 'halfCylinders',
        unit: 'medio cilindro',
        quantity: remainder * 2,
        unitPrice: unitPrice / 2
      });
    }

    return rows.length ? rows : [{
      ...item,
      section: 'cylinders',
      unit: 'cilindro',
      quantity: 0,
      unitPrice
    }];
  }

  return [{
    ...item,
    section: 'others',
    unit: formatUnitOfMeasure(item?.unit, 'unidad'),
    quantity: item?.quantity,
    unitPrice
  }];
};

export const groupOrderReportSections = (rows) => (
  ORDER_REPORT_SECTIONS
    .map((section) => ({
      ...section,
      rows: (rows || []).filter((row) => row.section === section.key)
    }))
    .filter((section) => section.rows.length > 0)
);

export const buildOrderReportSections = (items, orderType) => {
  const rows = (items || []).flatMap((item) => splitOrderItem(item, orderType));
  return groupOrderReportSections(rows);
};
