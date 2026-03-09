import { CONFIG } from './config.js';

const createOrderId = () => {
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  return `ds_${stamp}_${rand}`;
};

const normalizeCartItems = (items) => {
  if (!Array.isArray(items)) return [];

  return items.map((item) => {
    const qty = Math.max(1, Number.parseInt(item?.qty, 10) || 1);
    const unit = Math.max(0, Math.round(Number(item?.unit_price_cents) || 0));

    return {
      id: item?.id || '',
      title: item?.title || '',
      src: item?.src || '',
      size: item?.size || { w: 0, h: 0, label: '' },
      unit_price_cents: unit,
      qty,
      line_total_cents: unit * qty,
    };
  });
};

export const createOrderFromCartAndForm = (cartState, formData = {}) => {
  const items = normalizeCartItems(cartState?.items || []);
  const subtotal = items.reduce((sum, item) => sum + item.line_total_cents, 0);

  return {
    order_id: createOrderId(),
    created_at: new Date().toISOString(),
    currency: CONFIG.DEFAULT_CURRENCY,
    items,
    subtotal_cents: subtotal,
    customer: {
      name: formData.name || '',
      email: formData.email || '',
      phone: formData.phone || '',
    },
    shipping: {
      address1: formData.address1 || '',
      address2: formData.address2 || '',
      city: formData.city || '',
      state: formData.state || '',
      zip: formData.zip || '',
      country: formData.country || 'US',
      method: formData.method || '',
    },
    notes: formData.notes || '',
  };
};
