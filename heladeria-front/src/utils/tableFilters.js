export const normalizeText = (value) =>
  String(value ?? '').trim().toLocaleLowerCase('es');

export const matchesText = (value, query) => {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return true;
  return normalizeText(value).includes(normalizedQuery);
};

export const matchesOption = (value, query) => {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return true;
  return normalizeText(value) === normalizedQuery;
};

export const matchesNumber = (value, query, tolerance = 0.005) => {
  const normalizedQuery = String(query ?? '').trim();
  if (!normalizedQuery) return true;
  const target = Number(normalizedQuery);
  const actual = Number(value);
  if (!Number.isFinite(target) || !Number.isFinite(actual)) return false;
  return Math.abs(actual - target) <= tolerance;
};

export const toLocalDateKey = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

export const matchesDate = (value, query) => {
  const normalizedQuery = String(query ?? '').trim();
  if (!normalizedQuery) return true;
  return toLocalDateKey(value) === normalizedQuery;
};
