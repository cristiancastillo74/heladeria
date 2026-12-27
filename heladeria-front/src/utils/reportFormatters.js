const FRACTION_DENOMINATORS = [2, 4, 8, 3, 6, 12, 16];

const greatestCommonDivisor = (a, b) => {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const remainder = x % y;
    x = y;
    y = remainder;
  }
  return x || 1;
};

export const formatQuantity = (value) => {
  if (value === null || value === undefined || value === '') return '';
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return String(value);
  if (Math.abs(numeric - Math.round(numeric)) < 1e-9) {
    return String(Math.round(numeric));
  }

  const sign = numeric < 0 ? '-' : '';
  const absolute = Math.abs(numeric);
  let whole = Math.floor(absolute);
  const fractional = absolute - whole;
  const tolerance = 1e-4;
  let best = null;

  for (const denominator of FRACTION_DENOMINATORS) {
    const numerator = Math.round(fractional * denominator);
    const difference = Math.abs(fractional - numerator / denominator);
    if (difference <= tolerance
      && (!best || difference < best.difference
        || (Math.abs(difference - best.difference) < 1e-12 && denominator < best.denominator))) {
      best = { numerator, denominator, difference };
    }
  }

  if (!best) {
    const rounded = Number(absolute.toFixed(2));
    return `${sign}${rounded}`;
  }

  let numerator = best.numerator;
  const denominator = best.denominator;
  if (numerator >= denominator) {
    whole += Math.floor(numerator / denominator);
    numerator %= denominator;
  }
  if (numerator === 0) return `${sign}${whole}`;

  const divisor = greatestCommonDivisor(numerator, denominator);
  const fraction = `${numerator / divisor}/${denominator / divisor}`;
  if (whole === 0) return `${sign}${fraction}`;
  return `${sign}${whole} y ${fraction}`;
};

export const formatUnitOfMeasure = (value, fallback = 'unidad') => {
  const text = String(value ?? '').trim();
  return text || fallback;
};
