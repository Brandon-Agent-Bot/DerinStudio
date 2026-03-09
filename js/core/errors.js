const DEFAULT_MESSAGE = 'Something went wrong. Please try again.';

export const reportError = (err, context = {}) => {
  try {
    console.error('[derinstudio]', context, err);
  } catch (_error) {
    // Avoid throwing from error reporting.
  }
  return DEFAULT_MESSAGE;
};

export const setStatusMessage = (elOrSelector, message, type = 'info') => {
  try {
    const el =
      typeof elOrSelector === 'string'
        ? document.querySelector(elOrSelector)
        : elOrSelector || null;
    if (!el) return null;

    const nextType = type === 'error' ? 'error' : 'info';
    el.textContent = message || '';
    el.dataset.statusType = nextType;
    el.classList.add('status-message');
    el.classList.remove('status-message--error', 'status-message--info');
    el.classList.add(`status-message--${nextType}`);
    return el;
  } catch (_error) {
    return null;
  }
};
