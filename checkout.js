(() => {
const {
  cartStore: dsCartStore,
  reportError: dsReportError,
  setStatusMessage: dsSetStatusMessage,
  formatMoney: dsFormatMoney,
  getStoreConfig,
} = window.DSCore || {};
const { getState: dsGetState, clear: dsClear, onCartChanged: dsOnCartChanged } = dsCartStore || {};

const form = document.querySelector('.commission-form');
const nameInput = document.querySelector('#checkout-name');
const emailInput = document.querySelector('#checkout-email');
const phoneInput = document.querySelector('#checkout-phone');
const addressInput = document.querySelector('#checkout-address');
const cityInput = document.querySelector('#checkout-city');
const stateInput = document.querySelector('#checkout-state');
const zipInput = document.querySelector('#checkout-zip');
const shippingMethodInput = document.querySelector('#checkout-shipping');
const submitButton =
  document.querySelector('[data-checkout-submit]') || (form ? form.querySelector('button[type="submit"]') : null);
const resetButton =
  document.querySelector('[data-checkout-reset]') || (form ? form.querySelector('button[type="reset"]') : null);
const paymentNoteEl = document.querySelector('[data-checkout-payment-note]');
const stripeFieldWrapEl = document.querySelector('[data-checkout-stripe-wrap]');
const stripeCardMountEl = document.querySelector('[data-checkout-stripe-card]');

const RUNTIME_CONFIG = (typeof window !== 'undefined' && window.CONFIG) || {};
const CHECKOUT_MODE = String(RUNTIME_CONFIG.CHECKOUT_MODE || 'redirect')
  .trim()
  .toLowerCase();
const CHECKOUT_SESSION_ENDPOINT = String(RUNTIME_CONFIG.CHECKOUT_SESSION_ENDPOINT || '').trim();
const CHECKOUT_PAYMENT_INTENT_ENDPOINT = String(
  RUNTIME_CONFIG.CHECKOUT_PAYMENT_INTENT_ENDPOINT || ''
).trim();
const STRIPE_PUBLISHABLE_KEY = String(RUNTIME_CONFIG.STRIPE_PUBLISHABLE_KEY || '').trim();
const HAS_VALID_STRIPE_PUBLISHABLE_KEY =
  /^pk_(live|test)_/i.test(STRIPE_PUBLISHABLE_KEY) &&
  STRIPE_PUBLISHABLE_KEY.length >= 20 &&
  !STRIPE_PUBLISHABLE_KEY.includes('REPLACE');
const INLINE_CHECKOUT_REQUESTED = CHECKOUT_MODE === 'inline';
const REDIRECT_CHECKOUT_ENABLED = Boolean(CHECKOUT_SESSION_ENDPOINT);
const INLINE_CHECKOUT_CONFIGURED = Boolean(
  INLINE_CHECKOUT_REQUESTED &&
    CHECKOUT_PAYMENT_INTENT_ENDPOINT &&
    HAS_VALID_STRIPE_PUBLISHABLE_KEY
);
const INLINE_CHECKOUT_KEY_MISSING = Boolean(
  INLINE_CHECKOUT_REQUESTED &&
    CHECKOUT_PAYMENT_INTENT_ENDPOINT &&
    !HAS_VALID_STRIPE_PUBLISHABLE_KEY
);
const LEGACY_STATUS_QUERY_PARAM = 'status';
const CHECKOUT_SUCCESS_PATH = '/checkout/success';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ZIP_PATTERN = /^\d{5}(?:-\d{4})?$/;

let isSubmittingPayment = false;
let runtimeFreeShippingThresholdCents = 10000;
let runtimeShippingMethods = [
  { code: 'standard', label: 'Standard (5-7 business days)', price_cents: 0 },
  { code: 'express', label: 'Express (2-3 business days)', price_cents: 895 },
  { code: 'expedited', label: 'Expedited (same-day)', price_cents: 1495 },
];
let stripeClient = null;
let stripeCardElement = null;
let stripeCardReady = false;
let stripeScriptPromise = null;

const STATE_NAME_TO_CODE = Object.freeze({
  ALABAMA: 'AL',
  ALASKA: 'AK',
  ARIZONA: 'AZ',
  ARKANSAS: 'AR',
  CALIFORNIA: 'CA',
  COLORADO: 'CO',
  CONNECTICUT: 'CT',
  DELAWARE: 'DE',
  FLORIDA: 'FL',
  GEORGIA: 'GA',
  HAWAII: 'HI',
  IDAHO: 'ID',
  ILLINOIS: 'IL',
  INDIANA: 'IN',
  IOWA: 'IA',
  KANSAS: 'KS',
  KENTUCKY: 'KY',
  LOUISIANA: 'LA',
  MAINE: 'ME',
  MARYLAND: 'MD',
  MASSACHUSETTS: 'MA',
  MICHIGAN: 'MI',
  MINNESOTA: 'MN',
  MISSISSIPPI: 'MS',
  MISSOURI: 'MO',
  MONTANA: 'MT',
  NEBRASKA: 'NE',
  NEVADA: 'NV',
  'NEW HAMPSHIRE': 'NH',
  'NEW JERSEY': 'NJ',
  'NEW MEXICO': 'NM',
  'NEW YORK': 'NY',
  'NORTH CAROLINA': 'NC',
  'NORTH DAKOTA': 'ND',
  OHIO: 'OH',
  OKLAHOMA: 'OK',
  OREGON: 'OR',
  PENNSYLVANIA: 'PA',
  'RHODE ISLAND': 'RI',
  'SOUTH CAROLINA': 'SC',
  'SOUTH DAKOTA': 'SD',
  TENNESSEE: 'TN',
  TEXAS: 'TX',
  UTAH: 'UT',
  VERMONT: 'VT',
  VIRGINIA: 'VA',
  WASHINGTON: 'WA',
  'WEST VIRGINIA': 'WV',
  WISCONSIN: 'WI',
  WYOMING: 'WY',
  'DISTRICT OF COLUMBIA': 'DC',
});

const CHECKOUT_FIELD_META = Object.freeze({
  name: { element: nameInput, label: 'Full name' },
  email: { element: emailInput, label: 'Email' },
  address1: { element: addressInput, label: 'Shipping address' },
  city: { element: cityInput, label: 'City' },
  state: { element: stateInput, label: 'State' },
  zip: { element: zipInput, label: 'ZIP' },
  method: { element: shippingMethodInput, label: 'Shipping method' },
});

const getFieldContainer = (fieldEl) => fieldEl?.closest('.commission-form__field') || null;

const ensureFieldErrorEl = (fieldEl) => {
  const container = getFieldContainer(fieldEl);
  if (!container) return null;

  let errorEl = container.querySelector('[data-checkout-field-error]');
  if (!errorEl) {
    errorEl = document.createElement('p');
    errorEl.className = 'checkout-field-error';
    errorEl.dataset.checkoutFieldError = 'true';
    errorEl.setAttribute('aria-live', 'polite');
    errorEl.hidden = true;
    container.appendChild(errorEl);
  }

  return errorEl;
};

const setFieldValidationState = (fieldEl, message = '') => {
  if (!fieldEl) return true;

  const hasError = Boolean(message);
  const container = getFieldContainer(fieldEl);
  const errorEl = ensureFieldErrorEl(fieldEl);

  fieldEl.setCustomValidity(hasError ? message : '');
  fieldEl.setAttribute('aria-invalid', hasError ? 'true' : 'false');

  if (container) {
    container.classList.toggle('is-invalid', hasError);
  }

  if (errorEl) {
    errorEl.textContent = message;
    errorEl.hidden = !hasError;
  }

  return !hasError;
};

const validateCheckoutField = (fieldKey) => {
  const meta = CHECKOUT_FIELD_META[fieldKey];
  const fieldEl = meta?.element || null;
  if (!fieldEl) return true;

  const label = meta?.label || 'Field';
  const value = String(fieldEl.value || '').trim();
  let message = '';

  if (!value) {
    message = `${label} is required.`;
  } else if (fieldKey === 'email' && !EMAIL_PATTERN.test(value)) {
    message = 'Please enter a valid email address.';
  } else if (fieldKey === 'zip' && !ZIP_PATTERN.test(value)) {
    message = 'Please enter a valid ZIP code.';
  } else if (fieldKey === 'state' && !/^[A-Za-z]{2}$/.test(value)) {
    message = 'Please select a valid state.';
  }

  return setFieldValidationState(fieldEl, message);
};

const validateRequiredFields = ({ focusFirstInvalid = false } = {}) => {
  const keys = Object.keys(CHECKOUT_FIELD_META);
  let firstInvalidField = null;

  for (let i = 0; i < keys.length; i += 1) {
    const fieldKey = keys[i];
    const valid = validateCheckoutField(fieldKey);
    if (!valid && !firstInvalidField) {
      firstInvalidField = CHECKOUT_FIELD_META[fieldKey]?.element || null;
    }
  }

  if (firstInvalidField && focusFirstInvalid) {
    firstInvalidField.focus();
  }

  return !firstInvalidField;
};

const clearAllFieldValidation = () => {
  Object.keys(CHECKOUT_FIELD_META).forEach((fieldKey) => {
    const fieldEl = CHECKOUT_FIELD_META[fieldKey]?.element;
    if (fieldEl) {
      setFieldValidationState(fieldEl, '');
    }
  });
};

const bindFieldValidation = () => {
  Object.keys(CHECKOUT_FIELD_META).forEach((fieldKey) => {
    const fieldEl = CHECKOUT_FIELD_META[fieldKey]?.element;
    if (!fieldEl) return;

    const updateEvent = fieldEl.tagName === 'SELECT' ? 'change' : 'input';
    fieldEl.addEventListener(updateEvent, () => {
      validateCheckoutField(fieldKey);
    });

    fieldEl.addEventListener('blur', () => {
      validateCheckoutField(fieldKey);
    });
  });
};

const reportCheckoutError = (err, context) => {
  if (typeof dsReportError === 'function') {
    dsReportError(err, context);
    return;
  }
  try {
    console.error('[checkout]', context, err);
  } catch (_error) {
    // Ignore console logging errors.
  }
};

const setCheckoutStatusMessage = (el, message, type = 'info') => {
  if (!el) return;
  if (typeof dsSetStatusMessage === 'function') {
    dsSetStatusMessage(el, message, type);
    return;
  }
  el.textContent = message || '';
};

const formatMoney = (cents) => {
  if (typeof dsFormatMoney === 'function') {
    return dsFormatMoney(cents);
  }
  const safe = Math.max(0, Math.round(Number(cents) || 0));
  return `$${(safe / 100).toFixed(2)}`;
};

const ensureStatusEl = () => {
  if (!form) return null;

  let statusEl = form.querySelector('[data-checkout-status]');
  if (!statusEl) {
    statusEl = document.querySelector('[data-checkout-status]');
  }

  if (!statusEl) {
    statusEl = document.createElement('p');
    statusEl.className = 'checkout-note';
    statusEl.dataset.checkoutStatus = 'true';
  }

  const summaryActions = document.querySelector('[data-checkout-summary-actions]');
  if (summaryActions) {
    if (statusEl.parentNode !== summaryActions) {
      summaryActions.appendChild(statusEl);
    }
    return statusEl;
  }

  const actions = form.querySelector('.commission-form__actions');
  if (actions && actions.parentNode) {
    if (statusEl.parentNode !== actions.parentNode) {
      actions.parentNode.insertBefore(statusEl, actions.nextSibling);
    }
  } else if (statusEl.parentNode !== form) {
    form.appendChild(statusEl);
  }

  return statusEl;
};

const clearLegacyStatusFromUrl = () => {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete(LEGACY_STATUS_QUERY_PARAM);
    url.searchParams.delete('session_id');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  } catch (_error) {
    // Ignore URL rewriting errors.
  }
};

const applyLegacyCheckoutReturnStatus = () => {
  const statusEl = ensureStatusEl();
  if (!statusEl) return;

  let status = '';
  try {
    status = new URLSearchParams(window.location.search).get(LEGACY_STATUS_QUERY_PARAM) || '';
  } catch (_error) {
    status = '';
  }

  if (!status) return;

  if (status === 'success') {
    if (typeof dsClear === 'function') {
      dsClear();
    }
    form?.reset();
    clearAllFieldValidation();
    window.location.assign(CHECKOUT_SUCCESS_PATH);
    return;
  }

  if (status === 'cancelled') {
    setCheckoutStatusMessage(statusEl, 'Checkout was canceled. Your cart is still saved.', 'info');
    setPaymentNote('Checkout canceled. Update details and try again.', 'info');
    clearLegacyStatusFromUrl();
  }
};

const formatPhoneInput = () => {
  if (!phoneInput) return;

  phoneInput.addEventListener('input', (event) => {
    const digits = event.target.value.replace(/\D/g, '').slice(0, 10);
    let formatted = digits;

    if (digits.length > 3 && digits.length <= 6) {
      formatted = `(${digits.slice(0, 3)})-${digits.slice(3)}`;
    } else if (digits.length > 6) {
      formatted = `(${digits.slice(0, 3)})-${digits.slice(3, 6)}-${digits.slice(6)}`;
    } else if (digits.length > 0) {
      formatted = `(${digits}`;
    }

    event.target.value = formatted;
  });
};

const normalizeStateCode = (rawValue) => {
  const cleaned = String(rawValue || '')
    .replace(/\./g, '')
    .trim();
  if (!cleaned) return '';

  const upper = cleaned.toUpperCase();
  if (stateInput && stateInput.querySelector(`option[value="${upper}"]`)) {
    return upper;
  }

  const collapsed = upper.replace(/\s+/g, ' ');
  return STATE_NAME_TO_CODE[collapsed] || '';
};

const parseAddressForAutofill = (rawValue) => {
  const normalized = String(rawValue || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return null;

  const parts = normalized
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  let street = '';
  let city = '';
  let stateToken = '';
  let zip = '';

  if (parts.length >= 3) {
    street = parts.slice(0, parts.length - 2).join(', ');
    city = parts[parts.length - 2];
    const stateZipMatch = parts[parts.length - 1].match(/^([A-Za-z.\s]+)\s+(\d{5}(?:-\d{4})?)$/);
    if (!stateZipMatch) return null;
    stateToken = stateZipMatch[1];
    zip = stateZipMatch[2];
  } else if (parts.length === 2) {
    street = parts[0];
    const cityStateZipMatch = parts[1].match(
      /^(.+?)\s+([A-Za-z.\s]+)\s+(\d{5}(?:-\d{4})?)$/
    );
    if (!cityStateZipMatch) return null;
    city = cityStateZipMatch[1];
    stateToken = cityStateZipMatch[2];
    zip = cityStateZipMatch[3];
  } else {
    return null;
  }

  const state = normalizeStateCode(stateToken);
  if (!street || !city || !state || !zip) return null;

  return {
    street,
    city,
    state,
    zip,
  };
};

const maybeAutofillAddressParts = () => {
  if (!addressInput || !cityInput || !stateInput || !zipInput) return;

  const parsed = parseAddressForAutofill(addressInput.value);
  if (!parsed) return;

  const currentCity = cityInput.value.trim();
  const currentState = stateInput.value.trim().toUpperCase();
  const currentZip = zipInput.value.trim();

  const canFillCity = !currentCity || currentCity.toLowerCase() === parsed.city.toLowerCase();
  const canFillState = !currentState || currentState === parsed.state;
  const canFillZip = !currentZip || currentZip === parsed.zip;
  if (!canFillCity || !canFillState || !canFillZip) return;

  addressInput.value = parsed.street;
  cityInput.value = parsed.city;
  stateInput.value = parsed.state;
  zipInput.value = parsed.zip;
  validateCheckoutField('address1');
  validateCheckoutField('city');
  validateCheckoutField('state');
  validateCheckoutField('zip');
};

const bindAddressAutofill = () => {
  if (!addressInput) return;

  const runAutofill = () => {
    maybeAutofillAddressParts();
  };

  addressInput.addEventListener('blur', runAutofill);
  addressInput.addEventListener('change', runAutofill);
  addressInput.addEventListener('paste', () => {
    window.setTimeout(runAutofill, 0);
  });

  window.setTimeout(runAutofill, 180);
};

const readFormData = () => {
  if (!form) return null;
  const formData = new FormData(form);

  return {
    name: String(formData.get('name') || '').trim(),
    email: String(formData.get('email') || '').trim(),
    phone: String(formData.get('phone') || '').trim(),
    address1: String(formData.get('address') || '').trim(),
    address2: '',
    city: String(formData.get('city') || '').trim(),
    state: String(formData.get('state') || '').trim(),
    zip: String(formData.get('postal') || '').trim(),
    country: 'US',
    method: String(formData.get('shipping') || '').trim(),
  };
};

const validateForm = (cartState, data) => {
  if (!cartState?.items?.length) return 'Your cart is empty.';

  const fieldsAreValid = validateRequiredFields({ focusFirstInvalid: true });
  if (!fieldsAreValid) {
    return 'Please correct the highlighted checkout fields.';
  }

  return null;
};

const setStripeFieldVisibility = (show) => {
  if (!stripeFieldWrapEl) return;
  stripeFieldWrapEl.hidden = !show;
};

const getActiveCheckoutMode = () => {
  if (INLINE_CHECKOUT_REQUESTED && INLINE_CHECKOUT_CONFIGURED && stripeCardReady) {
    return 'inline';
  }
  if (INLINE_CHECKOUT_REQUESTED && INLINE_CHECKOUT_CONFIGURED && !stripeCardReady) {
    return 'inline-loading';
  }
  if (REDIRECT_CHECKOUT_ENABLED) {
    return 'redirect';
  }
  return 'disabled';
};

const loadStripeScript = async () => {
  if (typeof window === 'undefined') return null;
  if (typeof window.Stripe === 'function') return window.Stripe;

  if (!stripeScriptPromise) {
    stripeScriptPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-checkout-stripe-js]');
      if (existing) {
        existing.addEventListener('load', () => resolve(window.Stripe || null), { once: true });
        existing.addEventListener('error', () => reject(new Error('Unable to load Stripe.js.')), {
          once: true,
        });
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://js.stripe.com/v3/';
      script.async = true;
      script.defer = true;
      script.dataset.checkoutStripeJs = 'true';
      script.onload = () => resolve(window.Stripe || null);
      script.onerror = () => reject(new Error('Unable to load Stripe.js.'));
      document.head.appendChild(script);
    });
  }

  return stripeScriptPromise;
};

const initInlineStripeCard = async () => {
  if (!INLINE_CHECKOUT_REQUESTED) {
    setStripeFieldVisibility(false);
    return false;
  }

  if (!INLINE_CHECKOUT_CONFIGURED) {
    setStripeFieldVisibility(false);
    return false;
  }

  setStripeFieldVisibility(true);

  if (!stripeCardMountEl) {
    throw new Error('Stripe card container is missing from checkout markup.');
  }

  if (stripeClient && stripeCardElement) {
    return stripeCardReady;
  }

  stripeCardMountEl.classList.add('is-loading');
  stripeCardMountEl.classList.remove('is-ready');

  const StripeFactory = await loadStripeScript();
  if (typeof StripeFactory !== 'function') {
    throw new Error('Stripe.js did not initialize correctly.');
  }

  stripeClient = StripeFactory(STRIPE_PUBLISHABLE_KEY);
  const elements = stripeClient.elements();
  stripeCardElement = elements.create('card', {
    hidePostalCode: true,
    style: {
      base: {
        color: '#edf4ff',
        iconColor: '#edf4ff',
        fontFamily: 'Satoshi, system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '16px',
        fontSmoothing: 'antialiased',
        lineHeight: '24px',
        '::placeholder': {
          color: '#8ea4c0',
        },
        ':-webkit-autofill': {
          color: '#edf4ff',
        },
      },
      invalid: {
        color: '#ff9a95',
        iconColor: '#ff9a95',
      },
    },
  });

  stripeCardElement.mount(stripeCardMountEl);
  stripeCardElement.on('ready', () => {
    stripeCardReady = true;
    stripeCardMountEl.classList.remove('is-loading');
    stripeCardMountEl.classList.add('is-ready');
    setCheckoutAvailability();
  });

  stripeCardElement.on('change', (event) => {
    if (!event?.error) return;
    const statusEl = ensureStatusEl();
    setCheckoutStatusMessage(statusEl, event.error.message || 'Invalid card details.', 'error');
  });

  return true;
};

const setPaymentNote = (message, type = 'info') => {
  if (!paymentNoteEl) return;
  paymentNoteEl.textContent = message || '';
  paymentNoteEl.classList.remove('status-message', 'status-message--info', 'status-message--error');
  if (message) {
    paymentNoteEl.classList.add(
      'status-message',
      type === 'error' ? 'status-message--error' : 'status-message--info'
    );
  }
};

const getSubmitButtonFluidTextEls = () => {
  if (!submitButton) return null;
  const upper = submitButton.querySelector('.fluid-book-button__text--upper');
  const lower = submitButton.querySelector('.fluid-book-button__text--lower');
  if (!upper || !lower) return null;
  return { upper, lower };
};

const readSubmitButtonLabel = () => {
  if (!submitButton) return '';
  const fluidEls = getSubmitButtonFluidTextEls();
  if (fluidEls) {
    return String(fluidEls.upper.textContent || '').trim();
  }
  return String(submitButton.textContent || '').trim();
};

const setSubmitButtonLabel = (nextLabel) => {
  if (!submitButton) return;
  const safeLabel = String(nextLabel || '').trim();
  const fluidEls = getSubmitButtonFluidTextEls();
  if (fluidEls) {
    fluidEls.upper.textContent = safeLabel;
    fluidEls.lower.textContent = safeLabel;
    submitButton.setAttribute('aria-label', safeLabel);
    return;
  }
  submitButton.textContent = safeLabel;
};

const setSubmittingState = (isSubmitting, activeLabel = 'Processing payment...') => {
  if (!form || !submitButton) return;
  isSubmittingPayment = Boolean(isSubmitting);

  if (!submitButton.dataset.defaultLabel) {
    submitButton.dataset.defaultLabel = readSubmitButtonLabel() || 'Place order';
  }

  submitButton.disabled = isSubmitting;
  setSubmitButtonLabel(isSubmitting ? activeLabel : submitButton.dataset.defaultLabel);

  if (resetButton) {
    resetButton.disabled = isSubmitting;
  }
};

const applyStoreRuntime = (runtimeConfig) => {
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

const formatShippingLabel = (item) => {
  const baseLabel = String(item?.label || item?.code || 'Shipping').trim() || 'Shipping';
  const price = Math.max(0, Math.round(Number(item?.price_cents) || 0));
  if (price <= 0) return baseLabel;
  return `${baseLabel} +${formatMoney(price)}`;
};

const applyShippingSelectOptions = () => {
  if (!shippingMethodInput) return;
  const currentValue = String(shippingMethodInput.value || '').trim().toLowerCase() || 'standard';

  shippingMethodInput.innerHTML = runtimeShippingMethods
    .map((item) => {
      const code = String(item?.code || '').trim().toLowerCase();
      if (!code) return '';
      return `<option value="${code}">${formatShippingLabel(item)}</option>`;
    })
    .join('');

  if (shippingMethodInput.querySelector(`option[value="${currentValue}"]`)) {
    shippingMethodInput.value = currentValue;
  } else if (shippingMethodInput.options.length > 0) {
    shippingMethodInput.selectedIndex = 0;
  }

  const freeShippingLabel = document.querySelector('[data-checkout-free-shipping]');
  if (freeShippingLabel) {
    freeShippingLabel.textContent = `Free shipping at ${formatMoney(runtimeFreeShippingThresholdCents)}`;
  }

  validateCheckoutField('method');
};

const setCheckoutAvailability = () => {
  if (!submitButton || isSubmittingPayment) return;
  if (!submitButton.dataset.defaultLabel) {
    submitButton.dataset.defaultLabel = readSubmitButtonLabel() || 'Place order';
  }

  const cartState = typeof dsGetState === 'function' ? dsGetState() : null;
  const hasItems = Boolean(cartState?.items?.length);
  const mode = getActiveCheckoutMode();
  const canCheckout = hasItems && (mode === 'inline' || mode === 'redirect');
  const inlineUiVisible = INLINE_CHECKOUT_REQUESTED && INLINE_CHECKOUT_CONFIGURED && mode !== 'redirect';
  setStripeFieldVisibility(inlineUiVisible);

  submitButton.disabled = !canCheckout;
  submitButton.dataset.checkoutUnavailable = canCheckout ? 'false' : 'true';
  if (canCheckout) {
    setSubmitButtonLabel(mode === 'inline' ? 'Place order' : submitButton.dataset.defaultLabel);
  } else {
    setSubmitButtonLabel(hasItems ? 'Checkout unavailable' : 'Cart is empty');
  }

  if (!hasItems) {
    setPaymentNote('Add a print to your cart to continue to secure checkout.', 'info');
  } else if (mode === 'inline') {
    setPaymentNote('Enter your card details below to complete checkout on this page.', 'info');
  } else if (mode === 'inline-loading') {
    setPaymentNote('Loading secure card input...', 'info');
  } else if (INLINE_CHECKOUT_KEY_MISSING && mode === 'redirect') {
    setPaymentNote(
      'Inline Stripe card field needs a valid STRIPE_PUBLISHABLE_KEY. Redirect checkout remains available.',
      'info'
    );
  } else if (mode === 'redirect') {
    setPaymentNote('You will be redirected to Stripe for secure checkout', 'info');
  } else {
    setPaymentNote('Checkout is temporarily unavailable on this static site.', 'error');
  }
};

const buildCheckoutSessionPayload = (cartState, data) => {
  const shippingMethod = data.method || String(shippingMethodInput?.value || '').trim() || 'standard';

  return {
    cart: cartState,
    customer: {
      name: data.name || '',
      email: data.email || '',
      phone: data.phone || '',
    },
    shipping: {
      address1: data.address1 || '',
      address2: data.address2 || '',
      city: data.city || '',
      state: data.state || '',
      zip: data.zip || '',
      country: data.country || 'US',
      method: shippingMethod,
    },
  };
};

const createCheckoutSession = async (payload) => {
  let response;
  try {
    response = await fetch(CHECKOUT_SESSION_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch (_error) {
    throw new Error(
      'Unable to reach the checkout API endpoint. Confirm /api/checkout/session is available on this domain.'
    );
  }

  let parsed = null;
  try {
    parsed = await response.json();
  } catch (_error) {
    parsed = null;
  }

  if (!response.ok || !parsed?.ok) {
    if (response.status === 404) {
      throw new Error('Checkout API route not found. Confirm /api routes are mounted to this domain.');
    }
    throw new Error(parsed?.error || `Unable to initialize Stripe Checkout (${response.status}).`);
  }

  if (!parsed?.url) {
    throw new Error('Checkout session did not return a redirect URL.');
  }

  return parsed;
};

const createPaymentIntent = async (payload) => {
  let response;
  try {
    response = await fetch(CHECKOUT_PAYMENT_INTENT_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch (_error) {
    throw new Error(
      'Unable to reach the payment API endpoint. Confirm /api/checkout/payment-intent is available on this domain.'
    );
  }

  let parsed = null;
  try {
    parsed = await response.json();
  } catch (_error) {
    parsed = null;
  }

  if (!response.ok || !parsed?.ok) {
    if (response.status === 404) {
      throw new Error('Payment API route not found. Confirm /api routes are mounted to this domain.');
    }
    throw new Error(parsed?.error || `Unable to initialize payment intent (${response.status}).`);
  }

  const clientSecret = String(parsed?.client_secret || parsed?.clientSecret || '').trim();
  if (!clientSecret) {
    throw new Error('Payment intent did not return a client secret.');
  }

  return {
    clientSecret,
    orderId: String(parsed?.order_id || parsed?.orderId || '').trim(),
  };
};

const payInlineWithStripe = async (cartState, data, statusEl) => {
  if (!stripeClient || !stripeCardElement || !stripeCardReady) {
    throw new Error('Secure card form is not ready yet.');
  }

  setSubmittingState(true, 'Processing payment...');
  setCheckoutStatusMessage(statusEl, 'Processing secure payment...', 'info');
  setPaymentNote('Confirming payment with Stripe...', 'info');

  const payload = buildCheckoutSessionPayload(cartState, data);
  const intent = await createPaymentIntent(payload);

  const result = await stripeClient.confirmCardPayment(intent.clientSecret, {
    payment_method: {
      card: stripeCardElement,
      billing_details: {
        name: data.name || '',
        email: data.email || '',
        phone: data.phone || '',
        address: {
          line1: data.address1 || '',
          line2: data.address2 || '',
          city: data.city || '',
          state: data.state || '',
          postal_code: data.zip || '',
          country: data.country || 'US',
        },
      },
    },
  });

  if (result?.error) {
    throw new Error(result.error.message || 'Stripe could not complete the payment.');
  }

  const status = String(result?.paymentIntent?.status || '').toLowerCase();
  if (!['succeeded', 'processing', 'requires_capture'].includes(status)) {
    throw new Error('Payment was not completed. Please try again.');
  }

  if (typeof dsClear === 'function') {
    dsClear();
  }
  if (stripeCardElement && typeof stripeCardElement.clear === 'function') {
    stripeCardElement.clear();
  }
  form?.reset();
  clearAllFieldValidation();
  window.location.assign(CHECKOUT_SUCCESS_PATH);
};

const handleSubmit = async (event) => {
  if (!form) return;
  event.preventDefault();

  const statusEl = ensureStatusEl();
  if (isSubmittingPayment) return;

  const mode = getActiveCheckoutMode();
  if (mode === 'inline-loading') {
    setCheckoutStatusMessage(statusEl, 'Secure card form is still loading. Please wait a moment.', 'info');
    setPaymentNote('Loading secure card input...', 'info');
    return;
  }
  if (mode === 'disabled') {
    setCheckoutStatusMessage(statusEl, 'Checkout is disabled on this static deployment.', 'error');
    setPaymentNote('Checkout is temporarily unavailable on this static site.', 'error');
    return;
  }

  const cartState = typeof dsGetState === 'function' ? dsGetState() : null;
  const data = readFormData();
  if (!data) return;

  const validationError = validateForm(cartState, data);
  if (validationError) {
    setCheckoutStatusMessage(statusEl, validationError, 'error');
    return;
  }

  try {
    if (mode === 'inline') {
      await payInlineWithStripe(cartState, data, statusEl);
      return;
    }

    setSubmittingState(true, 'Redirecting to payment...');
    setCheckoutStatusMessage(statusEl, 'Redirecting to Stripe secure checkout...', 'info');
    setPaymentNote('Opening Stripe checkout...', 'info');

    const payload = buildCheckoutSessionPayload(cartState, data);
    const session = await createCheckoutSession(payload);
    window.location.assign(session.url);
  } catch (err) {
    reportCheckoutError(err, {
      page: 'checkout',
      action: mode === 'inline' ? 'confirm-inline-payment' : 'create-checkout-session',
    });
    setCheckoutStatusMessage(
      statusEl,
      err?.message || 'Unable to start checkout right now. Please try again.',
      'error'
    );
    setPaymentNote(err?.message || 'Unable to start checkout.', 'error');
    setSubmittingState(false);
    setCheckoutAvailability();
  }
};

const initCheckout = async () => {
  if (!form) return;

  try {
    if (typeof getStoreConfig === 'function') {
      const runtimeConfig = await getStoreConfig();
      applyStoreRuntime(runtimeConfig);
      applyShippingSelectOptions();
    }
  } catch (err) {
    reportCheckoutError(err, { page: 'checkout', action: 'load-store-config' });
  }

  formatPhoneInput();
  bindAddressAutofill();
  bindFieldValidation();
  const statusEl = ensureStatusEl();
  applyLegacyCheckoutReturnStatus();

  try {
    await initInlineStripeCard();
  } catch (err) {
    reportCheckoutError(err, { page: 'checkout', action: 'init-inline-stripe' });
    setCheckoutStatusMessage(
      statusEl,
      'Inline card checkout is unavailable. You can still use redirect checkout if configured.',
      'error'
    );
  }

  setCheckoutAvailability();

  if (shippingMethodInput) {
    shippingMethodInput.addEventListener('change', () => {
      setCheckoutAvailability();
    });
  }

  if (typeof dsOnCartChanged === 'function') {
    dsOnCartChanged(() => {
      setCheckoutAvailability();
    });
  }

  form.addEventListener('submit', (event) => {
    handleSubmit(event);
  });

  form.addEventListener('reset', () => {
    window.setTimeout(() => {
      clearAllFieldValidation();
      setCheckoutAvailability();
    }, 0);
  });
};

initCheckout();
})();
