const {
  reportError,
  setStatusMessage,
  getContactEndpoint,
  getBookingEndpoint,
  getSiteSettings,
} = window.DSCore || {};

const inquiryForm = document.querySelector('.contact-form');
const bookingForm = document.querySelector('[data-booking-form]');
const bookingModal = document.querySelector('[data-booking-modal]');
const bookingOpenButtons = Array.from(document.querySelectorAll('[data-booking-open]'));
const bookingCloseButtons = Array.from(document.querySelectorAll('[data-booking-close]'));
const bookingCloseButton = bookingCloseButtons[0] || null;
const inquiryPhoneInput = inquiryForm?.querySelector('#contact-phone') || null;
const bookingPhoneInput = bookingForm?.querySelector('#booking-phone') || null;
const allPhoneInputs = Array.from(
  document.querySelectorAll('.commission-form input[type="tel"][name="phone"]')
);
const INQUIRY_PHONE_PATTERN = /^\(\d{3}\)-\d{3}-\d{4}$/;
const BOOKING_FLASH_DURATION_MS = 360;
const BOOKING_FLASH_MODAL_REVEAL_DELAY_MS = 120;
const BOOKING_FLASH_STATIC_DURATION_MS = 180;
const BOOKING_FLASH_STATIC_REVEAL_DELAY_MS = 70;

const createStatusElement = (form, className, attrName) => {
  if (!form) return null;

  let statusEl = form.querySelector(`[${attrName}]`);
  if (!statusEl) {
    statusEl = document.createElement('p');
    statusEl.className = className;
    statusEl.setAttribute(attrName, 'true');

    const actions = form.querySelector('.commission-form__actions');
    if (actions && actions.parentNode) {
      actions.parentNode.insertBefore(statusEl, actions.nextSibling);
    } else {
      form.appendChild(statusEl);
    }
  }

  return statusEl;
};

const inquiryStatusEl = createStatusElement(inquiryForm, 'contact-note', 'data-contact-status');
const bookingStatusEl = createStatusElement(bookingForm, 'contact-note', 'data-booking-status');

let bookingModalFocusReturnEl = null;
let bookingFlashRevealTimeoutId = null;
let bookingFlashCleanupTimeoutId = null;

const clearBookingModalHash = () => {
  if (window.location.hash !== '#booking-modal') return;
  const nextUrl = `${window.location.pathname}${window.location.search}`;
  if (window.history && typeof window.history.replaceState === 'function') {
    window.history.replaceState(null, '', nextUrl);
  } else {
    window.location.hash = '';
  }
};

const clearBookingFlashState = () => {
  if (bookingFlashRevealTimeoutId) {
    window.clearTimeout(bookingFlashRevealTimeoutId);
    bookingFlashRevealTimeoutId = null;
  }
  if (bookingFlashCleanupTimeoutId) {
    window.clearTimeout(bookingFlashCleanupTimeoutId);
    bookingFlashCleanupTimeoutId = null;
  }
  document.body.classList.remove('is-booking-flash');
  document.body.classList.remove('is-booking-flash-static');
};

const openBookingModal = ({ focusReturnEl = null, preserveFlash = false } = {}) => {
  if (!bookingModal) return;
  if (!preserveFlash) {
    clearBookingFlashState();
  }
  bookingModalFocusReturnEl = focusReturnEl || document.activeElement;
  bookingModal.removeAttribute('hidden');
  bookingModal.hidden = false;
  bookingModal.classList.add('is-open');
  bookingModal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('is-modal-open');

  if (bookingCloseButton) {
    bookingCloseButton.focus();
  }
};

const openBookingModalWithFlash = (triggerEl = null) => {
  if (!bookingModal || !bookingModal.hidden) return;
  const shouldReduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  clearBookingFlashState();
  document.body.classList.remove('is-booking-flash');
  document.body.classList.remove('is-booking-flash-static');
  // Restart animation when users click rapidly.
  void document.body.offsetWidth;

  if (shouldReduceMotion) {
    document.body.classList.add('is-booking-flash-static');
    bookingFlashRevealTimeoutId = window.setTimeout(() => {
      bookingFlashRevealTimeoutId = null;
      openBookingModal({ focusReturnEl: triggerEl, preserveFlash: true });
    }, BOOKING_FLASH_STATIC_REVEAL_DELAY_MS);
    bookingFlashCleanupTimeoutId = window.setTimeout(() => {
      bookingFlashCleanupTimeoutId = null;
      document.body.classList.remove('is-booking-flash-static');
    }, BOOKING_FLASH_STATIC_DURATION_MS);
    return;
  }

  document.body.classList.add('is-booking-flash');
  bookingFlashRevealTimeoutId = window.setTimeout(() => {
    bookingFlashRevealTimeoutId = null;
    openBookingModal({ focusReturnEl: triggerEl, preserveFlash: true });
  }, BOOKING_FLASH_MODAL_REVEAL_DELAY_MS);
  bookingFlashCleanupTimeoutId = window.setTimeout(() => {
    bookingFlashCleanupTimeoutId = null;
    document.body.classList.remove('is-booking-flash');
  }, BOOKING_FLASH_DURATION_MS);
};

const closeBookingModal = () => {
  if (!bookingModal) return;
  clearBookingFlashState();
  bookingModal.classList.remove('is-open');
  bookingModal.hidden = true;
  bookingModal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('is-modal-open');
  clearBookingModalHash();

  if (bookingModalFocusReturnEl && typeof bookingModalFocusReturnEl.focus === 'function') {
    bookingModalFocusReturnEl.focus();
  }
};

const bindBookingModal = () => {
  if (!bookingModal) return;

  bookingOpenButtons.forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      openBookingModalWithFlash(button);
    });

    button.addEventListener('keydown', (event) => {
      const isSpaceKey = event.key === ' ' || event.key === 'Spacebar' || event.key === 'Space';
      if (!isSpaceKey) return;
      event.preventDefault();
      openBookingModalWithFlash(button);
    });
  });

  bookingCloseButtons.forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      closeBookingModal();
    });
  });

  bookingModal.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest('.booking-modal__content')) return;
    closeBookingModal();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (bookingModal.hidden) return;
    closeBookingModal();
  });

  window.addEventListener('hashchange', () => {
    if (window.location.hash === '#booking-modal') {
      openBookingModal();
      return;
    }

    if (!bookingModal.hidden) {
      closeBookingModal();
    }
  });

  if (window.location.hash === '#booking-modal') {
    openBookingModal();
  }
};

const submitJson = async (endpoint, payload) => {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  let body = null;
  try {
    body = await response.json();
  } catch (_error) {
    body = null;
  }

  if (!response.ok || !body?.ok) {
    const message = body?.error || `Request failed (${response.status})`;
    throw new Error(message);
  }

  return body;
};

const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());

const getFieldContainer = (fieldEl) => fieldEl?.closest('.commission-form__field') || null;

const ensureFieldErrorEl = (fieldEl) => {
  const container = getFieldContainer(fieldEl);
  if (!container) return null;

  let errorEl = container.querySelector('[data-contact-field-error]');
  if (!errorEl) {
    errorEl = document.createElement('p');
    errorEl.className = 'contact-field-error';
    errorEl.dataset.contactFieldError = 'true';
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

const getFieldLabel = (fieldEl) => {
  if (!fieldEl) return 'Field';
  const container = getFieldContainer(fieldEl);
  const labelText = String(container?.querySelector('label')?.textContent || '')
    .replace(/\(optional\)/gi, '')
    .replace(/\*/g, '')
    .trim();
  return labelText || String(fieldEl.getAttribute('aria-label') || fieldEl.name || 'Field').trim();
};

const validateFormField = (fieldEl) => {
  if (!fieldEl || fieldEl.disabled) return true;

  const type = String(fieldEl.getAttribute('type') || '').toLowerCase();
  const value = String(fieldEl.value || '').trim();
  const label = getFieldLabel(fieldEl);
  let message = '';

  if (type === 'checkbox' || type === 'radio') {
    if (fieldEl.required && !fieldEl.checked) {
      message = `${label} is required.`;
    }
    return setFieldValidationState(fieldEl, message);
  }

  if (fieldEl.required && !value) {
    message = `${label} is required.`;
  } else if (type === 'email' && value && !isValidEmail(value)) {
    message = 'Please enter a valid email address.';
  } else if (type === 'tel' && value && !INQUIRY_PHONE_PATTERN.test(value)) {
    message = 'Phone format must be (123)-456-7890.';
  }

  return setFieldValidationState(fieldEl, message);
};

const validateFormFields = (form) => {
  if (!form) return true;

  const fields = Array.from(form.querySelectorAll('input, select, textarea'));
  let firstInvalidField = null;

  for (let i = 0; i < fields.length; i += 1) {
    const field = fields[i];
    const isValid = validateFormField(field);
    if (!isValid && !firstInvalidField) {
      firstInvalidField = field;
    }
  }

  return !firstInvalidField;
};

const clearFormFieldValidation = (form) => {
  if (!form) return;
  const fields = Array.from(form.querySelectorAll('input, select, textarea'));
  fields.forEach((field) => {
    setFieldValidationState(field, '');
  });
};

const bindFieldValidation = (form) => {
  if (!form) return;

  const fields = Array.from(form.querySelectorAll('input, select, textarea'));
  fields.forEach((field) => {
    const updateEvent = field.tagName === 'SELECT' ? 'change' : 'input';
    field.addEventListener(updateEvent, () => {
      validateFormField(field);
    });

    field.addEventListener('blur', () => {
      validateFormField(field);
    });
  });
};

const formatInquiryPhone = (value) => {
  const digits = String(value || '')
    .replace(/\D/g, '')
    .slice(0, 10);

  if (!digits) return '';
  if (digits.length <= 3) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 3)})-${digits.slice(3)}`;
  return `(${digits.slice(0, 3)})-${digits.slice(3, 6)}-${digits.slice(6)}`;
};

const bindPhoneFormatting = (inputEl) => {
  if (!inputEl) return;

  const applyFormat = () => {
    inputEl.value = formatInquiryPhone(inputEl.value);
  };

  inputEl.addEventListener('input', applyFormat);
  inputEl.addEventListener('blur', applyFormat);
  applyFormat();
};

const bindInquiryPhoneFormatting = () => {
  const fallbackInputs = [inquiryPhoneInput, bookingPhoneInput].filter(Boolean);
  const inputs = allPhoneInputs.length ? allPhoneInputs : fallbackInputs;
  inputs.forEach((inputEl) => bindPhoneFormatting(inputEl));
};

const applySiteSettings = (settings) => {
  if (!settings || typeof settings !== 'object') return;

  const email = String(settings.studio_email || '').trim();
  const phone = String(settings.phone || '').trim();
  const location = String(settings.location || '').trim();
  const bookingCta = String(settings.booking_cta || '').trim();
  const instagramUrl = String(settings.instagram_url || '').trim();
  const footerText = String(settings.footer_text || '').trim();

  document.querySelectorAll('[data-site-email-link]').forEach((link) => {
    if (email) {
      link.setAttribute('href', `mailto:${email}`);
    }
  });

  document.querySelectorAll('[data-site-email-text]').forEach((node) => {
    if (email) {
      node.textContent = email;
    }
  });

  document.querySelectorAll('[data-site-phone-link]').forEach((link) => {
    if (!phone) return;
    const numeric = phone.replace(/[^\d+]/g, '');
    if (numeric) {
      link.setAttribute('href', `tel:${numeric}`);
    }
  });

  document.querySelectorAll('[data-site-phone-text]').forEach((node) => {
    if (phone) {
      node.textContent = phone;
    }
  });

  document.querySelectorAll('[data-site-location]').forEach((node) => {
    if (location) {
      node.textContent = location;
    }
  });

  document.querySelectorAll('[data-site-booking-cta]').forEach((node) => {
    if (bookingCta) {
      node.textContent = bookingCta;
    }
  });

  document.querySelectorAll('[data-site-instagram-link]').forEach((link) => {
    if (instagramUrl) {
      link.setAttribute('href', instagramUrl);
    }
  });

  document.querySelectorAll('[data-site-footer-text]').forEach((node) => {
    if (footerText) {
      node.textContent = footerText;
    }
  });

  const hoursContainer = document.querySelector('[data-site-hours]');
  if (hoursContainer && Array.isArray(settings.hours_by_day)) {
    const lines = settings.hours_by_day
      .map((entry) => {
        const day = String(entry?.day || '').trim();
        const hours = String(entry?.hours || '').trim();
        if (!day && !hours) return null;
        const strong = document.createElement('strong');
        strong.textContent = day && hours ? `${day} · ${hours}` : day || hours;
        return strong;
      })
      .filter(Boolean);

    if (lines.length) {
      hoursContainer.innerHTML = '';
      lines.forEach((line, index) => {
        if (index > 0) {
          hoursContainer.appendChild(document.createElement('br'));
        }
        hoursContainer.appendChild(line);
      });
    }
  }
};

const bindInquiryForm = () => {
  if (!inquiryForm) return;
  const endpoint = typeof getContactEndpoint === 'function' ? getContactEndpoint() : '';

  inquiryForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (!validateFormFields(inquiryForm)) {
      setStatusMessage(inquiryStatusEl, 'Please complete the required fields highlighted in red.', 'error');
      return;
    }

    if (!endpoint) {
      setStatusMessage(
        inquiryStatusEl,
        'Inquiry form is temporarily unavailable. Please email us directly.',
        'error'
      );
      return;
    }

    const formData = new FormData(inquiryForm);
    const payload = {
      name: String(formData.get('name') || '').trim(),
      email: String(formData.get('email') || '').trim(),
      phone: formatInquiryPhone(String(formData.get('phone') || '').trim()),
      inquiry_type: String(formData.get('inquiry_type') || 'general').trim(),
      message: String(formData.get('message') || '').trim(),
    };

    if (!payload.name || !payload.message || !isValidEmail(payload.email)) {
      validateFormFields(inquiryForm);
      setStatusMessage(inquiryStatusEl, 'Please complete the required fields highlighted in red.', 'error');
      return;
    }

    if (payload.phone && !INQUIRY_PHONE_PATTERN.test(payload.phone)) {
      setStatusMessage(inquiryStatusEl, 'Phone format must be (123)-456-7890.', 'error');
      return;
    }

    try {
      const response = await submitJson(endpoint, payload);
      const inquiryId = Number(response?.id);
      const hasInboxConfirmation = response?.received_inbox === true;
      const hasLegacyInsertConfirmation = Number.isInteger(inquiryId) && inquiryId > 0;

      if (!hasInboxConfirmation && !hasLegacyInsertConfirmation) {
        throw new Error('Unable to confirm inquiry delivery.');
      }

      setStatusMessage(inquiryStatusEl, 'Inquiry sent successfully. We will follow up soon.', 'success');
      inquiryForm.reset();
      clearFormFieldValidation(inquiryForm);
    } catch (err) {
      reportError(err, { page: 'contact', action: 'submit-inquiry' });
      setStatusMessage(inquiryStatusEl, err.message || 'Unable to send message right now.', 'error');
    }
  });
};

const bindBookingForm = () => {
  if (!bookingForm) return;
  const endpoint = typeof getBookingEndpoint === 'function' ? getBookingEndpoint() : '';

  bookingForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (!validateFormFields(bookingForm)) {
      setStatusMessage(bookingStatusEl, 'Please complete the required fields highlighted in red.', 'error');
      return;
    }

    if (!endpoint) {
      setStatusMessage(
        bookingStatusEl,
        'Booking form is temporarily unavailable. Please email us directly.',
        'error'
      );
      return;
    }

    const formData = new FormData(bookingForm);
    const payload = {
      full_name: String(formData.get('full_name') || '').trim(),
      email: String(formData.get('email') || '').trim(),
      phone: formatInquiryPhone(String(formData.get('phone') || '').trim()),
      shoot_type: String(formData.get('shoot_type') || '').trim(),
      preferred_date: String(formData.get('preferred_date') || '').trim(),
      preferred_time: String(formData.get('preferred_time') || '').trim(),
      location: String(formData.get('location') || '').trim(),
      notes: String(formData.get('notes') || '').trim(),
    };

    if (!payload.full_name || !isValidEmail(payload.email)) {
      validateFormFields(bookingForm);
      setStatusMessage(bookingStatusEl, 'Please complete the required fields highlighted in red.', 'error');
      return;
    }

    if (payload.phone && !INQUIRY_PHONE_PATTERN.test(payload.phone)) {
      setStatusMessage(bookingStatusEl, 'Phone format must be (123)-456-7890.', 'error');
      return;
    }

    try {
      await submitJson(endpoint, payload);
      setStatusMessage(bookingStatusEl, 'Booking request sent. We will follow up soon.', 'info');
      bookingForm.reset();
      clearFormFieldValidation(bookingForm);
    } catch (err) {
      reportError(err, { page: 'contact', action: 'submit-booking' });
      setStatusMessage(bookingStatusEl, err.message || 'Unable to send booking request.', 'error');
    }
  });
};

const init = async () => {
  bindBookingModal();
  bindInquiryPhoneFormatting();
  bindFieldValidation(inquiryForm);
  bindFieldValidation(bookingForm);
  bindInquiryForm();
  bindBookingForm();

  try {
    if (typeof getSiteSettings === 'function') {
      const settings = await getSiteSettings();
      applySiteSettings(settings);
    }
  } catch (err) {
    reportError(err, { page: 'contact', action: 'load-site-settings' });
  }
};

init();
