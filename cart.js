(() => {
const { CONFIG: APP_CONFIG, formatMoney, reportError, cartStore, getStoreConfig } = window.DSCore || {};
const { getState, onCartChanged, inc, dec, removeKey, load } = cartStore || {};

if (
  !APP_CONFIG ||
  typeof formatMoney !== 'function' ||
  typeof reportError !== 'function' ||
  typeof getState !== 'function' ||
  typeof onCartChanged !== 'function' ||
  typeof inc !== 'function' ||
  typeof dec !== 'function' ||
  typeof removeKey !== 'function' ||
  typeof load !== 'function'
) {
  return;
}

const getStoreHref = (item) => {
  if (item?.id) {
    return `/store?id=${encodeURIComponent(item.id)}`;
  }
  return '/gallery';
};

const checkoutShippingInput = document.querySelector('#checkout-shipping');
const FREE_GIFT_THRESHOLD_CENTS = 7500;
let runtimeFreeShippingThresholdCents = 10000;
let runtimeShippingMethods = [
  { code: 'standard', label: 'Standard', price_cents: 0 },
  { code: 'express', label: 'Express', price_cents: 895 },
  { code: 'expedited', label: 'Expedited', price_cents: 1495 },
];

const getTrackerMaxCents = () => runtimeFreeShippingThresholdCents;

const getBaseShippingCentsFromMethod = (method) => {
  const normalized = String(method || '').trim().toLowerCase();
  const matched = runtimeShippingMethods.find(
    (item) => String(item?.code || '').trim().toLowerCase() === normalized
  );
  if (matched) {
    return Math.max(0, Math.round(Number(matched.price_cents) || 0));
  }
  return 0;
};

const getShippingCentsFromMethod = (method, subtotalCents = 0) => {
  if (Math.max(0, Number(subtotalCents) || 0) >= runtimeFreeShippingThresholdCents) return 0;
  return getBaseShippingCentsFromMethod(method);
};

const getCheckoutTotals = (state) => {
  const subtotalCents = Math.max(0, Number(state?.subtotal_cents) || 0);
  const shippingMethod = checkoutShippingInput?.value || 'standard';
  const baseShippingCents = getBaseShippingCentsFromMethod(shippingMethod);
  const shippingCents = getShippingCentsFromMethod(shippingMethod, subtotalCents);
  const taxCents = 0;

  return {
    subtotalCents,
    baseShippingCents,
    shippingCents,
    taxCents,
    totalCents: subtotalCents + shippingCents + taxCents,
  };
};

const applyStoreConfigRuntime = (runtimeConfig) => {
  if (!runtimeConfig || typeof runtimeConfig !== 'object') return;

  const threshold = Number(runtimeConfig.freeShippingThresholdCents);
  if (Number.isFinite(threshold) && threshold >= 0) {
    runtimeFreeShippingThresholdCents = Math.round(threshold);
  }

  if (Array.isArray(runtimeConfig.shippingMethods) && runtimeConfig.shippingMethods.length) {
    runtimeShippingMethods = runtimeConfig.shippingMethods
      .map((item) => ({
        code: String(item?.code || '').trim().toLowerCase(),
        label: String(item?.label || '').trim(),
        price_cents: Math.max(0, Math.round(Number(item?.price_cents) || 0)),
      }))
      .filter((item) => item.code);
  }
};

const createCheckoutLine = (label, value) => {
  const line = document.createElement('div');
  line.className = 'checkout-line';

  const labelEl = document.createElement('span');
  labelEl.textContent = label;

  const valueEl = document.createElement('strong');
  valueEl.textContent = value;

  line.appendChild(labelEl);
  line.appendChild(valueEl);
  return line;
};

const updateCheckoutTracker = (totals) => {
  const tracker = document.querySelector('[data-checkout-tracker]');
  if (!tracker) return;

  const fillEl = tracker.querySelector('[data-checkout-tracker-fill]');
  const valueEl = tracker.querySelector('[data-checkout-tracker-value]');
  const statusEl = tracker.querySelector('[data-checkout-tracker-status]');
  const giftEl = tracker.querySelector('[data-checkout-gift]');
  const shippingEl = tracker.querySelector('[data-checkout-free-shipping]');
  const giftDotEl = tracker.querySelector('[data-checkout-gift-dot]');
  const shippingDotEl = tracker.querySelector('[data-checkout-shipping-dot]');

  const subtotalCents = Math.max(0, Number(totals?.subtotalCents) || 0);
  const trackerMaxCents = getTrackerMaxCents();
  const clampedCents = Math.min(trackerMaxCents, subtotalCents);
  const progress = trackerMaxCents > 0 ? (clampedCents / trackerMaxCents) * 100 : 0;
  const giftProgress = trackerMaxCents > 0 ? (FREE_GIFT_THRESHOLD_CENTS / trackerMaxCents) * 100 : 0;
  const hasFreeGift = subtotalCents >= FREE_GIFT_THRESHOLD_CENTS;
  const hasFreeShipping = subtotalCents >= runtimeFreeShippingThresholdCents;

  if (fillEl) {
    fillEl.style.width = `${Math.max(0, Math.min(100, progress))}%`;
  }

  if (valueEl) {
    valueEl.textContent = `${formatMoney(clampedCents)} / ${formatMoney(trackerMaxCents)}`;
  }

  if (giftDotEl) {
    giftDotEl.style.left = `${Math.max(0, Math.min(100, giftProgress))}%`;
    giftDotEl.classList.toggle('is-unlocked', hasFreeGift);
  }

  if (shippingDotEl) {
    shippingDotEl.style.left = '100%';
    shippingDotEl.classList.toggle('is-unlocked', hasFreeShipping);
  }

  if (giftEl) {
    giftEl.textContent = hasFreeGift
      ? `${formatMoney(FREE_GIFT_THRESHOLD_CENTS)} free gift unlocked`
      : `${formatMoney(FREE_GIFT_THRESHOLD_CENTS)} free gift`;
    giftEl.classList.toggle('is-unlocked', hasFreeGift);
  }

  if (shippingEl) {
    shippingEl.classList.toggle('is-unlocked', hasFreeShipping);
    shippingEl.textContent = hasFreeShipping
      ? `${formatMoney(runtimeFreeShippingThresholdCents)} free shipping unlocked`
      : `${formatMoney(runtimeFreeShippingThresholdCents)} free shipping`;
  }

  if (statusEl) {
    if (hasFreeShipping) {
      statusEl.textContent = 'Free shipping unlocked and your free gift is included.';
      return;
    }

    if (hasFreeGift) {
      const remainingForShipping = runtimeFreeShippingThresholdCents - subtotalCents;
      statusEl.textContent = `Free gift unlocked. Spend ${formatMoney(
        remainingForShipping
      )} more for free shipping.`;
      return;
    }

    const remainingForGift = FREE_GIFT_THRESHOLD_CENTS - subtotalCents;
    statusEl.textContent = `Spend ${formatMoney(remainingForGift)} more to unlock a free gift.`;
  }
};

const renderBadge = (state) => {
  const count = state.items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);

  document.querySelectorAll('[data-cart-count]').forEach((badge) => {
    if (count > 0) {
      badge.textContent = String(count);
      badge.classList.add('is-visible');
      badge.setAttribute('aria-hidden', 'false');
    } else {
      badge.textContent = '';
      badge.classList.remove('is-visible');
      badge.setAttribute('aria-hidden', 'true');
    }
  });
};

const renderMiniCart = (state) => {
  const total = state.subtotal_cents;

  document.querySelectorAll('[data-mini-cart]').forEach((panel) => {
    const list = panel.querySelector('[data-mini-cart-items]');
    const totalEl = panel.querySelector('[data-mini-cart-total]');
    const cta = panel.querySelector('.mini-cart__cta');
    if (!list || !totalEl) return;

    list.innerHTML = '';

    if (!state.items.length) {
      const empty = document.createElement('p');
      empty.className = 'mini-cart__empty';
      empty.textContent = 'Your cart is empty.';
      list.appendChild(empty);

      if (cta) {
        cta.classList.add('is-disabled');
        cta.setAttribute('aria-disabled', 'true');
        cta.setAttribute('tabindex', '-1');
      }
    } else {
      if (cta) {
        cta.classList.remove('is-disabled');
        cta.removeAttribute('aria-disabled');
        cta.removeAttribute('tabindex');
      }

      state.items.forEach((item) => {
        const row = document.createElement('div');
        row.className = 'mini-cart__item';
        const href = getStoreHref(item);

        const img = document.createElement('img');
        img.className = 'mini-cart__thumb';
        img.src = item.src || '';
        img.alt = item.title || 'Cart item';
        img.loading = 'lazy';

        const thumbLink = document.createElement('a');
        thumbLink.className = 'mini-cart__thumb-link';
        thumbLink.href = href;
        thumbLink.setAttribute('aria-label', `Open ${item.title || 'print'} in store`);
        thumbLink.appendChild(img);

        const meta = document.createElement('div');
        meta.className = 'mini-cart__meta';

        const title = document.createElement('a');
        title.className = 'mini-cart__item-link';
        title.href = href;
        title.textContent = item.title || 'Untitled';

        const detail = document.createElement('span');
        detail.textContent = item.size?.label
          ? `${item.size.label} · x${item.qty || 1}`
          : `x${item.qty || 1}`;

        const controls = document.createElement('div');
        controls.className = 'mini-cart__controls';
        controls.innerHTML = `
          <button class="mini-cart__qty-btn" type="button" data-cart-action="dec" data-cart-key="${item.key}">−</button>
          <span class="mini-cart__qty">${item.qty || 1}</span>
          <button class="mini-cart__qty-btn" type="button" data-cart-action="inc" data-cart-key="${item.key}">+</button>
        `;

        meta.appendChild(title);
        meta.appendChild(detail);
        meta.appendChild(controls);

        const price = document.createElement('div');
        price.className = 'mini-cart__price';
        price.textContent = formatMoney(
          (Number(item.unit_price_cents) || 0) * (Number(item.qty) || 1)
        );

        row.appendChild(thumbLink);
        row.appendChild(meta);
        row.appendChild(price);
        list.appendChild(row);
      });
    }

    totalEl.textContent = formatMoney(total);
  });
};

const renderCheckout = (state) => {
  const summary = document.querySelector('[data-checkout-summary]');
  if (!summary) return;

  const totalEl = document.querySelector('[data-checkout-total]');
  const noteEl = document.querySelector('[data-checkout-note]');
  const totals = getCheckoutTotals(state);
  const latestWithId = [...state.items].reverse().find((item) => item?.id);
  const backToPrintLinks = document.querySelectorAll('[data-back-to-print]');

  backToPrintLinks.forEach((link) => {
    if (latestWithId?.id) {
      link.href = `/store?id=${encodeURIComponent(latestWithId.id)}`;
      link.textContent = 'Back to print';
      return;
    }
    link.href = '/gallery';
    link.textContent = 'Back to gallery';
  });

  summary.innerHTML = '';

  if (!state.items.length) {
    const empty = document.createElement('p');
    empty.className = 'checkout-empty';
    empty.textContent = 'Your cart is empty.';
    summary.appendChild(empty);
  } else {
    state.items.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'checkout-item';
      const href = getStoreHref(item);

      const img = document.createElement('img');
      img.className = 'checkout-thumb';
      img.src = item.src || '';
      img.alt = item.title || 'Cart item';
      img.loading = 'lazy';

      const thumbLink = document.createElement('a');
      thumbLink.className = 'checkout-item__thumb-link';
      thumbLink.href = href;
      thumbLink.setAttribute('aria-label', `Open ${item.title || 'print'} in store`);
      thumbLink.appendChild(img);

      const meta = document.createElement('div');
      meta.className = 'checkout-item__meta';

      const title = document.createElement('a');
      title.className = 'checkout-item__link';
      title.href = href;
      title.textContent = item.title || 'Untitled';

      const detail = document.createElement('span');
      detail.textContent = item.size?.label
        ? `${item.size.label} · x${item.qty || 1}`
        : `x${item.qty || 1}`;

      meta.appendChild(title);
      meta.appendChild(detail);

      const controls = document.createElement('div');
      controls.className = 'checkout-item__controls';
      controls.innerHTML = `
        <button class="checkout-qty-btn" type="button" data-cart-action="dec" data-cart-key="${item.key}">−</button>
        <span class="checkout-qty">${item.qty || 1}</span>
        <button class="checkout-qty-btn" type="button" data-cart-action="inc" data-cart-key="${item.key}">+</button>
      `;

      const price = document.createElement('div');
      price.className = 'checkout-item__price';
      price.textContent = formatMoney(
        (Number(item.unit_price_cents) || 0) * (Number(item.qty) || 1)
      );

      row.appendChild(thumbLink);
      row.appendChild(meta);
      row.appendChild(controls);
      row.appendChild(price);
      summary.appendChild(row);
    });
  }

  summary.appendChild(createCheckoutLine('Subtotal', formatMoney(totals.subtotalCents)));
  summary.appendChild(
    createCheckoutLine(
      totals.baseShippingCents > 0 && totals.shippingCents === 0 ? 'Shipping (free)' : 'Shipping',
      formatMoney(totals.shippingCents)
    )
  );

  updateCheckoutTracker(totals);

  if (totalEl) {
    totalEl.textContent = formatMoney(totals.totalCents);
  }

  if (noteEl) {
    noteEl.textContent =
      totals.subtotalCents >= runtimeFreeShippingThresholdCents
        ? 'Tax is included in print pricing. Free shipping has been applied.'
        : totals.taxCents > 0
          ? 'Shipping and tax are included in your total.'
          : 'Tax is included in print pricing. Shipping updates in your total.';
  }
};

const renderAll = (incomingState) => {
  try {
    const state = incomingState || getState();
    renderBadge(state);
    renderMiniCart(state);
    renderCheckout(state);
  } catch (err) {
    reportError(err, { page: 'cart', action: 'render' });
  }
};

const bindEvents = () => {
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-cart-action]');
    if (!button) return;

    const action = button.dataset.cartAction;
    const key = button.dataset.cartKey;
    if (!action || !key) return;

    if (action === 'inc') {
      inc(key);
      return;
    }

    if (action === 'dec') {
      dec(key);
      return;
    }

    if (action === 'remove') {
      removeKey(key);
    }
  });
};

const init = async () => {
  try {
    if (typeof getStoreConfig === 'function') {
      const runtimeConfig = await getStoreConfig();
      applyStoreConfigRuntime(runtimeConfig);
    }

    load();
    renderAll(getState());
    onCartChanged(renderAll);
    bindEvents();

    if (checkoutShippingInput) {
      checkoutShippingInput.addEventListener('change', () => {
        renderCheckout(getState());
      });
    }
  } catch (err) {
    reportError(err, { page: 'cart', action: 'init', key: APP_CONFIG.STORAGE_KEY_CART });
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
})();
