export const clampInt = (value, min, max) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) {
    return min;
  }
  if (parsed < min) return min;
  if (parsed > max) return max;
  return parsed;
};

export const toCentsFromSqIn = (size, rateCentsPerSqIn) => {
  const w = Number(size?.w) || 0;
  const h = Number(size?.h) || 0;
  const rate = Number(rateCentsPerSqIn) || 0;
  const area = Math.max(0, w * h);
  // Round explicitly to the nearest cent-equivalent integer.
  return Math.max(0, Math.round(area * rate));
};

export const formatMoney = (cents, currency = 'USD') => {
  const safeCents = Math.round(Number(cents) || 0);
  const amount = safeCents / 100;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
};
