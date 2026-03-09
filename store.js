const {
  CONFIG: DS_CONFIG,
  toCentsFromSqIn,
  formatMoney,
  getPrints,
  getImageOrientation,
  getPrintById,
  getParamInt,
  getParamString,
  reportError,
  setStatusMessage,
  cartStore,
  getStoreConfig,
} = window.DSCore || {};
const APP_CONFIG = DS_CONFIG || window.CONFIG || {};

const printId = getParamString('id');
const galleryIndexParam = getParamInt('g');

const imgEl = document.querySelector('[data-store-image]');
const titleEl = document.querySelector('[data-store-title]');
const priceEl = document.querySelector('[data-store-price]');
const sizeWrap = document.querySelector('[data-size-options]');
const backLink = document.querySelector('.store-back');
const stageEl = document.querySelector('[data-room-stage]');
const addButton = document.querySelector('.store-add');
const storeConfigEl = document.querySelector('.store-config');

let selectedSize = null;
let selectedUnitPriceCents = 0;
let runtimeStoreConfig = {
  rateCentsPerSqIn: APP_CONFIG.RATE_CENTS_PER_SQIN,
  sizes: APP_CONFIG.SIZES,
};

const getStatusEl = () => {
  if (!storeConfigEl) return null;
  let status = storeConfigEl.querySelector('[data-store-status]');
  if (!status) {
    status = document.createElement('p');
    status.className = 'store-status';
    status.dataset.storeStatus = 'true';
    storeConfigEl.appendChild(status);
  }
  return status;
};

const updatePreviewScale = (size, sizes) => {
  if (!stageEl || !size || !Array.isArray(sizes) || sizes.length === 0) return;
  const maxArea = Math.max(...sizes.map((s) => s.w * s.h));
  const scale = Math.sqrt((size.w * size.h) / maxArea);
  stageEl.style.setProperty('--preview-scale', scale.toFixed(3));
};

const initDepthEffect = () => {
  if (!stageEl) return;
  if (stageEl.dataset.depthInit === 'true') return;
  stageEl.dataset.depthInit = 'true';

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) return;

  const setDepth = (xRatio, yRatio) => {
    stageEl.style.setProperty('--depth-rotate-y', `${(xRatio * 9).toFixed(2)}deg`);
    stageEl.style.setProperty('--depth-rotate-x', `${(-yRatio * 9).toFixed(2)}deg`);
    stageEl.style.setProperty('--depth-shift-x', `${(xRatio * 12).toFixed(2)}px`);
    stageEl.style.setProperty('--depth-shift-y', `${(yRatio * 9).toFixed(2)}px`);
  };

  const resetDepth = () => {
    stageEl.classList.remove('is-depth-active');
    setDepth(0, 0);
  };

  const onPointerMove = (event) => {
    const rect = stageEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const xRatio = (event.clientX - rect.left) / rect.width - 0.5;
    const yRatio = (event.clientY - rect.top) / rect.height - 0.5;
    stageEl.classList.add('is-depth-active');
    setDepth(xRatio, yRatio);
  };

  stageEl.addEventListener('pointerenter', onPointerMove);
  stageEl.addEventListener('pointermove', onPointerMove);
  stageEl.addEventListener('pointerleave', resetDepth);
  stageEl.addEventListener('pointercancel', resetDepth);
};

const sortSizesByArea = (sizes) => {
  return [...sizes].sort((a, b) => a.w * a.h - b.w * b.h);
};

const setSize = (size, btn, sizes) => {
  selectedSize = { w: size.w, h: size.h, label: size.label };
  selectedUnitPriceCents = toCentsFromSqIn(
    selectedSize,
    Number(runtimeStoreConfig?.rateCentsPerSqIn) || APP_CONFIG.RATE_CENTS_PER_SQIN
  );

  if (priceEl) {
    priceEl.textContent = formatMoney(selectedUnitPriceCents, APP_CONFIG.DEFAULT_CURRENCY);
  }

  updatePreviewScale(selectedSize, sizes);
  document.querySelectorAll('.size-option').forEach((b) => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
};

const renderSizes = (sizes) => {
  if (!sizeWrap) return;
  sizeWrap.innerHTML = '';
  const sorted = sortSizesByArea(sizes);

  sorted.forEach((size) => {
    const btn = document.createElement('button');
    btn.className = 'size-option';
    btn.type = 'button';
    btn.textContent = size.label;
    btn.addEventListener('click', () => {
      setSize(size, btn, sorted);
    });
    sizeWrap.appendChild(btn);
  });

  if (sorted.length > 0) {
    const defaultSize = sorted[sorted.length - 1];
    const defaultBtn = sizeWrap.querySelector('.size-option:last-child');
    setSize(defaultSize, defaultBtn, sorted);
  }
};

const getSizesForPrint = async (print) => {
  const orientation = await getImageOrientation(print.src);
  const sizeSource = runtimeStoreConfig?.sizes || APP_CONFIG.SIZES;
  const standardSizes = (Array.isArray(sizeSource.standard) ? sizeSource.standard : APP_CONFIG.SIZES.standard).map((size) => ({
    ...size,
  }));

  if (orientation === 'landscape') {
    const pano = Array.isArray(sizeSource.pano) ? sizeSource.pano : APP_CONFIG.SIZES.pano;
    return standardSizes.concat(pano.map((size) => ({ ...size })));
  }

  const portrait = Array.isArray(sizeSource.portrait) ? sizeSource.portrait : APP_CONFIG.SIZES.portrait;
  return standardSizes.concat(portrait.map((size) => ({ ...size })));
};

const bindAddToCart = (print) => {
  if (!addButton || !print) return;

  addButton.onclick = () => {
    if (!selectedSize) return;

    cartStore.addItem({
      id: print.id,
      title: print.title,
      src: print.src,
      size: { ...selectedSize },
      unit_price_cents: selectedUnitPriceCents,
      qty: 1,
    });

    window.location.href = '/checkout';
  };
};

const renderPrint = async (print) => {
  if (!print || !imgEl || !titleEl) return;

  imgEl.alt = print.alt || print.title || '';
  imgEl.src = print.src;
  titleEl.textContent = print.title || '';

  // Remove the static "Material Acrylic Print" subtitle from the HTML
  if (titleEl.nextElementSibling && titleEl.nextElementSibling.textContent.includes('Material Acrylic Print')) {
    titleEl.nextElementSibling.remove();
  }

  if (backLink) {
    const params = new URLSearchParams({ id: print.id });
    if (Number.isInteger(galleryIndexParam) && galleryIndexParam >= 0) {
      params.set('g', String(galleryIndexParam));
    }
    backLink.href = `/gallery?${params.toString()}`;
  }

  const sizes = await getSizesForPrint(print);
  renderSizes(sizes);
  initDepthEffect();
  bindAddToCart(print);
};

const showStoreError = (message) => {
  const statusEl = getStatusEl();
  if (statusEl) {
    setStatusMessage(statusEl, message, 'error');
  }

  if (priceEl) {
    priceEl.textContent = formatMoney(0, APP_CONFIG.DEFAULT_CURRENCY);
  }

  if (addButton) {
    addButton.disabled = true;
  }
};

const init = async () => {
  if (!imgEl) return;

  if (!printId) {
    showStoreError('Print not found. Return to the gallery and select a print.');
    return;
  }

  try {
    if (typeof getStoreConfig === 'function') {
      const runtimeConfig = await getStoreConfig();
      if (runtimeConfig && typeof runtimeConfig === 'object') {
        runtimeStoreConfig = {
          ...runtimeStoreConfig,
          ...runtimeConfig,
        };
      }
    }

    const { prints } = await getPrints();
    const print = getPrintById(prints, printId);

    if (!print) {
      showStoreError('Print not found. Return to the gallery and select a print.');
      return;
    }

    await renderPrint(print);
  } catch (err) {
    reportError(err, { page: 'store', action: 'init' });
    showStoreError('Unable to load product details right now.');
  }
};

init();
