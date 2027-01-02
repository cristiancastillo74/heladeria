export const PAYMENT_METHOD = {
  CASH: 'CASH',
  CARD: 'CARD',
  TRANSFER: 'TRANSFER'
};

export const PAYMENT_METHOD_OPTIONS = [
  { value: PAYMENT_METHOD.CASH, label: 'Efectivo' },
  { value: PAYMENT_METHOD.CARD, label: 'Tarjeta' },
  { value: PAYMENT_METHOD.TRANSFER, label: 'Transferencia' }
];

export const getSalePaymentMethod = (sale) => {
  if (!sale) return PAYMENT_METHOD.CASH;
  const method = typeof sale === 'string' ? sale.trim().toUpperCase() : '';
  if (method === PAYMENT_METHOD.TRANSFER || method === 'TRANSFERENCIA') {
    return PAYMENT_METHOD.TRANSFER;
  }
  if (method === PAYMENT_METHOD.CARD || method === 'TARJETA') {
    return PAYMENT_METHOD.CARD;
  }
  if (method === PAYMENT_METHOD.CASH || method === 'EFECTIVO') {
    return PAYMENT_METHOD.CASH;
  }
  if (sale.transferPayment === true || String(sale.paymentMethod || '').toUpperCase() === PAYMENT_METHOD.TRANSFER) {
    return PAYMENT_METHOD.TRANSFER;
  }
  if (sale.cardPayment === true || String(sale.paymentMethod || '').toUpperCase() === PAYMENT_METHOD.CARD) {
    return PAYMENT_METHOD.CARD;
  }
  return PAYMENT_METHOD.CASH;
};

export const getPaymentMethodLabel = (saleOrMethod) => {
  const method = getSalePaymentMethod(saleOrMethod);
  if (method === PAYMENT_METHOD.TRANSFER) return 'Transferencia';
  if (method === PAYMENT_METHOD.CARD) return 'Tarjeta';
  return 'Efectivo';
};

export const isElectronicPayment = (saleOrMethod) => {
  const method = getSalePaymentMethod(saleOrMethod);
  return method === PAYMENT_METHOD.CARD || method === PAYMENT_METHOD.TRANSFER;
};

export const getPaymentMethodBadgeClass = (saleOrMethod) => {
  const method = getSalePaymentMethod(saleOrMethod);
  if (method === PAYMENT_METHOD.TRANSFER) return 'badge-secondary';
  if (method === PAYMENT_METHOD.CARD) return 'badge-primary';
  return 'badge-ghost';
};
