import { CONFIG } from './config.js';
import { clampInt } from './money.js';
import { normalizePrintSrc } from './data.js';
import { reportError } from './errors.js';

const MAX_QTY = 99;
const cartMap = new Map();
let hasLoaded = false;

const normalizeSizeLabel = (label, w, h) => {
  if (typeof label === 'string' && label.trim()) {
    return label.replace(/\s*[xX]\s*/g, '×').trim();
  }
  if (w > 0 && h > 0) {
    return `${w}×${h}`;
  }
  return '';
};

const parseSizeFromString = (value) => {
  if (typeof value !== 'string') {
    return { w: 0, h: 0, label: '' };
  }

  const match = value.match(/(\d+)\s*[xX×]\s*(\d+)/);
  const w = Number(match?.[1]) || 0;
  const h = Number(match?.[2]) || 0;
  return {
    w,
    h,
    label: normalizeSizeLabel(value, w, h),
  };
};

const normalizeSize = (size) => {
  if (!size) return { w: 0, h: 0, label: '' };

  if (typeof size === 'string') {
    return parseSizeFromString(size);
  }

  const w = Number(size.w) || 0;
  const h = Number(size.h) || 0;
  return {
    w,
    h,
    label: normalizeSizeLabel(size.label, w, h),
  };
};

const normalizeUnitPriceCents = (item) => {
  const provided = Number(item?.unit_price_cents);
  if (Number.isFinite(provided)) {
    return Math.max(0, Math.round(provided));
  }

  const legacyPrice = Number(item?.price);
  if (Number.isFinite(legacyPrice)) {
    return Math.max(0, Math.round(legacyPrice * 100));
  }

  return 0;
};

const toKey = (item) => `${item.id || ''}|${item.size?.label || ''}`;

const normalizeItem = (item) => {
  const size = normalizeSize(item?.size);
  const normalized = {
    id: typeof item?.id === 'string' ? item.id.trim() : '',
    title: typeof item?.title === 'string' ? item.title : '',
    src: normalizePrintSrc(item?.src || ''),
    size,
    unit_price_cents: normalizeUnitPriceCents(item),
    qty: clampInt(item?.qty ?? 1, 1, MAX_QTY),
  };

  if (!normalized.size.label && normalized.size.w && normalized.size.h) {
    normalized.size.label = `${normalized.size.w}×${normalized.size.h}`;
  }

  return normalized;
};

const getSerializableItems = () => {
  return Array.from(cartMap.values()).map((item) => ({ ...item }));
};

const dispatchCartChanged = () => {
  try {
    window.dispatchEvent(new CustomEvent('cart:changed', { detail: getState() }));
  } catch (_error) {
    // Ignore dispatch failures.
  }
};

const writeStorage = () => {
  try {
    localStorage.setItem(CONFIG.STORAGE_KEY_CART, JSON.stringify(getSerializableItems()));
  } catch (err) {
    reportError(err, { page: 'cart-store', action: 'save' });
  }
};

const replaceItems = (items) => {
  cartMap.clear();

  (Array.isArray(items) ? items : []).forEach((rawItem) => {
    const item = normalizeItem(rawItem);
    if (!item.id) return;

    const key = toKey(item);
    if (!key) return;

    const existing = cartMap.get(key);
    if (existing) {
      existing.qty = clampInt(existing.qty + item.qty, 1, MAX_QTY);
      return;
    }

    cartMap.set(key, item);
  });
};

export const load = () => {
  let parsed = [];
  try {
    const raw = localStorage.getItem(CONFIG.STORAGE_KEY_CART);
    const payload = raw ? JSON.parse(raw) : [];
    parsed = Array.isArray(payload) ? payload : [];
  } catch (err) {
    reportError(err, { page: 'cart-store', action: 'load' });
  }

  replaceItems(parsed);
  hasLoaded = true;
  return getState();
};

export const save = () => {
  if (!hasLoaded) load();
  writeStorage();
  return getState();
};

export const getState = () => {
  if (!hasLoaded) load();

  const items = Array.from(cartMap.entries()).map(([key, item]) => ({
    key,
    ...item,
  }));

  const subtotal_cents = items.reduce(
    (sum, item) => sum + item.unit_price_cents * (Number(item.qty) || 0),
    0
  );

  return { items, subtotal_cents };
};

export const addItem = (item) => {
  if (!hasLoaded) load();

  const normalized = normalizeItem(item);
  if (!normalized.id) return getState();

  const key = toKey(normalized);
  const existing = cartMap.get(key);
  if (existing) {
    existing.qty = clampInt(existing.qty + normalized.qty, 1, MAX_QTY);
  } else {
    cartMap.set(key, normalized);
  }

  save();
  dispatchCartChanged();
  return getState();
};

export const removeKey = (key) => {
  if (!hasLoaded) load();
  cartMap.delete(key);
  save();
  dispatchCartChanged();
  return getState();
};

export const setQty = (key, qty) => {
  if (!hasLoaded) load();
  const existing = cartMap.get(key);
  if (!existing) return getState();

  const nextQty = clampInt(qty, 0, MAX_QTY);
  if (nextQty <= 0) {
    cartMap.delete(key);
  } else {
    existing.qty = nextQty;
  }

  save();
  dispatchCartChanged();
  return getState();
};

export const inc = (key) => {
  const item = cartMap.get(key);
  if (!item) return getState();
  return setQty(key, (Number(item.qty) || 1) + 1);
};

export const dec = (key) => {
  const item = cartMap.get(key);
  if (!item) return getState();
  return setQty(key, (Number(item.qty) || 1) - 1);
};

export const clear = () => {
  if (!hasLoaded) load();
  cartMap.clear();
  save();
  dispatchCartChanged();
  return getState();
};

export const onCartChanged = (fn) => {
  if (typeof fn !== 'function') return () => {};

  const listener = (event) => {
    fn(event?.detail || getState());
  };

  window.addEventListener('cart:changed', listener);
  return () => window.removeEventListener('cart:changed', listener);
};

const setItems = (items) => {
  replaceItems(items);
  save();
  dispatchCartChanged();
  return getState();
};

const getCount = () => {
  const state = getState();
  return state.items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
};

const getCart = () => getState();

const updateItemQty = (key, delta) => {
  if (!key) return getState();
  if (delta > 0) return inc(key);
  if (delta < 0) return dec(key);
  return getState();
};

if (typeof window !== 'undefined') {
  const emitLegacyRender = () => {
    dispatchCartChanged();
    return getState();
  };

  window.Cart = {
    load,
    save,
    getState,
    getCart,
    getItems: () => getState().items,
    setItems,
    getCount,
    addItem,
    removeKey,
    setQty,
    inc,
    dec,
    clear,
    updateItemQty,
    updateBadge: emitLegacyRender,
    renderMiniCart: emitLegacyRender,
    renderCheckout: emitLegacyRender,
  };

  window.addEventListener('storage', (event) => {
    if (event.key !== CONFIG.STORAGE_KEY_CART) return;
    load();
    dispatchCartChanged();
  });
}

load();
