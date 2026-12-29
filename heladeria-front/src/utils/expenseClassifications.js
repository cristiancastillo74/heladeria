export const EXPENSE_CLASSIFICATIONS = [
  { value: 'SALARIOS', label: 'Salarios' },
  { value: 'PAGOS', label: 'Pagos' },
  { value: 'PRODUCTO', label: 'Producto' },
  { value: 'OTROS', label: 'Otros' }
];

export const expenseClassificationLabel = (value) => {
  if (!value) return '—';
  const normalized = String(value).trim().toLowerCase();
  const match = EXPENSE_CLASSIFICATIONS.find(
    (option) => option.value.toLowerCase() === normalized || option.label.toLowerCase() === normalized
  );
  return match?.label || String(value);
};
